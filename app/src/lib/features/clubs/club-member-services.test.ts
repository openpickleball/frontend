/** The calls for a club's members (frontend#993), against the mock API. Made-up clubs only. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { listStamp } from '#lib/features/players/index.js';
import { clubMembersOf } from '#lib/mocks/clubs.js';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	TARNWICK_CLUB,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { clubMembers, joinClub, leaveClub, myMemberships, setHomeClub } from './services.js';

const server = useMockApi();
beforeEach(() => {
	mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD);
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
});
afterEach(() => session.reset());

/** How many changes of their own a kept list's stamp counts. */
const changes = () => Number(listStamp()?.split(' ')[0]);

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!.code;
const joined = () =>
	clubMembersOf(mockStore)
		.filter((row) => row.player === tamsin)
		.map((row) => row.club);

/** The body of each PATCH of the player, as it was sent. */
function patches(): unknown[] {
	const bodies: unknown[] = [];
	server.events.on('request:start', ({ request }) => {
		if (request.method !== 'PATCH') return;
		void request
			.clone()
			.json()
			.then((body) => bodies.push(body));
	});
	return bodies;
}

it('joins, reads and leaves, and counts each change', async () => {
	const api = cookieJarApi();
	const before = changes();
	expect(await joinClub(TARNWICK_CLUB, { api })).toMatchObject({ club: TARNWICK_CLUB });
	expect(joined()).toEqual([TARNWICK_CLUB]);
	expect((await myMemberships({ api })).map((club) => club.club)).toEqual([TARNWICK_CLUB]);
	expect(changes()).toBe(before + 1);
	await leaveClub(TARNWICK_CLUB, { api });
	expect(joined()).toEqual([]);
	expect(changes()).toBe(before + 2);
});

it('sets and removes the home club, and sends nothing else with it', async () => {
	const bodies = patches();
	const api = cookieJarApi();
	const before = changes();
	expect(await setHomeClub(TARNWICK_CLUB, { api })).toEqual({
		code: TARNWICK_CLUB,
		name: 'Tarnwick Paddle Club'
	});
	expect(await setHomeClub(null, { api })).toBeNull();
	expect(bodies).toEqual([{ home_club: TARNWICK_CLUB }, { home_club: null }]);
	expect(joined()).toEqual([TARNWICK_CLUB]);
	expect(changes()).toBe(before + 2);
});

it.each([
	['joinClub', (api: Api) => joinClub(TARNWICK_CLUB, { api })],
	['leaveClub', (api: Api) => leaveClub(TARNWICK_CLUB, { api })],
	['setHomeClub', (api: Api) => setHomeClub(TARNWICK_CLUB, { api })]
])('%s counts an answer that was lost, and not a refusal', async (_, send) => {
	const api = cookieJarApi();
	const answer = (response: () => Response) =>
		server.use(
			http.all('*/api/v1/clubs/:code/membership', response),
			http.patch('*/api/v1/me/player', response)
		);
	const before = changes();
	answer(() => HttpResponse.json({ code: 'conflict', message: 'x' }, { status: 409 }));
	await expect(send(api)).rejects.toMatchObject({ status: 409 });
	expect(changes()).toBe(before);
	answer(() => HttpResponse.error());
	await expect(send(api)).rejects.toMatchObject({ kind: 'network' });
	expect(changes()).toBe(before + 1);
});

it('reads a page of members, by name when there is a text', async () => {
	const api = cookieJarApi();
	const all = await clubMembers(GRANTED_CLUB, {}, { api });
	expect(all.count).toBe(all.items.length);
	const second = await clubMembers(GRANTED_CLUB, { offset: 1 }, { api });
	expect(second.items).toEqual(all.items.slice(1));
	expect((await clubMembers(GRANTED_CLUB, { q: 'quill' }, { api })).items).toMatchObject([
		{ display_name: 'Oren Quill' }
	]);
	await expect(
		clubMembers(GRANTED_CLUB, {}, { api, signal: AbortSignal.abort() })
	).rejects.toBeDefined();
});
