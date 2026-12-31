/** Who gets what at a club's own address (frontend#993): the load asks nothing about the club. */
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, expect, it, vi } from 'vitest';
import { GRANTED_CLUB, MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';

// The app-wide client, against the mocks with a cookie jar, as in a browser.
vi.mock('#lib/api/index.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	api: (await import('#lib/mocks/node.js')).cookieJarApi()
}));
useMockApi();

let urls: string[] = [];
server.events.on('request:start', ({ request }) => {
	urls.push(request.url);
});

const loadPage = () => import('./[code]/+page.js');
// The first import transforms the whole module graph. Up here no hook or test timer runs on it.
await loadPage();
beforeEach(() => {
	urls = [];
});

/** A fresh app, as after a page load: no session read yet. */
async function visit(code: string): Promise<unknown> {
	vi.resetModules();
	const { load } = await loadPage();
	const url = new URL(`http://localhost/clubs/${code}`);
	return load({ url, params: { code } } as never);
}

it.each([
	['a real club', GRANTED_CLUB],
	['an unknown one', 'C-NONE-0000'],
	['no code at all', 'hello']
])('welcomes a signed-out visitor at %s, and asks nothing about it', async (_, code) => {
	expect(await visit(code)).toEqual({ welcome: true, format: null });
	expect(urls.filter((url) => url.includes(code) || url.includes('/clubs'))).toEqual([]);
});

it('gives any signed-in player the page', async () => {
	mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
	expect(await visit(GRANTED_CLUB)).toEqual({ welcome: false, format: null });
	expect(await visit(`${GRANTED_CLUB}?format=singles`)).toEqual({
		welcome: false,
		format: 'singles'
	});
});

it('sends a visitor to Sign in when that has something to say', async () => {
	vi.resetModules();
	const { load } = await loadPage();
	const { session } = await import('#lib/features/auth/index.js');
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.markSignedOut();
	const url = new URL(`http://localhost/clubs/${GRANTED_CLUB}`);
	const load$ = Promise.resolve(load({ url, params: { code: GRANTED_CLUB } } as never));
	const thrown = await load$.catch((cause: unknown) => cause);
	expect(isRedirect(thrown) && thrown.location).toBe(
		`/account/login?next=${encodeURIComponent(`/clubs/${GRANTED_CLUB}`)}`
	);
});
