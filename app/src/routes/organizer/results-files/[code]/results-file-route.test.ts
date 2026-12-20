/**
 * `/organizer/results-files/F-MOCK-0001` is for organizer members only, as `/organizer` is. Its load waits for the
 * memberships, and anyone else gets the app's not found page with no organizer Event or results
 * file request.
 */
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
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

const PATH = '/organizer/results-files/F-MOCK-0001';

/** A fresh app, as after a page load: no session read yet. */
async function outcome() {
	vi.resetModules();
	const { load } = await import('./+page');
	type LoadEvent = Parameters<typeof load>[0];
	return Promise.resolve(load({ url: new URL(`http://localhost${PATH}`) } as LoadEvent)).catch(
		(thrown: unknown) => thrown
	);
}

// The first import transforms the whole module graph. Up here no hook or test timer runs on it.
await import('./+page');

beforeEach(() => {
	paths = [];
});

describe('/organizer/results-files/F-MOCK-0001 load', () => {
	it('sends a signed-out visit to sign in, and back', async () => {
		const thrown = await outcome();
		expect(isRedirect(thrown) && thrown.location).toBe(
			`/account/login?next=${encodeURIComponent(PATH)}`
		);
	});

	it('is not found for a player who is not a member, with no organizer request', async () => {
		mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
		const thrown = await outcome();
		expect(isHttpError(thrown, 404)).toBe(true);
		expect(paths).toContain('/api/v1/organizer/organizers');
		expect(paths.filter((p) => p.startsWith('/api/v1/organizer/events'))).toEqual([]);
		expect(paths.filter((p) => p.startsWith('/api/v1/organizer/results-files'))).toEqual([]);
	});

	it('gives a member the page', async () => {
		mockStore.login(ORGANIZER_EMAIL, MOCK_PASSWORD);
		expect(await outcome()).toBeUndefined();
	});
});
