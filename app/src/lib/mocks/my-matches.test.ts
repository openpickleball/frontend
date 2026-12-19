/**
 * The mock of `GET me/matches` (`list_my_matches`, backend#407): the signed-in account's player's
 * matches, filtered by `show` on each match's one state (`viewer_state`), as backend#445 will.
 * Several values combine as "any of", newest first, and an unknown or empty value is a 422 that
 * does not echo it.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { CLUB_MATCH, MOCK_PASSWORD, ORGANIZER_EMAIL, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

type MyMatchState = components['schemas']['MyMatchState'];

const match = (random: string) => buildCode('match', random);
const TAMSIN = PLAYERS.find((p) => p.key === 'tamsin')!.code;

// Seed matches for Tamsin (player@example.com).
const WAITING_ON_ME = match('7QK2H9WD3NF'); // pending, Bea's team confirmed
const ALREADY_CONFIRMED = match('X4NC2GHJ9VQ'); // pending, Tamsin confirmed
const HELD = match('H2ZA6TQN4CJ'); // confirmed, held, Tamsin's team has not vouched
const HELD_VOUCHED = match('6YEM3HNV8QT'); // confirmed, held, Tamsin's team vouched
const VOIDED = match('B8TS4PCX1JW');
const NOT_MINE = match('C4VD8RME2TX'); // Oren against Bea

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}

const list = (api: Api, show?: MyMatchState[], page: { limit?: number; offset?: number } = {}) =>
	api.open.GET('/api/v1/me/matches', { params: { query: { show, ...page } } });

/** Every match code of Tamsin's on one page of 100. */
async function codes(show?: MyMatchState[]): Promise<string[]> {
	const { data } = await list(await signedIn(), show, { limit: 100 });
	return data!.items.map((m) => m.code);
}

const mine = () => mockStore.state.matches.filter((m) => [...m.teamA, ...m.teamB].includes(TAMSIN));

describe('list_my_matches', () => {
	it('lists every match of the player, newest first, without show', async () => {
		const api = await signedIn();
		const { data, response } = await list(api);
		expect(response.status).toBe(200);
		expect(data!.count).toBe(mine().length);
		expect(data!.items).toHaveLength(20);
		expect(data!.items[0].code).toBe(WAITING_ON_ME);
		const history = await api.open.GET('/api/v1/players/{code}/matches', {
			params: { path: { code: TAMSIN }, query: { limit: 100 } }
		});
		expect(await codes()).toEqual(history.data!.items.map((m) => m.code));
	});

	it('never lists a match the player did not play in', async () => {
		const all = await codes(['needs-you', 'waiting', 'disputed', 'on-hold', 'confirmed', 'voided']);
		expect(all).not.toContain(NOT_MINE);
		expect(all).toHaveLength(mine().length);
	});

	it('lists the disputed and voided matches by status, and confirmed ones with no hold', async () => {
		for (const status of ['disputed', 'voided'] as const) {
			const expected = mine()
				.filter((m) => m.status === status)
				.map((m) => m.code);
			expect([...(await codes([status]))].sort()).toEqual([...expected].sort());
		}
		const confirmed = mine()
			.filter((m) => m.status === 'confirmed' && !m.hold)
			.map((m) => m.code);
		expect([...(await codes(['confirmed']))].sort()).toEqual([...confirmed].sort());
		expect(await codes(['voided'])).toContain(VOIDED);
	});

	it("lists each match under exactly one state, the match's viewer_state", async () => {
		const api = await signedIn();
		const states: MyMatchState[] = [
			'needs-you',
			'waiting',
			'on-hold',
			'disputed',
			'confirmed',
			'voided'
		];
		const seen: string[] = [];
		for (const state of states) {
			const { data } = await list(api, [state], { limit: 100 });
			for (const item of data!.items) expect(item.viewer_state, item.code).toBe(state);
			seen.push(...data!.items.map((m) => m.code));
		}
		expect(new Set(seen).size).toBe(seen.length);
		expect([...seen].sort()).toEqual(
			mine()
				.map((m) => m.code)
				.sort()
		);
	});

	it("lists the pending matches the player's team confirmed as waiting", async () => {
		const got = await codes(['waiting']);
		expect(got).toContain(ALREADY_CONFIRMED);
		expect(got).not.toContain(WAITING_ON_ME);
		for (const code of got) {
			expect(mockStore.state.matches.find((m) => m.code === code)!.status).toBe('pending');
		}
	});

	it('lists the matches to confirm and the holds to vouch for as needs-you', async () => {
		const got = await codes(['needs-you']);
		expect(got).toContain(WAITING_ON_ME);
		expect(got).toContain(HELD);
		expect(got).not.toContain(ALREADY_CONFIRMED);
		expect(got).not.toContain(HELD_VOUCHED);
	});

	it('lists a held match as needs-you until its side vouches, then on-hold, never confirmed', async () => {
		const club = mockStore.state.matches.find((m) => m.code === match(CLUB_MATCH))!;
		club.status = 'confirmed';
		club.hold = { vouched: [], otherVouched: false };
		const got = await codes(['on-hold']);
		expect([...got].sort()).toEqual([HELD_VOUCHED, match(CLUB_MATCH)].sort());
		expect(await codes(['needs-you'])).toContain(HELD);
		// Nobody vouches for a Club-only match as a player, so it is not the player's to do.
		expect(await codes(['needs-you'])).not.toContain(match(CLUB_MATCH));
		const confirmed = await codes(['confirmed']);
		for (const held of [HELD, HELD_VOUCHED, match(CLUB_MATCH)])
			expect(confirmed).not.toContain(held);
	});

	it('leaves a held match out of on-hold and needs-you once it is voided', async () => {
		const held = mockStore.state.matches.find((m) => m.code === HELD)!;
		held.status = 'voided';
		expect(await codes(['on-hold'])).not.toContain(HELD);
		expect(await codes(['needs-you'])).not.toContain(HELD);
	});

	it('lists a disputed match as disputed even while it is held', async () => {
		const club = mockStore.state.matches.find((m) => m.code === match(CLUB_MATCH))!;
		club.hold = { vouched: [], otherVouched: false };
		expect(await codes(['disputed'])).toContain(match(CLUB_MATCH));
		expect(await codes(['on-hold'])).not.toContain(match(CLUB_MATCH));
	});

	it('combines several values as any of', async () => {
		const both = await codes(['on-hold', 'confirmed']);
		const held = await codes(['on-hold']);
		const confirmed = await codes(['confirmed']);
		expect([...both].sort()).toEqual([...held, ...confirmed].sort());
		// A repeat of one value changes nothing.
		expect(await codes(['disputed', 'disputed'])).toEqual(await codes(['disputed']));
	});

	it('pages with a true count', async () => {
		const api = await signedIn();
		const all = await codes(['confirmed']);
		const first = await list(api, ['confirmed'], { limit: 3 });
		const second = await list(api, ['confirmed'], { limit: 3, offset: 3 });
		expect(first.data!.count).toBe(all.length);
		expect(second.data!.count).toBe(all.length);
		expect([...first.data!.items, ...second.data!.items].map((m) => m.code)).toEqual(
			all.slice(0, 6)
		);
	});

	it('is a 422 for an unknown value, without echoing it', async () => {
		const api = await signedIn();
		const sent = 'made-up-state-zq';
		const response = await api.open.GET('/api/v1/me/matches', {
			params: { query: { show: ['disputed', sent as MyMatchState] } }
		});
		expect(response.response.status).toBe(422);
		const text = JSON.stringify(response.error);
		expect(text).not.toContain(sent);
		expect(response.error!.errors.map((e) => e.field)).toEqual(['query.filters.show.1']);
	});

	it('is a 422 for an empty value', async () => {
		const api = await signedIn();
		const { response, error } = await list(api, ['' as MyMatchState]);
		expect(new URL(response.url).search).toBe('?show=');
		expect(response.status).toBe(422);
		expect(error!.errors.map((e) => e.field)).toEqual(['query.filters.show.0']);
		expect(error!.errors[0]).not.toHaveProperty('input');
	});

	it('lists only the matches of one format, before paging, and counts only those', async () => {
		const api = await signedIn();
		for (const format of ['doubles', 'singles'] as const) {
			const expected = mine().filter((m) => m.format === format);
			const { data, response } = await api.open.GET('/api/v1/me/matches', {
				params: { query: { format, limit: 100 } }
			});
			expect(response.status).toBe(200);
			expect(data!.count).toBe(expected.length);
			expect(data!.items.every((m) => m.format === format)).toBe(true);
			const paged = await api.open.GET('/api/v1/me/matches', {
				params: { query: { format, limit: 1, offset: 1 } }
			});
			expect(paged.data!.count).toBe(expected.length);
			expect(paged.data!.items).toHaveLength(Math.min(1, Math.max(0, expected.length - 1)));
		}
		expect(mine().some((m) => m.format === 'singles')).toBe(true);
		expect(mine().some((m) => m.format === 'doubles')).toBe(true);
	});

	it('combines format with show', async () => {
		const api = await signedIn();
		const { data } = await api.open.GET('/api/v1/me/matches', {
			params: { query: { show: ['confirmed'], format: 'doubles', limit: 100 } }
		});
		const both = await list(api, ['confirmed'], { limit: 100 });
		expect(data!.items.every((m) => m.format === 'doubles')).toBe(true);
		expect(data!.items.map((m) => m.code)).toEqual(
			both.data!.items.filter((m) => m.format === 'doubles').map((m) => m.code)
		);
	});

	it('is a 422 for an unknown or empty format, without echoing it', async () => {
		const api = await signedIn();
		const sent = 'made-up-format-zq';
		const unknown = await api.open.GET('/api/v1/me/matches', {
			params: { query: { format: sent as 'doubles' } }
		});
		expect(unknown.response.status).toBe(422);
		expect(JSON.stringify(unknown.error)).not.toContain(sent);
		expect(unknown.error!.errors.map((e) => e.field)).toEqual(['query.filters.format']);
		const empty = await api.open.GET('/api/v1/me/matches', {
			params: { query: { format: '' as 'doubles' } }
		});
		expect(empty.response.status).toBe(422);
	});

	it('gives an account with no player an empty page', async () => {
		const { data, response } = await list(await signedIn(ORGANIZER_EMAIL), ['confirmed']);
		expect(response.status).toBe(200);
		expect(data).toEqual({ items: [], count: 0 });
	});

	it('is a 401 when signed out', async () => {
		const { response } = await list(cookieJarApi());
		expect(response.status).toBe(401);
	});
});

describe('a report an organizer or an app confirmed (backend#647)', () => {
	const path = { params: { path: { code: WAITING_ON_ME } } };
	const stored = () => mockStore.state.matches.find((m) => m.code === WAITING_ON_ME)!;
	const read = async (api: Api) => (await api.open.GET('/api/v1/matches/{code}', path)).data!;
	const awaiting = async (api: Api) =>
		(
			await api.open.GET('/api/v1/me/matches/awaiting-confirmation', {
				params: { query: { limit: 100 } }
			})
		).data!.items.map((m) => m.code);

	it('is confirmed, tells its players, and still needs the team that has not confirmed', async () => {
		mockStore.confirmReport(WAITING_ON_ME);
		const told = mockStore.state.notifications!.filter(
			(n) => n.kind === 'match_recorded' && n.match === WAITING_ON_ME
		);
		expect(told.map((n) => n.email)).toContain(VERIFIED_EMAIL);

		const api = await signedIn();
		expect(await read(api)).toMatchObject({
			status: 'confirmed',
			viewer_state: 'needs-you',
			confirmed_by_team: { a: false, b: true }
		});
		expect(await awaiting(api)).toContain(WAITING_ON_ME);
		expect(await codes(['needs-you'])).toContain(WAITING_ON_ME);
		expect(await codes(['confirmed'])).not.toContain(WAITING_ON_ME);
	});

	it('is plain confirmed for the team that confirmed it', async () => {
		mockStore.confirmReport(WAITING_ON_ME);
		const api = await signedIn('bea@example.com');
		expect((await read(api)).viewer_state).toBe('confirmed');
		expect(await awaiting(api)).not.toContain(WAITING_ON_ME);
	});

	it('changes no rating until a player on each team confirmed it', async () => {
		stored().ratingDelta = 0.05;
		mockStore.confirmReport(WAITING_ON_ME);
		const api = await signedIn();
		expect((await read(api)).rating_change).toBeNull();

		const { data } = await api.open.POST('/api/v1/matches/{code}/confirm', path);
		expect(data).toMatchObject({
			status: 'confirmed',
			viewer_state: 'confirmed',
			confirmed_by_team: { a: true, b: true }
		});
		expect((await read(api)).rating_change).toMatchObject({ delta: 0.05 });
		expect(await awaiting(api)).not.toContain(WAITING_ON_ME);
		expect(await codes(['needs-you'])).not.toContain(WAITING_ON_ME);
	});

	it('stays needs-you after the confirm while it is held and the team has not vouched', async () => {
		stored().hold = { vouched: [], otherVouched: false };
		mockStore.confirmReport(WAITING_ON_ME);
		const api = await signedIn();
		const { data } = await api.open.POST('/api/v1/matches/{code}/confirm', path);
		expect(data).toMatchObject({ status: 'confirmed', viewer_state: 'needs-you' });
		expect(await awaiting(api)).not.toContain(WAITING_ON_ME);
	});

	it.each([
		['an Event', { event: { code: 'E-TEST-0001', name: 'Test League', organizer: 'G-TEST-0001' } }],
		['a Club', { club: { code: 'C-TEST-0001', name: 'Test Court Club' } }],
		['an app', { sentByApp: { name: 'Marigold Match Desk' } }]
	])('asks nothing on a confirmed match with %s, and rates it', async (_name, source) => {
		Object.assign(stored(), source, { ratingDelta: 0.05 });
		mockStore.confirmReport(WAITING_ON_ME);
		const api = await signedIn();
		expect(await read(api)).toMatchObject({
			viewer_state: 'confirmed',
			rating_change: { delta: 0.05 }
		});
		expect(await awaiting(api)).not.toContain(WAITING_ON_ME);
	});

	it('refuses a match that is not pending', () => {
		expect(() => mockStore.confirmReport(VOIDED)).toThrow(/pending/);
	});
});
