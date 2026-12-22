import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { fetchMyActivity } from './services.js';

useMockApi();

const PATH = '*/api/v1/me/insights/activity';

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

describe('fetchMyActivity', () => {
	it('asks for no dates and maps the answer as sent', async () => {
		let asked: string | null = null;
		server.use(
			http.get(PATH, ({ request }) => {
				asked = new URL(request.url).search;
				return HttpResponse.json({
					start_date: '2025-12-12',
					end_date: '2026-12-12',
					days: [
						{ played_on: '2026-11-01', matches_played: 1 },
						{ played_on: '2026-11-08', matches_played: 4 }
					]
				});
			})
		);
		await expect(fetchMyActivity({ api })).resolves.toEqual({
			start: '2025-12-12',
			end: '2026-12-12',
			days: [
				{ date: '2026-11-01', matches: 1 },
				{ date: '2026-11-08', matches: 4 }
			]
		});
		expect(asked).toBe('');
	});

	it.each([404, 500])('throws an AppError on a %i', async (status) => {
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);
		await expect(fetchMyActivity({ api })).rejects.toBeInstanceOf(AppError);
	});
});
