// `GET players/search` with a region, as `find_players` and `SearchThrottle` in the backend's
// `apps/players/api.py` (v0.3.0). Every player and place is made up.
import { describe, expect, it } from 'vitest';
import {
	MINOR_PLAYER,
	MOCK_PASSWORD,
	NO_BIRTH_DATE_PLAYER,
	PLACE_PLAYERS,
	PLAYERS,
	VERIFIED_EMAIL
} from './fixtures';
import { createSearchHandlers } from './handlers/search';
import { server, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

type Answer = {
	items: { code: string; display_name: string; city: string | null; region: string | null }[];
	has_more: boolean | null;
	errors?: { field: string; code: string }[];
};

/** Signed in as the made-up player, straight in the store. */
const signIn = (email = VERIFIED_EMAIL) => mockStore.login(email, MOCK_PASSWORD);

async function search(query: Record<string, string>) {
	const response = await fetch(
		`http://localhost/api/v1/players/search?${new URLSearchParams(query)}`
	);
	return { response, body: (await response.json()) as Answer };
}
const names = (body: Answer) => body.items.map((item) => item.display_name);
const problems = (body: Answer) => body.errors?.map((e) => [e.field, e.code]);

const LARKENFELL = 'Larkenfell';
const EDDLEWICK = PLACE_PLAYERS.filter((p) => p.city === 'Eddlewick');

describe('the search mock with a region', () => {
	it('lists the players of a city, and of the whole region, ignoring case and outer spaces', async () => {
		signIn();
		const city = await search({ region: 'QUENMARCH ', city: ' zorvale' });
		expect(names(city.body)).toEqual(['Oren Quill', 'Tamsin Vale']);
		expect(city.body.has_more).toBe(false);
		const region = await search({ region: LARKENFELL, limit: '20' });
		expect(region.body.items).toHaveLength(20);
		expect(region.body.items.every((item) => item.region === LARKENFELL)).toBe(true);
		expect(EDDLEWICK.length).toBeLessThan(PLACE_PLAYERS.length);
	});

	it('orders by name and gives pages that do not overlap, with has_more until the last', async () => {
		signIn();
		const first = await search({ region: LARKENFELL, limit: '20' });
		const second = await search({ region: LARKENFELL, limit: '20', offset: '20' });
		expect([first.body.has_more, second.body.has_more]).toEqual([true, false]);
		const all = [...names(first.body), ...names(second.body)];
		expect(all).toHaveLength(PLACE_PLAYERS.length);
		expect(all).toEqual([...all].sort((a, b) => a.localeCompare(b)));
	});

	it('matches a name too when there is one', async () => {
		signIn();
		const { body } = await search({ region: 'Quenmarch', q: 'qui' });
		expect(names(body)).toEqual(['Oren Quill']);
		expect((await search({ region: LARKENFELL, q: 'quill' })).body.items).toEqual([]);
	});

	it('leaves out a hidden place, a player out of search, an inactive one and one with no birth date', async () => {
		signIn();
		for (const code of [
			PLAYERS.find((p) => p.key === 'saul')!.code,
			MINOR_PLAYER.code,
			NO_BIRTH_DATE_PLAYER.code
		]) {
			Object.assign(mockStore.playerByCode(code)!, { city: 'Plinthaven', region: 'Ostrevain' });
		}
		const wren = mockStore.playerByCode(NO_BIRTH_DATE_PLAYER.code)!;
		wren.privacy.search_visibility = 'signed_in';
		wren.privacy.city_region_visibility = 'signed_in';
		// Idris hides his place, and the made-up ranking players there are out of search.
		expect(names((await search({ region: 'Ostrevain' })).body)).toEqual(['Kit Ashdown']);
	});

	it('leaves out your own player too while you hide your place', async () => {
		signIn();
		mockStore.playerByCode(PLAYERS[0].code)!.privacy.city_region_visibility = 'private';
		expect(names((await search({ region: 'Quenmarch' })).body)).toEqual(['Oren Quill']);
	});

	it('reaches 200 players at most, and says no more follow there', async () => {
		signIn();
		const base = mockStore.playerByCode(PLACE_PLAYERS[0].code)!;
		for (let n = 0; n < 200; n++) {
			mockStore.state.players.push({ ...base, displayName: `Many ${String(n).padStart(3, '0')}` });
		}
		const last = await search({ region: LARKENFELL, limit: '20', offset: '190' });
		expect(last.body.items).toHaveLength(10);
		expect(last.body.has_more).toBe(false);
		const deep = await search({ region: LARKENFELL, offset: '200' });
		expect(deep.response.status).toBe(422);
		expect(problems(deep.body)).toEqual([['query.offset', 'too_deep']]);
	});

	it('refuses a blank place, a city or an offset with no region, and nothing to search for', async () => {
		signIn();
		for (const [query, expected] of [
			[{ region: ' ' }, [['query.region', 'blank']]],
			[{ region: 'x'.repeat(101) }, [['query.region', 'too_long']]],
			[{ region: LARKENFELL, city: '' }, [['query.city', 'blank']]],
			[{ q: 'kit', city: 'Eddlewick' }, [['query.city', 'region_required']]],
			[{ q: 'kit', offset: '20' }, [['query.offset', 'region_required']]],
			[{}, [['query.q', 'missing']]],
			[{ region: LARKENFELL, q: 'ki' }, [['query.q', 'too_short']]]
		] as const) {
			const { response, body } = await search(query);
			expect(response.status, JSON.stringify(query)).toBe(422);
			expect(problems(body), JSON.stringify(query)).toEqual(expected);
		}
	});

	it('still has no pages for a search by name alone', async () => {
		signIn();
		expect((await search({ q: 'kit' })).body.has_more).toBeNull();
	});

	it('takes 100 searches with a region a day, then waits for the next UTC day', async () => {
		signIn();
		const midnight = Date.UTC(2026, 11, 13);
		let now = midnight - 5 * 3_600_000;
		server.use(...createSearchHandlers(mockStore, { perMinute: 1000, now: () => now }));
		for (let n = 0; n < 100; n++) await search({ region: LARKENFELL, limit: '1' });
		const refused = await search({ region: LARKENFELL });
		expect(refused.response.status).toBe(429);
		expect(refused.response.headers.get('Retry-After')).toBe('18000');
		// A search by name alone still works, and a new day starts a new count.
		expect((await search({ q: 'kit' })).response.status).toBe(200);
		now = midnight;
		expect((await search({ region: LARKENFELL })).response.status).toBe(200);
	});

	it('counts a refused region, but not a search the minute limit refused', async () => {
		signIn();
		let now = 0;
		server.use(
			...createSearchHandlers(mockStore, { perMinute: 1, perPlaceDay: 2, now: () => now })
		);
		expect((await search({ region: '' })).response.status).toBe(422);
		expect((await search({ region: LARKENFELL })).response.headers.get('Retry-After')).toBe('60');
		now = 60_000;
		expect((await search({ region: LARKENFELL })).response.status).toBe(200);
		now = 120_000;
		expect((await search({ region: LARKENFELL })).response.status).toBe(429);
	});
});
