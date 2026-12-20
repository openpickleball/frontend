/**
 * `/organizer/platforms/{code}` (frontend#519) is for the members of that organizer only. Its load
 * waits for the memberships, and anyone else gets the app's not found page with no request about
 * the organizer's platforms.
 */
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	THISTLE_BAY,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';

// The app-wide client, against the mocks with a cookie jar, as in a browser.
vi.mock('#lib/api/index.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	api: (await import('#lib/mocks/node.js')).cookieJarApi()
}));

useMockApi();

let paths: string[] = [];
server.events.on('request:start', ({ request }) => {
	paths.push(new URL(request.url).pathname);
});

/** A fresh app, as after a page load: no session read yet. */
async function outcome(code: string) {
	vi.resetModules();
	const { load } = await import('./+page');
	type LoadEvent = Parameters<typeof load>[0];
	const url = new URL(`http://localhost/organizer/platforms/${code}`);
	return Promise.resolve(load({ url, params: { code } } as LoadEvent)).catch(
		(thrown: unknown) => thrown
	);
}

// The first import transforms the whole module graph. Up here no hook or test timer runs on it.
await import('./+page');
beforeEach(() => {
	paths = [];
});

describe('/organizer/platforms/{code} load', () => {
	it('sends a signed-out visit to sign in, and back', async () => {
		const thrown = await outcome(LARKSPUR);
		expect(isRedirect(thrown) && thrown.location).toBe(
			`/account/login?next=${encodeURIComponent(`/organizer/platforms/${LARKSPUR}`)}`
		);
	});

	it.each([
		['a player with no membership', VERIFIED_EMAIL, LARKSPUR],
		['a member of another organizer', ORGANIZER_EMAIL, THISTLE_BAY],
		['an unknown code', ORGANIZER_EMAIL, 'G-ZZZZ-0000']
	])('is not found for %s, with no request about its platforms', async (_, email, code) => {
		mockStore.login(email, MOCK_PASSWORD);
		const thrown = await outcome(code);
		expect(isHttpError(thrown, 404)).toBe(true);
		expect(paths).toContain('/api/v1/organizer/organizers');
		expect(paths.filter((path) => path.startsWith('/api/v1/organizer/organizers/'))).toEqual([]);
	});

	it.each([LARKSPUR, LARKSPUR.toLowerCase(), LARKSPUR.replaceAll('-', '')])(
		'gives a member the page at %s',
		async (code) => {
			mockStore.login(ORGANIZER_EMAIL, MOCK_PASSWORD);
			expect(await outcome(code)).toBeUndefined();
		}
	);

	it('gives a match manager, and the admin of an unverified organizer, the page', async () => {
		mockStore.login(MANAGER_EMAIL, MOCK_PASSWORD);
		expect(mockStore.completeMfaLogin(MOCK_TOTP_CODE)).toBe(true);
		expect(await outcome(LARKSPUR)).toBeUndefined();
		expect(await outcome(THISTLE_BAY)).toBeUndefined();
	});
});
