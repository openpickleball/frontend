import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { fetchMyEventRecap, fetchMyMonthRecap } from './recap-services.js';

useMockApi();

const MONTH = '*/api/v1/me/insights/recap/month';
const EVENT = '*/api/v1/me/insights/recap/events/:code';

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

// Made-up figures that don't agree with each other: nothing is worked out again.
const COUNTS = {
	state: 'ready',
	minimum: 3,
	needed: 0,
	matches_played: 23,
	days_played: 40,
	best_win_streak: 9,
	close_games: { won: 5, lost: 3 },
	partner: { matches_together: 12, doubles_matches: 20 }
};
const MAPPED = {
	state: 'ready',
	minimum: 3,
	needed: 0,
	matchesPlayed: 23,
	daysPlayed: 40,
	bestWinStreak: 9,
	closeGames: { won: 5, lost: 3 },
	partner: { matchesTogether: 12, doublesMatches: 20 }
};

describe('fetchMyMonthRecap', () => {
	it('asks for the month and maps the counts and ratings as sent', async () => {
		let asked: string | null = null;
		server.use(
			http.get(MONTH, ({ request }) => {
				asked = new URL(request.url).search;
				return HttpResponse.json({
					year: 2026,
					month: 9,
					...COUNTS,
					ratings: [
						{
							rating_format: 'doubles',
							first_rated: true,
							before: null,
							after: { rating: 3.41, reliability_level: 'reliable', demonstration: true }
						}
					]
				});
			})
		);
		await expect(fetchMyMonthRecap(2026, 9, { api })).resolves.toEqual({
			year: 2026,
			month: 9,
			...MAPPED,
			ratings: [
				{
					format: 'doubles',
					firstRated: true,
					before: null,
					after: { value: 3.41, reliabilityLevel: 'reliable', demonstration: true }
				}
			]
		});
		expect(asked).toBe('?year=2026&month=9');
	});

	it.each([404, 500])('throws an AppError on a %i', async (status) => {
		server.use(
			http.get(MONTH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);
		await expect(fetchMyMonthRecap(2026, 9, { api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('fetchMyEventRecap', () => {
	it('asks for the event and maps its counts and name as sent, with no ratings', async () => {
		let asked: unknown;
		server.use(
			http.get(EVENT, ({ params }) => {
				asked = params.code;
				return HttpResponse.json({
					event: { code: 'E-AAAA-AAAA', name: 'Made-up Open' },
					...COUNTS,
					partner: null
				});
			})
		);
		await expect(fetchMyEventRecap('E-AAAA-AAAA', { api })).resolves.toEqual({
			event: { code: 'E-AAAA-AAAA', name: 'Made-up Open' },
			...MAPPED,
			partner: null
		});
		expect(asked).toBe('E-AAAA-AAAA');
	});

	it('is null on a 404', async () => {
		await expect(fetchMyEventRecap('E-NONE-0000', { api })).resolves.toBeNull();
	});

	it('throws an AppError on a 500', async () => {
		server.use(
			http.get(EVENT, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status: 500 })
			)
		);
		await expect(fetchMyEventRecap('E-AAAA-AAAA', { api })).rejects.toBeInstanceOf(AppError);
	});
});
