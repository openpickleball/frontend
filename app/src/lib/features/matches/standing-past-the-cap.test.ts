/**
 * The app reads at most 10 pages of 100 of the holds list. When the list goes on after that, a
 * match that was not on those pages can still be held, so the app can't say that it counts.
 */
import { HttpResponse, http } from 'msw';
import { expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { COUNTED_EVENT_MATCH, EVENT_MATCH, MANAGER_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { MatchCache } from './cache.svelte.js';
import { standingAfterSettle } from './services.js';
import { KIT } from './testing.js';

useMockApi();

it('is unknown when the holds list goes on past the last page the app reads', async () => {
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	const other = mockStore.matchByCode(buildCode('match', COUNTED_EVENT_MATCH))!;
	const hold = { match: mockStore.matchOut(other, MANAGER_EMAIL), vouched: false };
	let pages = 0;
	server.use(
		http.get('*/api/v1/me/matches/holds', () => {
			pages += 1;
			return HttpResponse.json({ items: Array(100).fill(hold), count: 1001 });
		})
	);
	const standing = await standingAfterSettle(buildCode('match', EVENT_MATCH) as MatchCode, {
		cache: new MatchCache(() => `${MANAGER_EMAIL}|${KIT}`),
		api: createApi({ baseUrl: 'http://localhost' })
	});
	expect(pages).toBe(10);
	expect(standing).toBe('unknown');
});
