import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import type { operations } from '../api/generated/open';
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

// `get_rating_simulation` in the backend's order of checks (backend ADR 0160): off, sign-in and the
// gates, the limit, malformed codes, the teams, the score, the players, then the ratings. Made-up
// players and changes.

useMockApi();

type Query = operations['get_rating_simulation']['parameters']['query'];

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const ME = code('tamsin');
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

/** A league win, 11-7, in doubles, with what a test changes. */
const ask = (change: Partial<Query> = {}) =>
	api.open.GET('/api/v1/me/rating-simulation', {
		params: {
			query: {
				format: 'doubles',
				team: [ME, code('oren')],
				opponents: [first.code, second.code],
				match_type: 'league',
				games: ['11-7'],
				...change
			}
		}
	});

/** The status and the refused fields with their codes. */
async function refusal(change: Partial<Query> = {}) {
	const { response, error } = await ask(change);
	const issues = (error as { errors?: { field: string; code: string }[] }).errors ?? [];
	return [response.status, ...issues.map((issue) => `${issue.field} ${issue.code}`)];
}

describe('GET me/rating-simulation', () => {
	it('while off, answers 404 to everything, before sign-in and before the gates', async () => {
		mockStore.state.simulationsOff = true;
		expect(await refusal()).toEqual([404]);
		await signIn(AGREEMENTS_BOTH_EMAIL);
		expect(await refusal()).toEqual([404]);
		expect(await refusal({ team: [], games: [] })).toEqual([404]);
	});

	it('needs a signed-in account', async () => {
		expect(await refusal()).toEqual([401]);
	});

	it.each([
		['agreements_required', AGREEMENTS_BOTH_EMAIL],
		['mfa_required', MFA_REQUIRED_EMAIL]
	])('answers 403 %s for an account held for it', async (held, email) => {
		await signIn(email);
		const { response, error } = await ask();
		expect(response.status).toBe(403);
		expect((error as { code: string }).code).toBe(held);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn());

		it('answers 429 before it reads the question', async () => {
			mockStore.state.simulation = { status: 429 };
			const { response } = await ask({ team: ['P-NOPE'] });
			expect(response.status).toBe(429);
			expect(response.headers.get('Retry-After')).toBe('20');
		});

		it('answers 404 for a malformed code', async () => {
			expect(await refusal({ team: ['P-NOPE'], opponents: [] })).toEqual([404]);
		});

		it('refuses a kind of match it does not know, and more than five games', async () => {
			expect(await refusal({ match_type: 'friendly' as 'league' })).toEqual([
				422,
				'query.match_type invalid_choice'
			]);
			const [status, field] = await refusal({ games: Array(6).fill('11-7') });
			expect([status, field]).toEqual([422, 'query.games too_many_games']);
		});

		it('refuses you on both sides before it reads the score', async () => {
			const both = { format: 'singles', team: [ME], opponents: [ME] } as const;
			for (const games of [['11-7'], ['9-7']]) {
				expect(await refusal({ ...both, team: [ME], opponents: [ME], games })).toEqual([
					422,
					'query.team duplicate_player'
				]);
			}
		});

		it('refuses a score by its game, before it looks at the other players', async () => {
			const opponents = [NOBODY, second.code];
			expect(await refusal({ opponents, games: ['9-7'] })).toEqual([
				422,
				'query.games.0 target_not_reached'
			]);
			expect(await refusal({ opponents, best_of: 3, games: ['11-7', 'x'] })).toEqual([
				422,
				'query.games.1 invalid_score'
			]);
			expect(await refusal({ opponents, best_of: 3, games: ['11-7', '7-11'] })).toEqual([
				422,
				'query.games not_decided'
			]);
			// The default is one game, so a second one comes after the match.
			expect(await refusal({ opponents, games: ['11-7', '11-7'] })).toEqual([
				422,
				'query.games.1 game_after_decided'
			]);
			expect(await refusal({ opponents, game_target: 15, games: ['11-7'] })).toEqual([
				422,
				'query.games.0 target_not_reached'
			]);
		});

		it('answers the same 404 for an unknown code and an inactive account', async () => {
			for (const other of [NOBODY, code('saul')]) {
				expect(await refusal({ opponents: [other, second.code] })).toEqual([404]);
			}
		});

		it('sends its fixed change for a win and for a loss, with the question', async () => {
			const { data } = await ask({
				match_type: 'tournament',
				best_of: 3,
				games: ['11-7', '9-11', '11-5']
			});
			expect(data).toMatchObject({
				format: 'doubles',
				match_type: 'tournament',
				scoring_type: 'side_out',
				game_target: 11,
				win_by: 2,
				best_of: 3,
				games: [
					{ team: 11, opponents: 7 },
					{ team: 9, opponents: 11 },
					{ team: 11, opponents: 5 }
				],
				outcome: 'estimated',
				change: 0.0213,
				explanation: null,
				unrated: [],
				demonstration: true
			});
			expect((await ask({ games: ['7-11'] })).data!.change).toBe(-0.0187);
		});

		it('sends the change a test sets, and explains only a win that lowers the rating', async () => {
			mockStore.state.simulation = { outcome: 'estimated', change: -0.019 };
			const won = await ask();
			expect(won.data!.change).toBe(-0.019);
			expect(won.data!.explanation).toBe(
				'Your rating follows the share of points you win. You were expected to win a larger share, so this win would lower it.'
			);
			expect((await ask({ games: ['7-11'] })).data!.explanation).toBeNull();
			mockStore.state.simulation = { outcome: 'estimated', change: 0.019 };
			expect((await ask({ games: ['7-11'] })).data!.explanation).toBeNull();
		});

		it.each([
			[
				'repeat_limit',
				'This match would not count, so it would not change your rating. The same two teams have already reported as many matches themselves as OPEN counts in 90 days.'
			],
			['not_counted', 'This match would not count, so it would not change your rating.']
		] as const)('sends no change for %s, and says why', async (outcome, explanation) => {
			mockStore.state.simulation = { outcome };
			expect((await ask()).data).toMatchObject({ outcome, change: null, explanation });
		});

		it('sends no change when a player has no rating, and says who', async () => {
			mockStore.state.simulation = { outcome: 'estimated', change: 0.019 };
			const { data } = await ask({
				format: 'singles',
				team: [ME],
				opponents: [code('oren')]
			});
			expect(data).toMatchObject({
				outcome: 'unrated',
				change: null,
				explanation: null,
				unrated: [ME]
			});
		});

		it('adds to the note for a self-reported match and for singles', async () => {
			const league = (await ask()).data!.note;
			expect(league).toBe(
				'An estimate from demonstration ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too.'
			);
			expect((await ask({ match_type: 'self_reported' })).data!.note).toBe(
				`${league} It assumes that both teams confirm the match.`
			);
			const singles = await ask({ format: 'singles', team: [ME], opponents: [first.code] });
			expect(singles.data!.note).toBe(
				`${league} The change has not been checked on singles matches yet: the parameters were fitted on doubles matches.`
			);
		});

		it('fails after its checks when a test says so', async () => {
			mockStore.state.simulation = { status: 503 };
			expect(await refusal({ games: ['9-7'] })).toEqual([422, 'query.games.0 target_not_reached']);
			expect(await refusal()).toEqual([503]);
			mockStore.state.simulation = { status: 500 };
			expect(await refusal()).toEqual([500]);
		});

		it.each([500, 503] as const)('says who has no rating before a made-up %d', async (status) => {
			mockStore.state.simulation = { status };
			const { data } = await ask({ format: 'singles', team: [ME], opponents: [code('oren')] });
			expect(data).toMatchObject({ outcome: 'unrated', unrated: [ME] });
		});
	});
});
