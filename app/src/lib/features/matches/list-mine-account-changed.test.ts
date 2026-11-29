/**
 * The lists of the signed-in player's own matches cache every match on the page. A page that
 * lands after the account changed (A signed out, B signed in) must not put A's matches, or A's
 * holds, in B's cache, as `listOrganizerDisputes` already guards.
 */
import { delay, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { MatchCache } from './cache.svelte.js';
import {
	listAwaitingConfirmation,
	listMatches,
	listMyDisputes,
	listMyHolds,
	listMyMatches
} from './services.js';
import { TAMSIN } from './testing.js';

useMockApi();

/** The real client with a cookie jar, as a browser has. */
function browserApi(): Api {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: fetchWithJar, getCookies });
}

let api: Api;
let cache: MatchCache;

beforeEach(async () => {
	session.reset();
	api = browserApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
	// The cache follows whoever is signed in now, as the app-wide one does.
	cache = new MatchCache(() => (session.email ? `${session.email}|${TAMSIN}` : null));
});

/** While the request is on its way, A signs out and B signs in. The answer is still A's. */
function switchAccountsDuring(path: string) {
	server.use(
		http.get(`*${path}`, async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			await delay(10);
			return undefined;
		})
	);
}

describe("a page that lands after the account changed stays out of B's cache", () => {
	it.each([
		[
			'listMatches',
			`/api/v1/players/${TAMSIN}/matches`,
			() => listMatches(TAMSIN, 0, { cache, api })
		],
		['listMyMatches', '/api/v1/me/matches', () => listMyMatches(['confirmed'], 0, { cache, api })],
		[
			'listAwaitingConfirmation',
			'/api/v1/me/matches/awaiting-confirmation',
			() => listAwaitingConfirmation(0, { cache, api })
		],
		['listMyDisputes', '/api/v1/me/matches/disputes', () => listMyDisputes(0, { cache, api })]
	] as const)('%s', async (_name, path, read) => {
		switchAccountsDuring(path);
		const page = await read();
		expect(page.items.length).toBeGreaterThan(0);
		for (const match of page.items) expect(cache.get(match.code)).toBeUndefined();
	});

	it('listMyHolds, its matches and its holds', async () => {
		switchAccountsDuring('/api/v1/me/matches/holds');
		const page = await listMyHolds(0, { cache, api });
		expect(page.items.length).toBeGreaterThan(0);
		for (const hold of page.items) {
			expect(cache.get(hold.match.code)).toBeUndefined();
			expect(cache.holdOf(hold.match.code)).toBeUndefined();
		}
	});
});
