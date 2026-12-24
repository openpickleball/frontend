/**
 * The mock of `rating_change` on a player's list of matches (`GET players/{code}/matches`, backend
 * ADR 0156): the change to the listed player's rating, never the viewer's, and null when there is
 * none to show.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { buildCode } from '../domain/codes';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const byKey = (key: string) => PLAYERS.find((player) => player.key === key)!;
const TAMSIN = byKey('tamsin').code;
const OREN = byKey('oren').code;
const OREN_EMAIL = byKey('oren').accountEmail;
const NELL_EMAIL = byKey('nell').accountEmail;

// Tamsin and Bea against Oren and Nell: confirmed and rated.
const AGAINST = buildCode('match', 'N3QH7DFR5KZ');
// Tamsin and Nell against Idris and Saul, whose account is inactive: confirmed and rated.
const WITH_INACTIVE = buildCode('match', 'D9PW5KXE7RM');
// Tamsin and Oren against Rosa and Idris: confirmed and on hold.
const HELD = buildCode('match', 'H2ZA6TQN4CJ');

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

/** The changes on a player's list as `email` gets them, by match code. */
async function changes(email: string, code: string, viewAs?: 'signed_in') {
	const api = await signedIn(email);
	const { data } = await api.open.GET('/api/v1/players/{code}/matches', {
		params: { path: { code }, query: { limit: 100, view_as: viewAs } }
	});
	return new Map(data!.items.map((match) => [match.code, match.rating_change]));
}

describe("the rating change on a player's matches", () => {
	it.each([
		['someone who did not play', ORGANIZER_EMAIL],
		['an opponent', VERIFIED_EMAIL],
		['a partner', NELL_EMAIL],
		['the player', OREN_EMAIL]
	])("is the listed player's for %s", async (_who, email) => {
		expect((await changes(email, OREN)).get(AGAINST)).toEqual({
			delta: -0.02,
			demonstration: true,
			provisional: false
		});
		expect((await changes(email, TAMSIN)).get(AGAINST)).toMatchObject({ delta: 0.04 });
	});

	it('is the same number the player reads on their own matches', async () => {
		const theirs = (await changes(OREN_EMAIL, OREN)).get(AGAINST);
		const api = await signedIn(OREN_EMAIL);
		const own = await api.open.GET('/api/v1/matches/{code}', {
			params: { path: { code: AGAINST } }
		});
		expect(own.data!.rating_change).toEqual(theirs);
	});

	it("shows a rise, a fall, a 0 and none among Oren's matches", async () => {
		const all = [...(await changes(ORGANIZER_EMAIL, OREN)).values()];
		expect(all).toHaveLength(7);
		const deltas = all.map((change) => change && Math.sign(change.delta));
		expect(new Set(deltas)).toEqual(new Set([1, -1, 0, null]));
	});

	it.each(['pending', 'disputed', 'voided'] as const)(
		'is null for a %s match, which does not count now',
		async (status) => {
			mockStore.matchByCode(AGAINST)!.status = status;
			const own = await changes(OREN_EMAIL, OREN);
			expect(own.has(AGAINST)).toBe(true);
			expect(own.get(AGAINST)).toBeNull();
		}
	);

	it('is null for a match on hold, for anyone', async () => {
		mockStore.matchByCode(HELD)!.ratingDelta = 0.05;
		expect((await changes(ORGANIZER_EMAIL, TAMSIN)).get(HELD)).toBeNull();
		expect((await changes(VERIFIED_EMAIL, TAMSIN)).get(HELD)).toBeNull();
	});

	describe('while another player in the match has an inactive account', () => {
		it('is null for anyone but the player, also for one who played in it', async () => {
			expect((await changes(ORGANIZER_EMAIL, TAMSIN)).get(WITH_INACTIVE)).toBeNull();
			expect((await changes(NELL_EMAIL, TAMSIN)).get(WITH_INACTIVE)).toBeNull();
			expect((await changes(VERIFIED_EMAIL, TAMSIN)).get(WITH_INACTIVE)).toMatchObject({
				delta: -0.03
			});
		});

		it("counts the viewer's own player as shown", () => {
			// The API refuses an inactive account, so this asks the store.
			const match = mockStore.matchByCode(AGAINST)!;
			mockStore.accountByEmail(NELL_EMAIL)!.active = false;
			const seen = (email: string) => mockStore.playerMatchOut(match, OREN, email).rating_change;
			expect(seen(NELL_EMAIL)).toMatchObject({ delta: -0.02 });
			expect(seen(ORGANIZER_EMAIL)).toBeNull();
		});
	});

	it('is what another signed-in player gets with view_as', async () => {
		const preview = await changes(VERIFIED_EMAIL, TAMSIN, 'signed_in');
		expect(preview).toEqual(await changes(ORGANIZER_EMAIL, TAMSIN));
		expect(preview.get(AGAINST)).toMatchObject({ delta: 0.04 });
		expect(preview.get(WITH_INACTIVE)).toBeNull();
	});
});
