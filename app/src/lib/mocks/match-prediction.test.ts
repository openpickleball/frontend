import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { buildCode } from '../domain/codes';
import {
	AGREEMENTS_BOTH_EMAIL,
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	PLAYERS,
	RANKING_PLAYERS,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `get_match_prediction` in the backend's order of checks (backend ADR 0146): off, sign-in and
// the gates, malformed codes, the request itself, the players, then the ratings. Made-up players.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [first, second] = RANKING_PLAYERS;
/** A well-formed code that no player has. */
const NOBODY = buildCode('player', 'QQQQQQQ');

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

async function signIn(email = VERIFIED_EMAIL) {
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
}

const ask = (format: 'singles' | 'doubles', team: string[], opponents: string[]) =>
	api.open.GET('/api/v1/me/match-prediction', { params: { query: { format, team, opponents } } });

const doubles = () => ask('doubles', [code('tamsin'), code('oren')], [first.code, second.code]);

/** The status and the one refused field with its code. */
async function refusal(asked: ReturnType<typeof ask>) {
	const { response, error } = await asked;
	const issues = (error as { errors?: { field: string; code: string }[] }).errors ?? [];
	return [response.status, ...issues.map((issue) => `${issue.field} ${issue.code}`)];
}

describe('GET me/match-prediction', () => {
	it('while off, answers 404 to everything, before sign-in and before the gates', async () => {
		mockStore.state.predictionsOff = true;
		expect((await doubles()).response.status).toBe(404);
		await signIn(AGREEMENTS_BOTH_EMAIL);
		expect((await doubles()).response.status).toBe(404);
		expect(await refusal(ask('singles', [], []))).toEqual([404]);
	});

	it('needs a signed-in account', async () => {
		expect((await doubles()).response.status).toBe(401);
	});

	it.each([
		['agreements_required', AGREEMENTS_BOTH_EMAIL],
		['mfa_required', MFA_REQUIRED_EMAIL]
	])('answers 403 %s for an account held for it', async (held, email) => {
		await signIn(email);
		const { response, error } = await doubles();
		expect(response.status).toBe(403);
		expect((error as { code: string }).code).toBe(held);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn());

		it('answers 404 for a malformed code, before a wrong team size', async () => {
			expect(await refusal(ask('doubles', ['P-NOPE'], []))).toEqual([404]);
		});

		it('refuses a wrong team size, the team first', async () => {
			const me = code('tamsin');
			expect(await refusal(ask('doubles', [me], [first.code]))).toEqual([
				422,
				'query.team team_size'
			]);
			expect(await refusal(ask('singles', [me], [first.code, second.code]))).toEqual([
				422,
				'query.opponents team_size'
			]);
		});

		it('refuses a repeated player, on the team when it touches it', async () => {
			const me = code('tamsin');
			expect(await refusal(ask('singles', [me], [me]))).toEqual([
				422,
				'query.team duplicate_player'
			]);
			expect(await refusal(ask('doubles', [me, code('oren')], [NOBODY, NOBODY]))).toEqual([
				422,
				'query.opponents duplicate_player'
			]);
		});

		it('refuses a team without the player, before it looks at the others', async () => {
			expect(await refusal(ask('singles', [code('oren')], [NOBODY]))).toEqual([
				422,
				'query.team invalid'
			]);
		});

		it('answers the same 404 for an unknown code and an inactive account', async () => {
			for (const other of [NOBODY, code('saul')]) {
				expect(await refusal(ask('singles', [code('tamsin')], [other]))).toEqual([404]);
			}
		});

		it('sends the fixed chance, with each rating as the rating lookup has it', async () => {
			const { data } = await doubles();
			expect(data).toMatchObject({
				format: 'doubles',
				scoring_type: 'side_out',
				game_target: 11,
				win_by: 2,
				best_of: 1,
				win_percent: 62,
				unrated: [],
				demonstration: true
			});
			expect(data!.players.map((p) => [p.code, p.side])).toEqual([
				[code('tamsin'), 'team'],
				[code('oren'), 'team'],
				[first.code, 'opponents'],
				[second.code, 'opponents']
			]);
			for (const player of data!.players) {
				expect(player.rating).toEqual(mockStore.state.ratings[player.code].doubles);
			}
		});

		it('sends the made-up chance set for a partner, or fails for one', async () => {
			mockStore.state.predictionsByPartner = { [code('oren')]: 48, [first.code]: 'fail' };
			expect((await doubles()).data?.win_percent).toBe(48);
			const me = code('tamsin');
			const failed = await ask('doubles', [me, first.code], [code('oren'), second.code]);
			expect(failed.response.status).toBe(500);
			const other = await ask('doubles', [me, second.code], [code('oren'), first.code]);
			expect(other.data?.win_percent).toBe(62);
		});

		it('sends no chance when a player has no rating, and says who', async () => {
			const { data } = await ask('singles', [code('tamsin')], [code('oren')]);
			expect(data).toMatchObject({ win_percent: null, unrated: [code('tamsin')] });
			expect(data!.players.map((p) => p.rating?.rating ?? null)).toEqual([null, 3.62]);
		});
	});
});
