import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/opponents` in the mock, after `get_my_frequent_opponents` in the backend.
// Made-up players and matches.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, rosa] = ['tamsin', 'oren', 'bea', 'kit', 'rosa'].map(code);

let api: Api;

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

const opponents = () => api.open.GET('/api/v1/me/insights/opponents');

/** A confirmed singles match that Tamsin won against `opponent`, one per call. */
let made = 0;
function match(opponent: string, more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'singles',
		playedOn: '2026-11-01',
		teamA: [tamsin],
		teamB: [opponent],
		games: [{ a: 11, b: 5 }],
		hold: undefined,
		seq: made,
		...more
	};
}
const times = (count: number, one: () => MockMatch) => Array.from({ length: count }, one);
const doubles = (teamB: string[], more: Partial<MockMatch> = {}) =>
	match('', { format: 'doubles', teamA: [tamsin, oren], teamB, ...more });

/** Puts only these matches in the store. */
const only = (...matches: MockMatch[]) => void (mockStore.state.matches = matches);

const turnOff = (player: string) => {
	const email = mockStore.playerByCode(player)!.accountEmail!;
	mockStore.accountByEmail(email)!.active = false;
};
const remove = (player: string) => void (mockStore.playerByCode(player)!.accountEmail = null);

const record = (matches_played: number, wins: number, losses: number) => ({
	matches_played,
	wins,
	losses
});

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

describe('GET me/insights/opponents', () => {
	it('needs a signed-in account', async () => {
		expect((await opponents()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it('is never stored', async () => {
			expect((await opponents()).response.headers.get('Cache-Control')).toContain('no-store');
		});

		it('gives her record against an opponent in each format, from her side', async () => {
			only(
				match(bea),
				doubles([bea, kit], { playedOn: '2026-11-08' }),
				// On the other team, and lost.
				match(bea, { teamA: [bea], teamB: [tamsin], playedOn: '2026-10-02' }),
				// As many games won by each: played, and neither won nor lost.
				match(bea, { games: [] }),
				// Not meetings: partners, and matches that don't count.
				doubles([oren, kit], { teamA: [tamsin, bea] }),
				match(bea, { status: 'pending' }),
				match(bea, { status: 'disputed' }),
				match(bea, { hold: { vouched: [], otherVouched: false } }),
				match(bea, { teamA: [rosa] })
			);
			expect((await opponents()).data).toEqual({
				state: 'ready',
				minimum: 3,
				needed: 0,
				opponents: [
					{
						opponent: { code: bea, display_name: 'Bea Marlowe' },
						overall: record(4, 2, 1),
						singles: record(3, 1, 1),
						doubles: record(1, 1, 0),
						last_met_on: '2026-11-08'
					}
				]
			});
		});

		it('agrees with the head-to-head of each opponent in the fixtures', async () => {
			const { data } = await opponents();
			expect(data?.opponents.length).toBeGreaterThan(0);
			for (const { opponent, overall, singles, doubles } of data!.opponents) {
				if (opponent.code === null) continue;
				const { data: record } = await api.open.GET(
					'/api/v1/players/{code}/stats/head-to-head/{opponent_code}',
					{ params: { path: { code: tamsin, opponent_code: opponent.code } } }
				);
				expect({ overall, singles, doubles }).toEqual({
					overall: record?.overall,
					singles: record?.singles,
					doubles: record?.doubles
				});
			}
		});

		it('puts the most matches first, then the one met last, then the code', async () => {
			const [first, second] = [bea, kit].sort();
			only(
				...times(3, () => match(second)),
				...times(3, () => match(first)),
				...times(3, () => match(rosa, { playedOn: '2026-11-02' })),
				...times(4, () => match(oren, { games: [{ a: 1, b: 11 }] }))
			);
			const { data } = await opponents();
			expect(data?.opponents.map((one) => one.opponent.code)).toEqual([oren, rosa, first, second]);
		});

		it('names at most 10, and leaves out one met less than 3 times', async () => {
			const others = PLAYERS.map((p) => p.code).filter((one) => one !== tamsin);
			const base = mockStore.playerByCode(bea)!;
			const extra = Array.from({ length: 12 }, (_, index) => {
				const made = { ...structuredClone(base), code: `P-EXTRA-${index}` };
				mockStore.state.players.push(made);
				return made.code;
			});
			only(...extra.flatMap((one) => times(3, () => match(one))), match(others[0]));
			expect((await opponents()).data?.opponents).toHaveLength(10);
			only(...times(3, () => match(bea)), ...times(2, () => match(kit)));
			expect((await opponents()).data?.opponents).toHaveLength(1);
		});

		it('merges hidden opponents into one last item with no code and no date', async () => {
			only(
				...times(3, () => match(bea)),
				// A match against two of them counts once.
				...times(3, () => doubles([kit, rosa])),
				match(kit, { games: [{ a: 5, b: 11 }] })
			);
			remove(kit);
			remove(rosa);
			const merged = async () => (await opponents()).data?.opponents;
			expect(await merged()).toEqual([
				expect.objectContaining({ opponent: { code: bea, display_name: 'Bea Marlowe' } }),
				{
					opponent: { code: null, display_name: 'Deleted player' },
					overall: record(4, 3, 1),
					singles: record(1, 0, 1),
					doubles: record(3, 3, 0),
					last_met_on: null
				}
			]);
		});

		it('names the merged item "Inactive player" unless every account was deleted', async () => {
			only(...times(3, () => doubles([kit, rosa])));
			remove(kit);
			turnOff(rosa);
			expect((await opponents()).data?.opponents.map((one) => one.opponent)).toEqual([
				{ code: null, display_name: 'Inactive player' }
			]);
		});

		it('is sparse until one is listed, by the opponent met most', async () => {
			only(match(bea), match(kit), match(kit));
			expect((await opponents()).data).toEqual({
				state: 'sparse',
				minimum: 3,
				needed: 1,
				opponents: []
			});
		});

		it('is empty with only 1 or 2 matches against hidden opponents', async () => {
			only(match(kit), match(kit));
			turnOff(kit);
			const empty = { state: 'empty', minimum: 3, needed: 3, opponents: [] };
			expect((await opponents()).data).toEqual(empty);
			// Nor do they count toward the matches needed against a named one.
			only(match(kit), match(kit), match(bea));
			expect((await opponents()).data).toMatchObject({ state: 'sparse', needed: 2 });
		});

		it('is empty for an account with no player', async () => {
			remove(tamsin);
			expect((await opponents()).data).toEqual({
				state: 'empty',
				minimum: 3,
				needed: 3,
				opponents: []
			});
		});
	});
});
