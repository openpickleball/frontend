/**
 * `listOrganizerDisputes` caches every match on the page. A page that lands after the account
 * changed (A signed out, B signed in) must not put A's disputes in B's cache.
 */
import { delay, http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { EVENT_MATCH, MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { mockStore } from '#lib/mocks/store.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { MatchCache } from './cache.svelte.js';
import { listOrganizerDisputes } from './services.js';
import { KIT } from './testing.js';

useMockApi();

const CODE = buildCode('match', EVENT_MATCH) as MatchCode;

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
		body: { email: MANAGER_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.organizers = structuredClone(mockStore.accountByEmail(MANAGER_EMAIL)?.organizers ?? []);
	session.mfaEnrolled = true;
});

it("keeps A's disputes out of the cache when B signed in meanwhile", async () => {
	// The cache follows whoever is signed in now, as the app-wide one does.
	const cache = new MatchCache(() => (session.email ? `${session.email}|${KIT}` : null));
	server.use(
		http.get('*/api/v1/me/matches/organizer-disputes', async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			await delay(10);
			return undefined;
		})
	);
	const page = await listOrganizerDisputes(0, { cache, api });
	expect(page.items.map((m) => m.code)).toEqual([CODE]);
	expect(cache.get(CODE)).toBeUndefined();
});
