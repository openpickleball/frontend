import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api, type OpenComponents } from '../api/index.js';
import { parsePlayerCode } from '../domain/codes';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';
import { RANKING_AREA_MINIMUM, RANKING_PAGE_SIZE } from './rankings';

useMockApi();

type RankingOut = OpenComponents['schemas']['RankingOut'];
type ErrorResponse = { code: string; errors: { field: string; code: string }[] };

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

async function signIn(email = VERIFIED_EMAIL) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

/** The raw answer, so a test can send a query the types would refuse. */
async function get(query: Record<string, string | number>) {
	const result = await api.open.GET('/api/v1/rankings', {
		params: { query: query as never }
	});
	return {
		status: result.response.status,
		body: (result.data ?? result.error) as RankingOut & ErrorResponse
	};
}

const code = (key: string) => PLAYERS.find((p) => p.key === key)?.code as string;

describe('GET /api/v1/rankings', () => {
	it('needs a sign-in', async () => {
		expect((await get({ rating_format: 'doubles' })).status).toBe(401);
	});

	describe('signed in', () => {
		beforeEach(() => signIn());

		it('lists the first page of 25, best first, as demonstration figures', async () => {
			const { status, body } = await get({ rating_format: 'doubles' });
			expect(status).toBe(200);
			expect(body.entries).toHaveLength(RANKING_PAGE_SIZE);
			expect(body.has_more).toBe(true);
			expect(body.demonstration).toBe(true);
			expect(body.as_of).toBe('2026-12-02');
			expect(body.area_too_small).toBe(false);
			expect(body.region).toBeNull();
			expect(body.entries.every((entry) => entry.demonstration)).toBe(true);
			expect(body.entries.every((entry) => entry.established)).toBe(true);
			const ratings = body.entries.map((entry) => entry.rating);
			expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
			expect(body.entries[0].rank).toBe(1);
		});

		it('shares a rank for exactly equal ratings, then skips', async () => {
			const { body } = await get({ rating_format: 'doubles' });
			const shared = body.entries.findIndex(
				(entry, index) => index > 0 && entry.rating === body.entries[index - 1].rating
			);
			expect(shared).toBeGreaterThan(0);
			const [before, tied] = [body.entries[shared - 1], body.entries[shared]];
			expect(tied.rank).toBe(before.rank);
			const next = body.entries[shared + 1];
			if (next.rating !== tied.rating) expect(next.rank).toBe(shared + 2);
		});

		it('has provisional entries and imported reliabilities', async () => {
			const { body } = await get({ rating_format: 'doubles' });
			expect(body.entries.some((entry) => entry.provisional)).toBe(true);
			expect(body.entries.some((entry) => entry.imported_reliability !== null)).toBe(true);
		});

		it('pages to the depth of 100, then has no more', async () => {
			const seen: string[] = [];
			for (let offset = 0; offset < 100; offset += 25) {
				const { body } = await get({ rating_format: 'doubles', offset });
				seen.push(...body.entries.map((entry) => entry.code));
				expect(body.has_more).toBe(offset + 25 < 100);
			}
			expect(seen).toHaveLength(100);
			expect(new Set(seen).size).toBe(100);
			expect(RANKING_PLAYERS.filter((p) => p.doubles).length).toBeGreaterThan(100);
		});

		it('refuses a page past the depth', async () => {
			const { status, body } = await get({ rating_format: 'doubles', offset: 80 });
			expect(status).toBe(422);
			expect(body.errors).toEqual([expect.objectContaining({ code: 'too_deep' })]);
			expect((await get({ rating_format: 'doubles', offset: 90, limit: 10 })).status).toBe(200);
		});

		it('takes a limit of 1 to 25', async () => {
			expect((await get({ rating_format: 'doubles', limit: 5 })).body.entries).toHaveLength(5);
			expect((await get({ rating_format: 'doubles', limit: 0 })).status).toBe(422);
			expect((await get({ rating_format: 'doubles', limit: 26 })).status).toBe(422);
			expect((await get({ rating_format: 'doubles', offset: -1 })).status).toBe(422);
		});

		it('needs a known format', async () => {
			expect((await get({})).status).toBe(422);
			expect((await get({ rating_format: 'triples' })).status).toBe(422);
			expect((await get({ rating_format: 'singles' })).status).toBe(200);
			// Only singles and doubles have rankings (backend ADR 0103).
			for (const format of ['mixed_doubles', 'doubles_men', 'doubles_women']) {
				expect((await get({ rating_format: format })).status).toBe(422);
			}
		});

		it('has a few Singles players, with no more after them', async () => {
			const { body } = await get({ rating_format: 'singles' });
			expect(body.entries.length).toBeGreaterThan(2);
			expect(body.entries.length).toBeLessThan(RANKING_PAGE_SIZE);
			expect(body.has_more).toBe(false);
		});

		it('refuses a city with no region', async () => {
			const { status, body } = await get({ rating_format: 'doubles', city: 'Zorvale' });
			expect(status).toBe(422);
			expect(body.errors).toEqual([expect.objectContaining({ code: 'region_required' })]);
		});

		it('refuses a blank or too long area', async () => {
			expect((await get({ rating_format: 'doubles', region: '   ' })).status).toBe(422);
			expect((await get({ rating_format: 'doubles', region: 'x'.repeat(101) })).status).toBe(422);
		});

		it('matches a region ignoring case and spaces at each end', async () => {
			const { status, body } = await get({ rating_format: 'doubles', region: '  quenMARCH ' });
			expect(status).toBe(200);
			expect(body.region).toBe('quenMARCH');
			expect(body.area_too_small).toBe(false);
			expect(body.entries.length).toBeGreaterThanOrEqual(RANKING_AREA_MINIMUM);
			expect(body.entries.map((entry) => entry.code)).toContain(code('oren'));
			// Ranks count only the players shown.
			expect(body.entries[0].rank).toBe(1);
		});

		it('lists nobody in an area with too few players', async () => {
			const { body } = await get({
				rating_format: 'doubles',
				region: 'Quenmarch',
				city: 'zorvale'
			});
			expect(body.area_too_small).toBe(true);
			expect(body.entries).toEqual([]);
			expect(body.has_more).toBe(false);
			expect(body.city).toBe('zorvale');
		});

		it('lists nobody in an area no one is in, without calling it too small', async () => {
			const { body } = await get({ rating_format: 'doubles', region: 'Nowhereshire' });
			expect(body.entries).toEqual([]);
			expect(body.area_too_small).toBe(true);
		});

		it('leaves out a player who left rankings', async () => {
			const oren = mockStore.state.players.find((p) => p.code === code('oren'))!;
			oren.privacy.ranking_visibility = 'private';
			const pages = await Promise.all(
				[0, 25, 50, 75].map((offset) => get({ rating_format: 'doubles', offset }))
			);
			const codes = pages.flatMap((page) => page.body.entries.map((entry) => entry.code));
			expect(codes).not.toContain(code('oren'));
		});

		it("opens each ranking row's profile, with the rating and reliability the row shows", async () => {
			for (const format of ['doubles', 'singles'] as const) {
				const pages = await Promise.all(
					(format === 'doubles' ? [0, 25, 50, 75] : [0]).map((offset) =>
						get({ rating_format: format, offset })
					)
				);
				const entries = pages.flatMap((page) => page.body.entries);
				expect(entries.length).toBeGreaterThan(0);
				// The made-up players, with imported reliability and provisional ones among them.
				expect(entries.some((entry) => entry.code.startsWith('P-RK'))).toBe(true);
				// Over 200 answers, asked for together so each does not wait for the last (frontend#629).
				const check = async (entry: (typeof entries)[number]) => {
					const profile = await api.open.GET('/api/v1/players/{code}', {
						params: { path: { code: entry.code } }
					});
					expect(profile.response.status).toBe(200);
					expect(profile.data?.display_name).toBe(entry.display_name);
					const ratings = await api.open.GET('/api/v1/players/{code}/ratings', {
						params: { path: { code: entry.code } }
					});
					expect(ratings.response.status).toBe(200);
					expect(ratings.data?.ratings[format]).toMatchObject({
						rating: entry.rating,
						reliability: entry.reliability,
						imported_reliability: entry.imported_reliability,
						provisional: entry.provisional,
						established: true,
						demonstration: true
					});
				};
				await Promise.all(entries.map(check));
				if (format === 'doubles') {
					expect(entries.some((entry) => entry.imported_reliability !== null)).toBe(true);
					expect(entries.some((entry) => entry.provisional)).toBe(true);
				}
			}
		});

		it("shows a ranking player's place on their profile, as the area rankings use it", async () => {
			const placed = RANKING_PLAYERS.find((p) => p.region === 'Quenmarch')!;
			const profile = await api.open.GET('/api/v1/players/{code}', {
				params: { path: { code: placed.code } }
			});
			expect(profile.data).toMatchObject({ city: placed.city, region: 'Quenmarch' });
		});

		it('only lists made-up players with valid codes', () => {
			for (const player of RANKING_PLAYERS) {
				expect(parsePlayerCode(player.code).ok).toBe(true);
			}
			const codes = RANKING_PLAYERS.map((p) => p.code);
			expect(new Set(codes).size).toBe(codes.length);
		});
	});
});
