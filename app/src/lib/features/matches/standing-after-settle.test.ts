/**
 * `standingAfterSettle`: whether a match counts once its dispute is settled, from the holds list
 * read after the settle (plan `organizer-held-matches`, criteria 5 and 6). It never throws.
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { createApi, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { EVENT_MATCH, MANAGER_EMAIL } from '#lib/mocks/fixtures.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { MatchCache } from './cache.svelte.js';
import { standingAfterSettle } from './services.js';
import { KIT } from './testing.js';

useMockApi();

const CODE = buildCode('match', EVENT_MATCH) as MatchCode;
const api: Api = createApi({ baseUrl: 'http://localhost' });
let cache: MatchCache;

beforeEach(() => {
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	cache = new MatchCache(() => `${session.email}|${KIT}`);
});

function holdsList(held: boolean) {
	const match = mockStore.matchOut(mockStore.matchByCode(CODE)!, MANAGER_EMAIL);
	server.use(
		http.get('*/api/v1/me/matches/holds', () =>
			HttpResponse.json(
				held ? { items: [{ match, vouched: false }], count: 1 } : { items: [], count: 0 }
			)
		)
	);
}

it('is held when the holds list has the match', async () => {
	holdsList(true);
	expect(await standingAfterSettle(CODE, { cache, api })).toBe('held');
});

it('counts when the holds list does not have it', async () => {
	holdsList(false);
	expect(await standingAfterSettle(CODE, { cache, api })).toBe('counts');
});

it.each([
	['no answer', () => HttpResponse.error()],
	['a server error', () => new HttpResponse(null, { status: 500 })]
])('is unknown on %s', async (_, answer) => {
	server.use(http.get('*/api/v1/me/matches/holds', answer));
	expect(await standingAfterSettle(CODE, { cache, api })).toBe('unknown');
});
