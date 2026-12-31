/**
 * The mock of settling disputes on an organizer's Event matches (plan `organizer-disputes`,
 * criterion 12): `GET me/matches/organizer-disputes`, `POST matches/{code}/resolve-dispute` and
 * `POST matches/{code}/dispute-correction`. Only a member of the Event's verified organizer, with
 * two-factor, who did not play in the match may settle it. Anyone else gets an empty list and 404.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { buildCode } from '../domain/codes';
import {
	CLUB_MATCH,
	EVENT_MATCH,
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS,
	VERIFIED_EMAIL,
	UNGRANTED_CLUB
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const EVENT_CODE = buildCode('match', EVENT_MATCH);
const CLUB_CODE = buildCode('match', CLUB_MATCH);
const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;

/** Signs in, passing the code step for an account with two-factor. */
async function signedIn(email: string): Promise<Api> {
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}

const list = (api: Api, query: { limit?: number; offset?: number } = {}) =>
	api.open.GET('/api/v1/me/matches/organizer-disputes', { params: { query } });

const resolveDispute = (
	api: Api,
	match: string,
	body: { outcome: 'confirmed' | 'voided'; reason: string }
) =>
	api.open.POST('/api/v1/matches/{code}/resolve-dispute', {
		params: { path: { code: match } },
		body
	});

/** The Event match as its players played it, with the second game's score changed. */
const correction = (reason = 'The score sheet shows 11 to 9.') => ({
	format: 'doubles' as const,
	played_on: '2026-11-04',
	team_a: [code('tamsin'), code('rosa')],
	team_b: [code('oren'), code('nell')],
	games: [
		{ team_a: 11, team_b: 5 },
		{ team_a: 11, team_b: 9 }
	],
	reason
});

const correct = (api: Api, match: string, body: Record<string, unknown> = correction()) =>
	api.open.POST('/api/v1/matches/{code}/dispute-correction', {
		params: { path: { code: match } },
		body: body as ReturnType<typeof correction>
	});

/** Make Tamsin, who plays in the Event match, a Larkspur member with two-factor. */
function tamsinJoinsLarkspur() {
	mockStore.turnOnTwoFactor(VERIFIED_EMAIL);
	const account = mockStore.accountByEmail(VERIFIED_EMAIL)!;
	account.organizers = [
		{
			organizer: LARKSPUR,
			name: 'Larkspur Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			listed: false,
			trial: null
		}
	];
}

describe('GET /api/v1/me/matches/organizer-disputes', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await list(cookieJarApi());
		expect(result.response.status).toBe(401);
	});

	it('lists the disputed Event match for a member with two-factor, not the Club-only one', async () => {
		const result = await list(await signedIn(MANAGER_EMAIL));
		expect(result.response.status).toBe(200);
		expect(result.data?.count).toBe(1);
		expect(result.data?.items.map((m) => m.code)).toEqual([EVENT_CODE]);
		expect(result.data?.items[0].event?.organizer).toBe(LARKSPUR);
		expect(result.data?.items[0].my_team).toBeNull();
	});

	it('pages with limit and offset', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const page = await list(api, { limit: 1, offset: 1 });
		expect(page.data).toEqual({ items: [], count: 1 });
	});

	it('lists nothing for a member without two-factor', async () => {
		const result = await list(await signedIn(ORGANIZER_EMAIL));
		expect(result.data).toEqual({ items: [], count: 0 });
	});

	it('lists nothing for an account that is no member', async () => {
		const result = await list(await signedIn(VERIFIED_EMAIL));
		expect(result.data).toEqual({ items: [], count: 0 });
	});

	it("leaves out a match the member's own player plays in", async () => {
		tamsinJoinsLarkspur();
		const result = await list(await signedIn(VERIFIED_EMAIL));
		expect(result.data).toEqual({ items: [], count: 0 });
	});

	it('drops a match once it is settled', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		await resolveDispute(api, EVENT_CODE, { outcome: 'confirmed', reason: 'Checked the sheet.' });
		const result = await list(api);
		expect(result.data).toEqual({ items: [], count: 0 });
	});
});

describe('POST /api/v1/matches/{code}/resolve-dispute', () => {
	it('confirms the match for a member, and it counts again', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await resolveDispute(api, EVENT_CODE, {
			outcome: 'confirmed',
			reason: 'Checked the score sheet.'
		});
		expect(result.response.status).toBe(200);
		expect(result.data?.status).toBe('confirmed');
		expect(mockStore.matchByCode(EVENT_CODE)?.status).toBe('confirmed');
	});

	it('voids the match', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await resolveDispute(api, EVENT_CODE, {
			outcome: 'voided',
			reason: 'It was not played.'
		});
		expect(result.data?.status).toBe('voided');
	});

	it('is a 409 for a match that is no longer disputed', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		await resolveDispute(api, EVENT_CODE, { outcome: 'confirmed', reason: 'Checked.' });
		const again = await resolveDispute(api, EVENT_CODE, { outcome: 'voided', reason: 'Again.' });
		expect(again.response.status).toBe(409);
	});

	it('is a 422 for a blank reason, and changes nothing', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await resolveDispute(api, EVENT_CODE, { outcome: 'confirmed', reason: '' });
		expect(result.response.status).toBe(422);
		expect(result.error?.errors.map((e) => e.field)).toEqual(['body.reason']);
		expect(mockStore.matchByCode(EVENT_CODE)?.status).toBe('disputed');
	});

	it('is a 422 for an outcome the schema does not list', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await resolveDispute(api, EVENT_CODE, {
			outcome: 'pending' as 'confirmed',
			reason: 'Checked.'
		});
		expect(result.response.status).toBe(422);
		expect(result.error?.errors.map((e) => e.field)).toEqual(['body.outcome']);
	});

	it.each([
		['a member without two-factor', ORGANIZER_EMAIL],
		['an account that is no member', VERIFIED_EMAIL]
	])('is a 404 for %s', async (_, email) => {
		const result = await resolveDispute(await signedIn(email), EVENT_CODE, {
			outcome: 'confirmed',
			reason: 'Checked.'
		});
		expect(result.response.status).toBe(404);
	});

	it('is a 404 for a member who plays in the match', async () => {
		tamsinJoinsLarkspur();
		const result = await resolveDispute(await signedIn(VERIFIED_EMAIL), EVENT_CODE, {
			outcome: 'confirmed',
			reason: 'Checked.'
		});
		expect(result.response.status).toBe(404);
	});

	it('is a 404 for a disputed match with no Event, and an unknown code', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const club = await resolveDispute(api, CLUB_CODE, { outcome: 'confirmed', reason: 'x' });
		const unknown = await resolveDispute(api, 'nope', { outcome: 'confirmed', reason: 'x' });
		expect(club.response.status).toBe(404);
		expect(unknown.response.status).toBe(404);
	});
});

describe('POST /api/v1/matches/{code}/dispute-correction', () => {
	it('voids the disputed match and creates the correction confirmed', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await correct(api, EVENT_CODE);
		expect(result.response.status).toBe(200);
		expect(result.data?.status).toBe('confirmed');
		expect(result.data?.code).not.toBe(EVENT_CODE);
		expect(result.data?.games.map((g) => [g.team_a, g.team_b])).toEqual([
			[11, 5],
			[11, 9]
		]);
		// The location comes from the disputed match.
		expect(result.data?.event?.organizer).toBe(LARKSPUR);
		expect(result.data?.club).not.toBeNull();
		expect(mockStore.matchByCode(EVENT_CODE)?.status).toBe('voided');
	});

	it('is a 409 for a match that is no longer disputed', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		await correct(api, EVENT_CODE);
		const again = await correct(api, EVENT_CODE);
		expect(again.response.status).toBe(409);
	});

	it('is a 422 for a blank reason, and changes nothing', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await correct(api, EVENT_CODE, correction(''));
		expect(result.response.status).toBe(422);
		expect(result.error?.errors.map((e) => e.field)).toEqual(['body.reason']);
		expect(mockStore.matchByCode(EVENT_CODE)?.status).toBe('disputed');
	});

	it('is a 404 for other teams', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const result = await correct(api, EVENT_CODE, {
			...correction(),
			team_b: [code('oren'), code('kit')]
		});
		expect(result.response.status).toBe(404);
	});

	it.each([
		['a member without two-factor', ORGANIZER_EMAIL],
		['an account that is no member', VERIFIED_EMAIL]
	])('is a 404 for %s', async (_, email) => {
		const result = await correct(await signedIn(email), EVENT_CODE);
		expect(result.response.status).toBe(404);
		expect(mockStore.matchByCode(EVENT_CODE)?.status).toBe('disputed');
	});

	it("is a 404 when a Club the match names hasn't consented", async () => {
		const match = mockStore.matchByCode(EVENT_CODE)!;
		match.club = { code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club' };
		const result = await correct(await signedIn(MANAGER_EMAIL), EVENT_CODE);
		expect(result.response.status).toBe(404);
	});
});
