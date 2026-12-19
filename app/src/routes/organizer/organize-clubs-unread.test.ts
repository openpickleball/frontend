/**
 * Defect: `/organizer` answered not found to a club admin whose clubs could not be read, and kept an
 * organizer member waiting for clubs that never came (frontend#518).
 */
import { HttpResponse, delay, http } from 'msw';
import { isHttpError } from '@sveltejs/kit';
import { beforeAll, expect, it, vi } from 'vitest';
import {
	CARETAKER_EMAIL,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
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

const CLUBS = '*/api/v1/clubs';

// The first import transforms the page's whole module graph, which can be slow on a busy run.
beforeAll(async () => {
	await import('./+page');
}, 30_000);

/** What a fresh app answers, as after a page load. */
async function outcome(): Promise<unknown> {
	vi.resetModules();
	const { load } = await import('./+page');
	try {
		return await load({ url: new URL('http://localhost/organizer') } as never);
	} catch (thrown) {
		return thrown;
	}
}

it('opens for a club admin whose clubs could not be read', async () => {
	mockStore.login(CARETAKER_EMAIL, MOCK_PASSWORD);
	server.use(http.get(CLUBS, () => HttpResponse.json({}, { status: 500 })));
	expect(await outcome()).toEqual({ page: 1 });
	const { session } = await import('#lib/features/auth/index.js');
	expect([session.clubs, session.clubsFailed]).toEqual([null, true]);
});

it('opens for an organizer member before the clubs answer', async () => {
	mockStore.login(ORGANIZER_EMAIL, MOCK_PASSWORD);
	server.use(
		http.get(CLUBS, async () => {
			await delay('infinite');
			return HttpResponse.json([]);
		})
	);
	const late = new Promise((resolve) => setTimeout(() => resolve('waiting'), 2000));
	expect(await Promise.race([outcome(), late])).toEqual({ page: 1 });
});

it('is still not found for a player known to have neither role', async () => {
	mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
	expect(isHttpError(await outcome(), 404)).toBe(true);
});
