/**
 * Defect: a player with no role whose first club got no clear answer, and whose clubs could not be
 * read after it, got a not found page at `/organizer`, though the club may exist (frontend#518).
 */
import { HttpResponse, http } from 'msw';
import { beforeAll, expect, it, vi } from 'vitest';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';

// The app-wide client, against the mocks with a cookie jar, as in a browser.
vi.mock('#lib/api/index.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	api: (await import('#lib/mocks/node.js')).cookieJarApi()
}));

useMockApi();

// The first import transforms the page's whole module graph, which can be slow on a busy run.
beforeAll(async () => {
	await import('./+page');
}, 30_000);

async function visit(): Promise<unknown> {
	const { load } = await import('./+page');
	try {
		return await load({ url: new URL('http://localhost/organizer') } as never);
	} catch (thrown) {
		return thrown;
	}
}

it('opens after a create with no clear answer and a failed read of the clubs', async () => {
	mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
	// Read fine first: a member of nothing, an admin of nothing.
	expect(await visit()).toMatchObject({ status: 404 });
	const { session } = await import('#lib/features/auth/index.js');
	expect([session.organizers, session.clubs]).toEqual([[], []]);
	server.use(
		http.post('*/api/v1/clubs', () => HttpResponse.error()),
		http.get('*/api/v1/clubs', () => HttpResponse.json({}, { status: 500 }))
	);
	// The create form's own call, which the feature keeps to itself.
	const { createClub } = await vi.importActual<{
		createClub: (profile: object) => Promise<unknown>;
	}>('#lib/features/clubs/services.js');
	await expect(createClub({ name: 'Osier Lane Club', city: '', region: '' })).rejects.toThrow();
	expect(await visit()).toEqual({ page: 1 });
});
