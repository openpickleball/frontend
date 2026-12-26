import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { FULL } from './performance-testing.js';
import { PerformanceView, fetchMyPerformance } from './performance-view.svelte.js';

useMockApi();

const PATH = '*/api/v1/players/:code/stats/performance';
// A made-up code.
const PLAYER = 'P-AAAA-AAAA';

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

describe('fetchMyPerformance', () => {
	it('asks for the code and the format with no dates, and maps the answer as sent', async () => {
		let asked = '';
		server.use(
			http.get(PATH, ({ request }) => {
				const { pathname, search } = new URL(request.url);
				asked = pathname + search;
				return HttpResponse.json({
					code: PLAYER,
					format: 'singles',
					start_date: '2025-11-20',
					end_date: '2026-11-20',
					// Made-up figures that don't agree with each other: nothing is worked out again.
					matches: [
						{
							code: 'M-AAAA-AAAA',
							played_on: '2026-11-01',
							expected_share: 0.5,
							actual_share: 0.6,
							difference: -0.2,
							provisional: true
						}
					],
					matches_compared: 9,
					matches_left_out: 4,
					minimum: 7,
					needed: 3,
					average_difference: 0.11,
					demonstration: true
				});
			})
		);
		await expect(fetchMyPerformance(PLAYER, 'singles', { api })).resolves.toEqual({
			format: 'singles',
			matches: [
				{
					code: 'M-AAAA-AAAA',
					playedOn: '2026-11-01',
					expectedShare: 0.5,
					actualShare: 0.6,
					difference: -0.2
				}
			],
			matchesCompared: 9,
			matchesLeftOut: 4,
			minimum: 7,
			needed: 3,
			averageDifference: 0.11,
			demonstration: true
		});
		expect(asked).toBe(`/api/v1/players/${PLAYER}/stats/performance?format=singles`);
	});

	it('is null on a 404, and throws an AppError for anything else', async () => {
		const answer = (status: number) => {
			server.use(
				http.get(PATH, () =>
					HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
				)
			);
			return fetchMyPerformance(PLAYER, 'doubles', { api });
		};
		await expect(answer(404)).resolves.toBeNull();
		await expect(answer(500)).rejects.toBeInstanceOf(AppError);
	});
});

it('PerformanceView loads the answer for the player and the format', async () => {
	const calls: string[] = [];
	const view = new PerformanceView(async (code, format) => {
		calls.push(`${code} ${format}`);
		return FULL;
	});
	await view.load(PLAYER, 'singles');
	expect(calls).toEqual([`${PLAYER} singles`]);
	expect(view.answer).toEqual(FULL);
});
