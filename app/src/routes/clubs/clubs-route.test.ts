/**
 * The club pages (frontend#518) are for the club's admins. Their load waits for the clubs, so an
 * admin who just signed in gets the page, and anyone else the app's not found page with no request
 * about the club.
 */
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	TARNWICK_CLUB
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

const PAGES = {
	'the club': () => import('./[code]/+page.js'),
	'its admin page': () => import('./[code]/manage/+page.js'),
	'its admins': () => import('./[code]/admins/+page.js'),
	'its organizers': () => import('./[code]/organizers/+page.js')
};

// The first import transforms the whole module graph. Up here no hook or test timer runs on it.
await Promise.all(Object.values(PAGES).map((page) => page()));

beforeEach(() => {
	paths = [];
});

describe.each(Object.entries(PAGES))('the load of %s', (_, page) => {
	/** A fresh app, as after a page load: no session read yet. */
	async function outcome(code: string): Promise<unknown> {
		vi.resetModules();
		const { load } = await page();
		const url = new URL(`http://localhost/clubs/${code}`);
		return load({ url, params: { code } }).catch((thrown: unknown) => thrown);
	}

	it('sends a signed-out visit to sign in, and back', async () => {
		const thrown = await outcome(GRANTED_CLUB);
		expect(isRedirect(thrown) && thrown.location).toBe(
			`/account/login?next=${encodeURIComponent(`/clubs/${GRANTED_CLUB}`)}`
		);
	});

	it('gives an admin the page, with the code in any case', async () => {
		mockStore.login(CARETAKER_EMAIL, MOCK_PASSWORD);
		expect(await outcome(GRANTED_CLUB.toLowerCase())).toBeUndefined();
	});

	it.each([
		['an admin of another club', CARETAKER_EMAIL, TARNWICK_CLUB],
		['an organizer the club allows', ORGANIZER_EMAIL, GRANTED_CLUB],
		['an unknown club', CARETAKER_EMAIL, 'C-NONE-0000']
	])('is not found for %s, with no request about it', async (_, email, code) => {
		mockStore.login(email, MOCK_PASSWORD);
		expect(isHttpError(await outcome(code), 404)).toBe(true);
		expect(paths.filter((path) => path.startsWith('/api/v1/clubs/'))).toEqual([]);
	});
});
