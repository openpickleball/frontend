import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

// Only singles and doubles have rankings (backend 46164794, ADR 0103): `list_rankings` takes
// `OfficialRatingFormat` and answers 422 to the category formats.

useMockApi();

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
});

async function status(format: string): Promise<number> {
	const result = await api.open.GET('/api/v1/rankings', {
		params: { query: { rating_format: format } as never }
	});
	return result.response.status;
}

describe('GET /api/v1/rankings formats', () => {
	it('serves singles and doubles', async () => {
		expect(await status('singles')).toBe(200);
		expect(await status('doubles')).toBe(200);
	});

	it.each(['mixed_doubles', 'doubles_men', 'doubles_women'])(
		'refuses %s with 422',
		async (format) => {
			expect(await status(format)).toBe(422);
		}
	);

	it.each(['singles', 'doubles'])(
		'labels each %s row with its reliability level',
		async (format) => {
			const result = await api.open.GET('/api/v1/rankings', {
				params: { query: { rating_format: format as 'singles' } }
			});
			const entries = result.data?.entries ?? [];
			expect(entries.length).toBeGreaterThan(0);
			for (const entry of entries) {
				const expected =
					entry.reliability >= 60 && entry.established
						? 'reliable'
						: entry.reliability >= 30
							? 'building'
							: 'new';
				expect(entry.reliability_level, entry.code).toBe(expected);
			}
		}
	);
});
