import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { PAGE_SIZE, fetchRankings, formatAsOf, toRankingPage } from './rankings.js';

useMockApi();

const BASE = 'http://localhost';

/** The real client with a cookie jar, as a browser has, recording each request's address. */
function browserApi() {
	const jar = new Map<string, string>();
	const urls: URL[] = [];
	const fetchWithJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		urls.push(new URL(request.url));
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return { api: createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies }), urls };
}

let api: Api;
let urls: URL[];

async function signIn() {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	urls.length = 0;
}

beforeEach(async () => {
	const browser = browserApi();
	api = browser.api;
	urls = browser.urls;
	await api.initCsrf();
});

describe('fetchRankings', () => {
	it('is refused for a signed-out visitor', async () => {
		await expect(fetchRankings('doubles', null, 0, { api })).rejects.toMatchObject({
			status: 401
		});
	});

	describe('signed in', () => {
		beforeEach(signIn);

		it('asks for one page of the format, with no area', async () => {
			const page = await fetchRankings('singles', null, 0, { api });
			const query = urls[0].searchParams;
			expect(urls[0].pathname).toBe('/api/v1/rankings');
			expect(query.get('rating_format')).toBe('singles');
			expect(query.get('limit')).toBe(String(PAGE_SIZE));
			expect(query.get('offset')).toBe('0');
			expect(query.has('region')).toBe(false);
			expect(page.entries).toHaveLength(PAGE_SIZE);
			expect(page.asOf).toBe('2026-12-03');
			expect(page.areaTooSmall).toBe(false);
		});

		it('keeps the backend order and the ranks it sent, equal ratings sharing one', async () => {
			const page = await fetchRankings('doubles', null, 0, { api });
			const ranks = page.entries.map((entry) => entry.rank);
			expect(ranks.slice(0, 4)).toEqual([1, 2, 2, 4]);
			const ratings = page.entries.map((entry) => entry.rating);
			expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
		});

		it('pages on with the offset while the backend says there is more', async () => {
			const first = await fetchRankings('doubles', null, 0, { api });
			expect(first.received).toBe(PAGE_SIZE);
			expect(first.hasMore).toBe(true);
			const next = await fetchRankings('doubles', null, first.received, { api });
			expect(urls[1].searchParams.get('offset')).toBe(String(PAGE_SIZE));
			expect(next.entries[0].code).not.toBe(first.entries[0].code);
			expect(next.hasMore).toBe(false);
		});

		it('sends the region, and the city with it', async () => {
			await fetchRankings('doubles', { region: 'Quenmarch' }, 0, { api });
			expect(urls[0].searchParams.get('region')).toBe('Quenmarch');
			expect(urls[0].searchParams.has('city')).toBe(false);
			await fetchRankings('doubles', { region: 'Quenmarch', city: 'Zorvale' }, 0, { api });
			expect(urls[1].searchParams.get('city')).toBe('Zorvale');
		});

		it('says an area with too few players lists nobody', async () => {
			const page = await fetchRankings('doubles', { region: 'Quenmarch', city: 'Nowhere' }, 0, {
				api
			});
			expect(page).toMatchObject({ entries: [], areaTooSmall: true });
		});

		it('throws the backend refusal, a 429 with its status', async () => {
			server.use(
				http.get('*/api/v1/rankings', () => new HttpResponse(null, { status: 429 }), {
					once: true
				})
			);
			await expect(fetchRankings('doubles', null, 0, { api })).rejects.toMatchObject({
				status: 429
			});
		});
	});
});

describe('toRankingPage', () => {
	it('skips an entry whose code does not parse, and still counts it as received', () => {
		const page = toRankingPage({
			rating_format: 'doubles',
			region: null,
			city: null,
			as_of: null,
			demonstration: true,
			area_too_small: false,
			has_more: true,
			entries: [
				{
					rank: 1,
					code: '12',
					display_name: 'Maple Ridge',
					rating: 4,
					reliability: 80,
					imported_reliability: null,
					established: true,
					provisional: false,
					demonstration: true
				}
			]
		});
		expect(page.entries).toEqual([]);
		expect(page.received).toBe(1);
		expect(page.hasMore).toBe(true);
	});
});

describe('formatAsOf', () => {
	it('writes the date out, with no shift for the time zone', () => {
		expect(formatAsOf('2026-12-03')).toBe('3 December 2026');
		expect(formatAsOf('2026-01-01')).toBe('1 January 2026');
	});

	it('is null for what is not a date', () => {
		expect(formatAsOf('yesterday')).toBeNull();
		expect(formatAsOf('2026-13-40')).toBeNull();
	});
});
