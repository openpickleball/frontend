// `searchByPlace` against the mock backend: what it sends, and what it makes of each answer.
import { describe, expect, it } from 'vitest';
import { allauthParams, createApi } from '#lib/api/index.js';
import { MOCK_PASSWORD, PLACE_PLAYERS, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { createSearchHandlers } from '#lib/mocks/handlers/search.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { searchByPlace, searchPlayers } from './search.js';

useMockApi();

const BASE = 'http://localhost';

/** The real client with a cookie jar, signed in as the mock player, and every search it sent. */
async function signedIn(answer?: () => Promise<Response>) {
	const jar = new Map<string, string>();
	const sent: Record<string, string>[] = [];
	const fetchWithJar: typeof fetch = async (input, init) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		if (url.pathname.endsWith('/players/search')) {
			sent.push(Object.fromEntries(url.searchParams));
			if (answer) return answer();
		}
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	const api = createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies });
	await api.initCsrf();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	return { api, sent };
}

const LARKENFELL = { region: 'Larkenfell', city: '', q: '' };

describe('searchByPlace', () => {
	it('sends the region and the city, and the name only when there is one', async () => {
		const { api, sent } = await signedIn();
		await searchByPlace({ region: 'Larkenfell', city: 'Tallowmere', q: '' }, { api });
		await searchByPlace({ region: 'Larkenfell', city: 'Tallowmere', q: ' zeb ' }, { api });
		expect(sent).toEqual([
			{ region: 'Larkenfell', city: 'Tallowmere', limit: '20' },
			{ region: 'Larkenfell', city: 'Tallowmere', q: 'zeb', limit: '20' }
		]);
	});

	it('never sends a blank city or name, and sends nothing without a region', async () => {
		const { api, sent } = await signedIn();
		await searchByPlace({ region: 'Larkenfell', city: ' ', q: ' ' }, { api });
		expect(sent).toEqual([{ region: 'Larkenfell', limit: '20' }]);
		expect(await searchByPlace({ region: ' ', city: 'Berlin', q: '' }, { api })).toEqual({
			ok: false,
			kind: 'invalid',
			retryAfter: null
		});
		expect(sent).toHaveLength(1);
	});

	it('gives a page of 20 with the place and ratings, then the rest from the offset', async () => {
		const { api, sent } = await signedIn();
		const first = await searchByPlace(LARKENFELL, { api });
		if (!first.ok) throw new Error('refused');
		expect([first.items.length, first.sent, first.hasMore]).toEqual([20, 20, true]);
		const rated = first.items.find((hit) => hit.ratings);
		expect(rated).toMatchObject({
			region: 'Larkenfell',
			ratings: [{ format: 'doubles', demonstration: true }]
		});
		const rest = await searchByPlace({ ...LARKENFELL, offset: 20 }, { api });
		if (!rest.ok) throw new Error('refused');
		expect(sent.at(-1)).toEqual({ region: 'Larkenfell', limit: '20', offset: '20' });
		expect(rest.hasMore).toBe(false);
		expect(first.items.length + rest.items.length).toBe(PLACE_PLAYERS.length);
	});

	it('counts a row it could not read as sent, and leaves it out', async () => {
		const row = {
			code: PLACE_PLAYERS[0].code,
			display_name: 'Zebedee Umberfield',
			city: null,
			region: null,
			ratings: {}
		};
		const { api } = await signedIn(async () =>
			Response.json({ items: [row, { ...row, code: 'nonsense' }], has_more: true })
		);
		expect(await searchByPlace(LARKENFELL, { api })).toEqual({
			ok: true,
			items: [{ code: row.code, name: row.display_name }],
			sent: 2,
			hasMore: true
		});
	});

	it('reads a refusal as the search by name does', async () => {
		const { api } = await signedIn();
		server.use(...createSearchHandlers(mockStore, { perPlaceDay: 0, now: () => 68_400_000 }));
		expect(await searchByPlace(LARKENFELL, { api })).toEqual({
			ok: false,
			kind: 'throttled',
			retryAfter: 18_000
		});
		const signedOut = createApi({ baseUrl: BASE });
		mockStore.logout();
		expect(await searchByPlace(LARKENFELL, { api: signedOut })).toMatchObject({
			kind: 'signed-out'
		});
		const offline = createApi({
			baseUrl: BASE,
			fetch: () => Promise.reject(new TypeError('Failed to fetch'))
		});
		expect(await searchByPlace(LARKENFELL, { api: offline })).toMatchObject({ kind: 'offline' });
	});

	it('reports the agreements hold on its own', async () => {
		const { api } = await signedIn(async () =>
			Response.json({ code: 'agreements_required', message: '', errors: [] }, { status: 403 })
		);
		expect(await searchByPlace(LARKENFELL, { api })).toMatchObject({ kind: 'held' });
	});

	it('throws when the search was cancelled', async () => {
		const { api } = await signedIn();
		const controller = new AbortController();
		const pending = searchByPlace(LARKENFELL, { api, signal: controller.signal });
		controller.abort();
		await expect(pending).rejects.toBeDefined();
	});

	it('leaves the search by name as it was', async () => {
		const { api, sent } = await signedIn();
		const result = await searchPlayers('ash', { api });
		expect(sent).toEqual([{ q: 'ash', limit: '10' }]);
		expect(Object.keys(result)).toEqual(['ok', 'items']);
	});
});
