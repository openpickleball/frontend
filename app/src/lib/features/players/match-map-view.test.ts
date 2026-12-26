import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { FULL } from './match-map-testing.js';
import { MatchMapView, fetchMyMatchMap } from './match-map-view.svelte.js';

useMockApi();

const PATH = '*/api/v1/me/insights/match-map';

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

describe('fetchMyMatchMap', () => {
	it('asks for the format, and maps the answer as sent', async () => {
		let asked = '';
		server.use(
			http.get(PATH, ({ request }) => {
				const { pathname, search } = new URL(request.url);
				asked = pathname + search;
				return HttpResponse.json({
					format: 'singles',
					// Made-up figures that don't agree with each other: nothing is worked out again.
					state: 'ready',
					minimum: 7,
					needed: 2,
					matches_compared: 31,
					matches_left_out: 4,
					older_matches_count: 9,
					matches: [
						{
							code: 'M-1',
							played_on: '2026-11-01',
							result: 'neither',
							opponent_rating: 4.117,
							opponent_reliability: 71.5,
							provisional: true
						}
					],
					demonstration: true
				});
			})
		);
		await expect(fetchMyMatchMap('singles', { api })).resolves.toEqual({
			format: 'singles',
			state: 'ready',
			minimum: 7,
			needed: 2,
			matchesCompared: 31,
			matchesLeftOut: 4,
			olderMatchesCount: 9,
			matches: [{ code: 'M-1', playedOn: '2026-11-01', result: 'neither', opponentRating: 4.117 }],
			demonstration: true
		});
		expect(asked).toBe('/api/v1/me/insights/match-map?format=singles');
	});

	it('is null on a 404, and throws an AppError for anything else', async () => {
		const answer = (status: number) => {
			server.use(
				http.get(PATH, () =>
					HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
				)
			);
			return fetchMyMatchMap('doubles', { api });
		};
		await expect(answer(404)).resolves.toBeNull();
		await expect(answer(500)).rejects.toBeInstanceOf(AppError);
	});
});

describe('MatchMapView', () => {
	it('reads each format once for one player', async () => {
		const asked: string[] = [];
		const view = new MatchMapView(async (format) => {
			asked.push(format);
			return { ...FULL, format };
		});
		for (const format of ['doubles', 'singles', 'doubles'] as const) {
			await view.load('P-AAAA-AAAA', format);
			expect(view.answer?.format).toBe(format);
		}
		expect(asked).toEqual(['doubles', 'singles']);
	});
});
