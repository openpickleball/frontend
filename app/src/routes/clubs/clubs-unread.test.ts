/**
 * Defect: a club's pages answered not found to its admin when the clubs could not be read
 * (frontend#518). A failed read says nothing about the account, so they say that it failed.
 */
import { HttpResponse, http } from 'msw';
import { isHttpError } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	MOCK_PASSWORD,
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

const PAGES = {
	'the club': () => import('./[code]/+page.js'),
	'its admin page': () => import('./[code]/manage/+page.js'),
	'its admins': () => import('./[code]/admins/+page.js'),
	'its organizers': () => import('./[code]/organizers/+page.js')
};
/** The create form's own call, which the feature keeps to itself. */
const createForm = () =>
	vi.importActual<{ createClub: (profile: object) => Promise<{ club: string }> }>(
		'#lib/features/clubs/services.js'
	);
const failingRead = () =>
	server.use(http.get('*/api/v1/clubs', () => HttpResponse.json({}, { status: 500 })));

// The first import transforms the whole module graph. Up here no hook or test timer runs on it.
await Promise.all(Object.values(PAGES).map((page) => page()));
await createForm();

async function visit(page: keyof typeof PAGES, code: string): Promise<unknown> {
	const { load } = await PAGES[page]();
	const url = new URL(`http://localhost/clubs/${code}`);
	return load({ url, params: { code } }).catch((thrown: unknown) => thrown);
}

describe.each(Object.keys(PAGES) as (keyof typeof PAGES)[])('the load of %s', (page) => {
	it('says that the clubs could not be loaded, never not found', async () => {
		vi.resetModules();
		mockStore.login(CARETAKER_EMAIL, MOCK_PASSWORD);
		failingRead();
		const thrown = await visit(page, GRANTED_CLUB);
		expect(isHttpError(thrown) && thrown.status).toBe(503);
		expect(isHttpError(thrown) && thrown.body.message).toContain("couldn't load your clubs");
	});
});

it('keeps the pages of a club the app knew, when the clubs fail again and again', async () => {
	vi.resetModules();
	mockStore.login(CARETAKER_EMAIL, MOCK_PASSWORD);
	expect(await visit('the club', GRANTED_CLUB)).toBeUndefined();
	failingRead();
	const { loadAccountState, session } = await import('#lib/features/auth/index.js');
	await loadAccountState();
	await expect.poll(() => session.clubsFailed).toBe(true);
	expect(await visit('its admins', GRANTED_CLUB)).toBeUndefined();
	expect(await visit('its admin page', GRANTED_CLUB)).toBeUndefined();
	expect(await visit('the club', GRANTED_CLUB)).toBeUndefined();
});

it('opens a club that was just created while the clubs could not be read', async () => {
	vi.resetModules();
	mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
	failingRead();
	await visit('the club', GRANTED_CLUB);
	const { createClub } = await createForm();
	const made = await createClub({ name: 'Osier Lane Club', city: '', region: '' });
	expect(await visit('its admin page', made.club)).toBeUndefined();
	// Another club is still unknown: the new one is not the whole list.
	const other = await visit('its admin page', GRANTED_CLUB);
	expect(isHttpError(other) && other.status).toBe(503);
});
