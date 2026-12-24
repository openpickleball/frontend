import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { fetchMyInsights } from './fetch-my-insights.js';

useMockApi();

const PATH = '*/api/v1/me/insights/summary';

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
});

describe('fetchMyInsights', () => {
	it('asks for the format and maps matches, close games, points, streaks and variety as sent', async () => {
		let asked: string | null = null;
		server.use(
			http.get(PATH, ({ request }) => {
				asked = new URL(request.url).search;
				return HttpResponse.json({
					format: 'singles',
					matches: [
						{
							code: 'M-AAAA-AAAA',
							played_on: '2026-11-01',
							result: 'win',
							points_won: 22,
							points_lost: 14
						},
						{
							code: 'M-BBBB-BBBB',
							played_on: '2026-11-08',
							result: 'loss',
							points_won: 9,
							points_lost: 11
						}
					],
					// Made-up figures that don't agree with the matches: nothing is worked out again.
					close_games: { state: 'ready', minimum: 5, needed: 0, won: 9, lost: 5, share: 0.25 },
					points: { state: 'sparse', minimum: 5, needed: 3, won: 31, lost: 25, share: null },
					streaks: {
						state: 'sparse',
						minimum: 3,
						needed: 1,
						current_result: 'loss',
						current_length: 4,
						best_win: 7
					},
					variety: { state: 'sparse', minimum: 3, needed: 1, partners: null, opponents: 2 }
				});
			})
		);
		await expect(fetchMyInsights('singles', { api })).resolves.toEqual({
			format: 'singles',
			matches: [
				{
					code: 'M-AAAA-AAAA',
					playedOn: '2026-11-01',
					result: 'win',
					pointsWon: 22,
					pointsLost: 14
				},
				{
					code: 'M-BBBB-BBBB',
					playedOn: '2026-11-08',
					result: 'loss',
					pointsWon: 9,
					pointsLost: 11
				}
			],
			closeGames: { state: 'ready', minimum: 5, needed: 0, won: 9, lost: 5, share: 0.25 },
			points: { state: 'sparse', minimum: 5, needed: 3, won: 31, lost: 25, share: null },
			streaks: {
				state: 'sparse',
				minimum: 3,
				needed: 1,
				currentResult: 'loss',
				currentLength: 4,
				bestWin: 7
			},
			variety: { state: 'sparse', minimum: 3, needed: 1, partners: null, opponents: 2 }
		});
		expect(asked).toBe('?format=singles');
	});

	const PART = { state: 'ready', minimum: 5, needed: 0, won: 3, lost: 2, share: 0.6 };
	const RUNS = {
		state: 'ready',
		minimum: 3,
		needed: 0,
		current_result: 'win',
		current_length: 1,
		best_win: 1
	};
	const VARIETY = { state: 'ready', minimum: 3, needed: 0, partners: 2, opponents: 2 };
	/** What the backend sent before comebacks and deciding games (frontend#918). */
	const EARLIER = {
		format: 'doubles',
		matches: [],
		close_games: PART,
		points: PART,
		streaks: RUNS,
		variety: VARIETY
	};
	const answer = (more: object) => {
		server.use(http.get(PATH, () => HttpResponse.json({ ...EARLIER, ...more })));
		return fetchMyInsights('doubles', { api });
	};

	it('maps comebacks and deciding games as sent', async () => {
		// Made-up figures that don't agree with each other: nothing is worked out again.
		const summary = await answer({
			comebacks: { state: 'ready', minimum: 5, needed: 0, won: 4, matches_count: 9, share: 0.25 },
			deciding_games: { state: 'sparse', minimum: 6, needed: 2, won: 1, lost: 3, share: null }
		});
		expect(summary.comebacks).toEqual({
			state: 'ready',
			minimum: 5,
			needed: 0,
			won: 4,
			matchesCount: 9,
			share: 0.25
		});
		expect(summary.decidingGames).toEqual({
			state: 'sparse',
			minimum: 6,
			needed: 2,
			won: 1,
			lost: 3,
			share: null
		});
	});

	it.each([
		['not sent', {}],
		['null', { comebacks: null, deciding_games: null }]
	])('keeps the rest when comebacks and deciding games are %s', async (_, parts) => {
		const summary = await answer(parts);
		expect(summary.comebacks).toBeUndefined();
		expect(summary.decidingGames).toBeUndefined();
		expect(summary.closeGames).toEqual(PART);
		expect(summary.variety).toEqual(VARIETY);
	});

	it.each([404, 500])('throws an AppError on a %i', async (status) => {
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);
		await expect(fetchMyInsights('doubles', { api })).rejects.toBeInstanceOf(AppError);
	});
});
