/**
 * `findHold` ends a match's hold in the cache when the holds list doesn't have it. A holds page
 * that lands after the account changed (A signed out, B signed in) is A's, so it must not end a
 * hold that B's own lists put in B's cache meanwhile.
 */
import { HttpResponse, delay, http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { MatchCache } from './cache.svelte.js';
import { findHold } from './services.js';
import { TAMSIN, viewerMatch } from './testing.js';

useMockApi();

const X = buildCode('match', 'H2ZA6TQN4CJ') as MatchCode;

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

beforeEach(async () => {
	session.reset();
	api = browserApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
});

it("keeps B's hold on a match when A's holds page lands without it", async () => {
	// The cache follows whoever is signed in now, as the app-wide one does.
	const cache = new MatchCache(() => (session.email ? `${session.email}|${TAMSIN}` : null));
	server.use(
		http.get('*/api/v1/me/matches/holds', async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			// B's own lists load and cache B's hold on the same match.
			cache.rememberHolds([{ match: viewerMatch({}, { code: X }), vouched: false }]);
			await delay(10);
			// A's page, which doesn't have the match.
			return HttpResponse.json({ items: [], count: 0 });
		})
	);
	expect(await findHold(X, { cache, api })).toBeNull();
	expect(cache.holdOf(X)).toEqual({ vouched: false });
});
