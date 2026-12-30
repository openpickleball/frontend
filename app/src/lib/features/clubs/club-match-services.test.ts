/** The read of a club's matches (frontend#993), against the mock API. Made-up clubs and players only. */
import { beforeEach, expect, it } from 'vitest';
import { GRANTED_CLUB, MOCK_PASSWORD, TARNWICK_CLUB, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { http, HttpResponse } from 'msw';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { clubMatches } from './services.js';

useMockApi();
beforeEach(() => void mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD));

it('gives a match with what a row needs, and nothing about a viewer', async () => {
	const { items, count } = await clubMatches(GRANTED_CLUB, 0, { api: cookieJarApi() });
	expect(count).toBe(1);
	expect(Object.keys(items[0]).sort()).toEqual([
		'bestOf',
		'code',
		'eventName',
		'format',
		'games',
		'playedOn',
		'teamA',
		'teamB'
	]);
	expect(items[0]).toMatchObject({
		format: 'doubles',
		playedOn: '2026-10-25',
		eventName: 'Larkspur Winter League',
		teamA: {
			side: 'a',
			players: [{ displayName: 'Rosa Fenwick' }, { displayName: 'Tamsin Vale' }]
		},
		teamB: { side: 'b' }
	});
	expect(items[0].games[0]).toMatchObject({ number: 1 });
});

it('names no page size, and only a later page has an offset', async () => {
	const asked: string[] = [];
	server.use(
		http.get('*/api/v1/clubs/:code/matches', ({ request }) => {
			asked.push(new URL(request.url).search);
			return HttpResponse.json({ items: [], count: 0 });
		})
	);
	const api = cookieJarApi();
	expect(await clubMatches(TARNWICK_CLUB, 0, { api })).toEqual({ items: [], count: 0 });
	await clubMatches(TARNWICK_CLUB, 5, { api });
	expect(asked).toEqual(['', '?offset=5']);
});

it('throws for a club that is not found', async () => {
	const read = clubMatches('C-ZZZZ-0000', 0, { api: cookieJarApi() });
	await expect(read).rejects.toMatchObject({ kind: 'not_found' });
});
