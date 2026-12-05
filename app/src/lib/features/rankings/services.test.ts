import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { RANKING_DEPTH as MOCK_DEPTH, RANKING_PAGE_SIZE } from '#lib/mocks/rankings.js';
import { EVERYWHERE, RANKING_DEPTH } from './rankings.js';
import { listRankings } from './services.js';

useMockApi();

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

async function signIn() {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

describe('listRankings', () => {
	it('says the same depth as the backend the mock copies', () => {
		expect(RANKING_DEPTH).toBe(MOCK_DEPTH);
	});

	it('throws an AppError when signed out', async () => {
		await expect(listRankings('doubles', EVERYWHERE, 0, { api })).rejects.toBeInstanceOf(AppError);
	});

	describe('signed in', () => {
		beforeEach(signIn);

		it('reads the first page with the backend page size', async () => {
			const page = await listRankings('doubles', EVERYWHERE, 0, { api });
			expect(page.entries).toHaveLength(RANKING_PAGE_SIZE);
			expect(page.hasMore).toBe(true);
			expect(page.asOf).toBe('2026-12-02');
			expect(page.entries[0].rank).toBe(1);
		});

		it('reads a later page at the offset', async () => {
			const first = await listRankings('doubles', EVERYWHERE, 0, { api });
			const last = await listRankings('doubles', EVERYWHERE, 75, { api });
			expect(last.hasMore).toBe(false);
			expect(last.entries[0].code).not.toBe(first.entries[0].code);
		});

		it("reads the ranking in the player's own region", async () => {
			const page = await listRankings('doubles', { region: 'Quenmarch', city: '' }, 0, { api });
			expect(page.areaTooSmall).toBe(false);
			expect(page.entries.length).toBeGreaterThan(0);
		});

		it('says a city with too few players is too small to rank', async () => {
			const page = await listRankings('doubles', { region: 'Quenmarch', city: 'Zorvale' }, 0, {
				api
			});
			expect(page.areaTooSmall).toBe(true);
			expect(page.entries).toEqual([]);
		});
	});
});
