import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { GRANTED_CLUB, MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { RANKING_DEPTH as MOCK_DEPTH, RANKING_PAGE_SIZE } from '#lib/mocks/rankings.js';
import { EVERYWHERE, RANKING_DEPTH } from './rankings.js';
import { listClubRankings, listRankings } from './services.js';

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

describe('listClubRankings', () => {
	/** An api that notes the query of each read of the club's rankings, and gives `answer`. */
	const answering = (answer: unknown) => {
		const asked: unknown[] = [];
		const GET = async (path: string, options: unknown) => {
			asked.push([path, options]);
			return { data: answer, response: new Response() };
		};
		return { asked, api: { open: { GET } } as unknown as Api };
	};

	it('asks for the format, and for an offset only after the first page', async () => {
		const { asked, api } = answering({
			rating_format: 'singles',
			entries: [],
			has_more: true,
			demonstration: true,
			as_of: null
		});
		const page = await listClubRankings('C-TEST-0001', 'singles', 0, { api });
		expect(page).toEqual({ entries: [], hasMore: true, areaTooSmall: false, demonstration: true });
		await listClubRankings('C-TEST-0001', 'doubles', 25, { api });
		const path = '/api/v1/clubs/{code}/rankings';
		expect(asked).toEqual([
			[path, { params: { path: { code: 'C-TEST-0001' }, query: { rating_format: 'singles' } } }],
			[
				path,
				{
					params: {
						path: { code: 'C-TEST-0001' },
						query: { rating_format: 'doubles', offset: 25 }
					}
				}
			]
		]);
	});

	it("reads the club's ranked members, or throws an AppError", async () => {
		await expect(listClubRankings(GRANTED_CLUB, 'doubles', 0, { api })).rejects.toBeInstanceOf(
			AppError
		);
		await signIn();
		const { entries } = await listClubRankings(GRANTED_CLUB, 'doubles', 0, { api });
		expect(entries[0]).toMatchObject({ rank: 1, displayName: 'Oren Quill' });
	});
});
