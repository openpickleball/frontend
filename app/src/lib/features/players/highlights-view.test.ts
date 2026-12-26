import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { FULL } from './highlights-testing.js';
import { HighlightsView, fetchMyHighlights } from './highlights-view.svelte.js';

useMockApi();

const PATH = '*/api/v1/me/insights/highlights';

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

describe('fetchMyHighlights', () => {
	it('asks for the format, and maps the answer as sent', async () => {
		let asked = '';
		const match = (code: string, win_chance: number | null) => ({
			code,
			played_on: '2026-11-01',
			result: 'win',
			win_chance,
			opponents: [
				{ code: 'P-AAAA-AAAA', display_name: 'Oren Blackwood' },
				{ code: null, display_name: 'Nell Reyes' }
			],
			opponent_rating: 4.117,
			opponent_reliability: 71.5,
			provisional: true
		});
		const mapped = (code: string, winChance: number | null) => ({
			code,
			playedOn: '2026-11-01',
			winChance,
			opponents: ['Oren Blackwood', 'Nell Reyes'],
			opponentRating: 4.117
		});
		server.use(
			http.get(PATH, ({ request }) => {
				const { pathname, search } = new URL(request.url);
				asked = pathname + search;
				return HttpResponse.json({
					format: 'singles',
					// Made-up figures that don't agree with each other: nothing is worked out again.
					matches_compared: 9,
					matches_left_out: 4,
					upsets: {
						state: 'ready',
						minimum: 1,
						needed: 0,
						won_count: 14,
						lost_count: 6,
						matches_left_out: 5,
						won: [match('M-1', 0.3)],
						// Her own team's chance here too, over 0.6.
						lost: [match('M-2', 0.68)]
					},
					best_wins: {
						state: 'ready',
						minimum: 7,
						needed: 2,
						wins_count: 3,
						matches: [match('M-3', null)]
					},
					rating_gaps: [
						{
							name: 'higher',
							gap_from: 0.1,
							gap_to: 0.3,
							state: 'ready',
							minimum: 8,
							needed: 1,
							matches_count: 11,
							won: 2,
							lost: 1,
							share: 0.9,
							provisional: true
						}
					],
					demonstration: true
				});
			})
		);
		await expect(fetchMyHighlights('singles', { api })).resolves.toEqual({
			format: 'singles',
			matchesCompared: 9,
			matchesLeftOut: 4,
			upsets: {
				state: 'ready',
				wonCount: 14,
				lostCount: 6,
				matchesLeftOut: 5,
				won: [mapped('M-1', 0.3)],
				lost: [mapped('M-2', 0.68)]
			},
			bestWins: {
				state: 'ready',
				minimum: 7,
				needed: 2,
				winsCount: 3,
				matches: [mapped('M-3', null)]
			},
			ratingGaps: [
				{
					name: 'higher',
					gapFrom: 0.1,
					gapTo: 0.3,
					state: 'ready',
					minimum: 8,
					needed: 1,
					matchesCount: 11,
					won: 2,
					lost: 1,
					share: 0.9
				}
			],
			demonstration: true
		});
		expect(asked).toBe('/api/v1/me/insights/highlights?format=singles');
	});

	it('is null on a 404, and throws an AppError for anything else', async () => {
		const answer = (status: number) => {
			server.use(
				http.get(PATH, () =>
					HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
				)
			);
			return fetchMyHighlights('doubles', { api });
		};
		await expect(answer(404)).resolves.toBeNull();
		await expect(answer(500)).rejects.toBeInstanceOf(AppError);
	});
});

it('HighlightsView reads each format once for a player', async () => {
	const calls: string[] = [];
	const view = new HighlightsView(async (format) => {
		calls.push(format);
		return { ...FULL, format };
	});
	for (const format of ['singles', 'doubles', 'singles'] as const) {
		await view.load('P-AAAA-AAAA', format);
		expect(view.answer?.format).toBe(format);
	}
	expect(calls).toEqual(['singles', 'doubles']);
});
