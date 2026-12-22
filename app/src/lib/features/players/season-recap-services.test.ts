import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { fetchMySeasonRecap } from './services.js';

useMockApi();

const PATH = '*/api/v1/me/insights/recap';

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

/** A made-up stored rating. */
const stored = (rating: number, reliability_level: string) => ({
	rating,
	reliability: 41,
	reliability_level,
	established: false,
	provisional: true,
	official: true,
	demonstration: true,
	spec_version: '1.0.0rc1',
	recorded_at: '2026-11-17T21:00:00Z'
});

describe('fetchMySeasonRecap', () => {
	it('asks for the year and maps the counts and ratings as sent', async () => {
		let asked: string | null = null;
		server.use(
			http.get(PATH, ({ request }) => {
				asked = new URL(request.url).search;
				// Made-up figures that don't agree with each other: nothing is worked out again.
				return HttpResponse.json({
					year: 2025,
					state: 'ready',
					minimum: 5,
					needed: 0,
					matches_played: 23,
					days_played: 40,
					best_win_streak: 9,
					close_games: { won: 5, lost: 3 },
					partner: { matches_together: 12, doubles_matches: 20 },
					ratings: [
						{
							rating_format: 'singles',
							first_rated: true,
							before: null,
							after: stored(2.95, 'new')
						},
						{
							rating_format: 'doubles',
							first_rated: false,
							before: stored(3.3, 'building'),
							after: stored(3.41, 'reliable')
						}
					]
				});
			})
		);
		await expect(fetchMySeasonRecap(2025, { api })).resolves.toEqual({
			year: 2025,
			state: 'ready',
			minimum: 5,
			needed: 0,
			matchesPlayed: 23,
			daysPlayed: 40,
			bestWinStreak: 9,
			closeGames: { won: 5, lost: 3 },
			partner: { matchesTogether: 12, doublesMatches: 20 },
			ratings: [
				{
					format: 'singles',
					firstRated: true,
					before: null,
					after: { value: 2.95, reliabilityLevel: 'new', demonstration: true }
				},
				{
					format: 'doubles',
					firstRated: false,
					before: { value: 3.3, reliabilityLevel: 'building', demonstration: true },
					after: { value: 3.41, reliabilityLevel: 'reliable', demonstration: true }
				}
			]
		});
		expect(asked).toBe('?year=2025');
	});

	it('keeps a null partner', async () => {
		await expect(fetchMySeasonRecap(2025, { api })).resolves.toMatchObject({
			state: 'empty',
			partner: null,
			ratings: []
		});
	});

	it.each([404, 500])('throws an AppError on a %i', async (status) => {
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);
		await expect(fetchMySeasonRecap(2026, { api })).rejects.toBeInstanceOf(AppError);
	});
});
