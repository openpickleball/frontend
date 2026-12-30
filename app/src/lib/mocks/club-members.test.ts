/**
 * The mock of club memberships (frontend#993, backend `apps/players/club_api.py` and
 * `memberships.py`, its ADR 0173), through the real client: join, leave, the home club, your own
 * clubs, and a club's list of members. The order of the refusals is the backend's. Made-up clubs and
 * players only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, unwrap, type Api } from '../api';
import { buildCode } from '../domain/codes';
import { CLUBS_PER_PLAYER, clubsOf, clubMembersOf } from './clubs';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	MINOR_PLAYER,
	MOCK_PASSWORD,
	PLAYERS,
	SECOND_ADMIN_EMAIL,
	TARNWICK_CLUB,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from './fixtures';
import { MEMBERS_PER_DAY, MEMBERS_PER_MINUTE } from './handlers/club-members';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

const UNKNOWN = buildCode('club', 'N0NE000');
const FROM_18 = 'Your clubs can be shown to other players only from age 18.';
const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

const at = (code: string) => ({ params: { path: { code } } });
const join = (api: Api, code: string) => api.open.PUT('/api/v1/clubs/{code}/membership', at(code));
const leave = (api: Api, code: string) =>
	api.open.DELETE('/api/v1/clubs/{code}/membership', at(code));
const mine = (api: Api) => unwrap(api.open.GET('/api/v1/me/clubs'));
const read = (api: Api, code: string) => unwrap(api.open.GET('/api/v1/clubs/{code}', at(code)));
const me = (api: Api) => unwrap(api.open.GET('/api/v1/me/player'));
const patch = (
	api: Api,
	body: { home_club?: string | null; city?: string; privacy?: Record<string, unknown> }
) => api.open.PATCH('/api/v1/me/player', { body: body as never });
const members = (
	api: Api,
	code: string,
	query: { q?: string; offset?: number; limit?: number } = {}
) => api.open.GET('/api/v1/clubs/{code}/members', { params: { path: { code }, query } });
const names = async (api: Api, code: string, query = {}) =>
	(await members(api, code, query)).data?.items.map((m) => m.display_name);

const takeDown = (code: string) => {
	clubsOf(mockStore).find((club) => club.code === code)!.takenDown = true;
};
/** `count` more clubs, each with the player in it. */
function fill(player: string, count: number): string[] {
	return Array.from({ length: count }, (_, i) => {
		const code = buildCode('club', `FX${String(i).padStart(5, '0')}`);
		clubsOf(mockStore).push({ code, name: `Made-up Club ${i}`, city: '', region: '' });
		clubMembersOf(mockStore).push({ club: code, player });
		return code;
	});
}

describe('join and leave', () => {
	it('is a 401 when nobody is signed in', async () => {
		const api = cookieJarApi();
		for (const call of [join(api, TARNWICK_CLUB), leave(api, TARNWICK_CLUB)]) {
			expect((await call).response.status).toBe(401);
		}
		expect((await members(api, TARNWICK_CLUB)).response.status).toBe(401);
	});

	it('gives the club, and changes the count, the list and is_member together', async () => {
		const api = await signedIn();
		expect(await read(api, TARNWICK_CLUB)).toMatchObject({ member_count: 0, is_member: false });
		const joined = await join(api, TARNWICK_CLUB.toLowerCase().replaceAll('-', ''));
		expect(joined.response.status).toBe(200);
		expect(joined.data).toEqual({
			club: TARNWICK_CLUB,
			name: 'Tarnwick Paddle Club',
			city: 'Tarnwick',
			region: 'North Fen',
			picture: null,
			home_club: false
		});
		// A repeat changes nothing and gets the same answer.
		expect((await join(api, TARNWICK_CLUB)).data).toEqual(joined.data);
		expect(await read(api, TARNWICK_CLUB)).toMatchObject({ member_count: 1, is_member: true });
		expect((await members(api, TARNWICK_CLUB)).data).toEqual({
			items: [{ code: tamsin.code, display_name: tamsin.displayName }],
			count: 1
		});

		expect((await leave(api, TARNWICK_CLUB)).response.status).toBe(204);
		expect((await leave(api, TARNWICK_CLUB)).response.status).toBe(204);
		expect(await read(api, TARNWICK_CLUB)).toMatchObject({ member_count: 0, is_member: false });
	});

	it('refuses an unknown club, one taken down and an account with no player with the same 404', async () => {
		const api = await signedIn();
		expect((await join(api, UNKNOWN)).response.status).toBe(404);
		takeDown(TARNWICK_CLUB);
		expect((await join(api, TARNWICK_CLUB)).response.status).toBe(404);
		expect((await join(await signedIn(CARETAKER_EMAIL), GRANTED_CLUB)).response.status).toBe(404);
	});

	it('refuses an 11th club, after the 404, and never a club the player is in', async () => {
		const api = await signedIn();
		fill(tamsin.code, CLUBS_PER_PLAYER);
		const refused = await join(api, TARNWICK_CLUB);
		expect(refused.response.status).toBe(409);
		expect(refused.error).toMatchObject({
			code: 'club_limit',
			message: 'You can be in at most 10 clubs. Leave one first.'
		});
		expect((await join(api, UNKNOWN)).response.status).toBe(404);
		const [first] = await mine(api);
		expect((await join(api, first.club)).response.status).toBe(200);
		// A club that OPEN took down doesn't count.
		takeDown(first.club);
		expect((await join(api, TARNWICK_CLUB)).response.status).toBe(200);
	});

	it('leaves a club that OPEN took down, and any club for an account with no player', async () => {
		const api = await signedIn();
		await join(api, TARNWICK_CLUB);
		takeDown(TARNWICK_CLUB);
		expect((await leave(api, TARNWICK_CLUB)).response.status).toBe(204);
		expect(clubMembersOf(mockStore).filter((m) => m.player === tamsin.code)).toEqual([]);
		expect((await leave(api, UNKNOWN)).response.status).toBe(204);
		expect((await leave(api, 'C-ZZZZ-0000')).response.status).toBe(404);
		expect((await leave(await signedIn(CARETAKER_EMAIL), GRANTED_CLUB)).response.status).toBe(204);
	});
});

describe('the home club', () => {
	it('joins the club, comes first in your own clubs, and removing it keeps the membership', async () => {
		const api = await signedIn();
		await join(api, GRANTED_CLUB);
		const set = await patch(api, { home_club: TARNWICK_CLUB });
		expect(set.data?.home_club).toEqual({ code: TARNWICK_CLUB, name: 'Tarnwick Paddle Club' });
		expect((await mine(api)).map((c) => [c.club, c.home_club])).toEqual([
			[TARNWICK_CLUB, true],
			[GRANTED_CLUB, false]
		]);
		expect((await patch(api, { home_club: null })).data?.home_club).toBeNull();
		expect((await mine(api)).map((c) => c.club)).toEqual([GRANTED_CLUB, TARNWICK_CLUB]);
		// Left out, it stays as it is.
		await patch(api, { home_club: GRANTED_CLUB });
		await patch(api, { city: 'Brindlequay' });
		expect((await me(api)).home_club?.code).toBe(GRANTED_CLUB);
	});

	it('goes when the player leaves the club', async () => {
		const api = await signedIn();
		await patch(api, { home_club: TARNWICK_CLUB });
		await leave(api, TARNWICK_CLUB);
		expect((await me(api)).home_club).toBeNull();
		expect(await mine(api)).toEqual([]);
	});

	it.each([UNKNOWN, 'nonsense', TARNWICK_CLUB])(
		'refuses %s, unknown or taken down',
		async (code) => {
			const api = await signedIn();
			takeDown(TARNWICK_CLUB);
			const refused = await patch(api, { home_club: code, city: 'Brindlequay' });
			expect(refused.response.status).toBe(422);
			expect(refused.error?.errors).toEqual([
				{ field: 'body.home_club', code: 'invalid', message: 'Choose an existing club.' }
			]);
			expect((await me(api)).city).toBe(tamsin.city);
		}
	);

	it('refuses an 11th club, and changes nothing', async () => {
		const api = await signedIn();
		fill(tamsin.code, CLUBS_PER_PLAYER);
		const refused = await patch(api, { home_club: TARNWICK_CLUB });
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors).toEqual([
			{
				field: 'body.home_club',
				code: 'club_limit',
				message: 'You can be in at most 10 clubs. Leave one first.'
			}
		]);
		expect(await mine(api)).toHaveLength(CLUBS_PER_PLAYER);
	});

	it('is hidden while OPEN has the club down, and comes back with it', async () => {
		const api = await signedIn();
		await patch(api, { home_club: TARNWICK_CLUB });
		takeDown(TARNWICK_CLUB);
		expect((await me(api)).home_club).toBeNull();
		expect(await mine(api)).toEqual([]);
		clubsOf(mockStore).find((club) => club.code === TARNWICK_CLUB)!.takenDown = false;
		expect((await me(api)).home_club?.code).toBe(TARNWICK_CLUB);
	});

	it('is on the profile for other players only while the clubs are shown', async () => {
		const profile = (api: Api) =>
			unwrap(api.open.GET('/api/v1/players/{code}', at(tamsin.code))).then((p) => p.home_club);
		let api = await signedIn();
		await patch(api, { home_club: TARNWICK_CLUB });
		expect((await profile(await signedIn('oren@example.com')))?.code).toBe(TARNWICK_CLUB);
		api = await signedIn();
		await patch(api, { privacy: { club_visibility: 'private' } });
		expect((await profile(api))?.code).toBe(TARNWICK_CLUB);
		expect(await profile(await signedIn('oren@example.com'))).toBeNull();
	});
});

describe('the setting', () => {
	const both = async (api: Api) => {
		const { privacy } = await me(api);
		return [privacy.club_visibility, privacy.home_club_visibility];
	};

	it('has two names with the same value, and refuses two values before anything else', async () => {
		const api = await signedIn();
		await patch(api, { privacy: { club_visibility: 'private' } });
		expect(await both(api)).toEqual(['private', 'private']);
		await patch(api, { privacy: { home_club_visibility: 'signed_in' } });
		expect(await both(api)).toEqual(['signed_in', 'signed_in']);
		const refused = await patch(api, {
			home_club: UNKNOWN,
			privacy: { club_visibility: 'private', home_club_visibility: 'signed_in' }
		});
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors).toEqual([
			{
				field: 'body.privacy.home_club_visibility',
				code: 'invalid',
				message: 'Send club_visibility only, or the same value in both.'
			}
		]);
		expect(await both(api)).toEqual(['signed_in', 'signed_in']);
	});

	it.each(['club_visibility', 'home_club_visibility'])(
		'is locked for a player aged 13 to 17, by the name that was sent: %s',
		async (field) => {
			const api = await signedIn(MINOR_PLAYER.accountEmail);
			const refused = await patch(api, { privacy: { [field]: 'signed_in' } });
			expect(refused.response.status).toBe(422);
			expect(refused.error?.errors).toEqual([
				{ field: `body.privacy.${field}`, code: 'invalid', message: FROM_18 }
			]);
		}
	);
});

describe('the list of members', () => {
	it('has only active players who show their clubs and are in search, by name', async () => {
		const api = await signedIn();
		const listed = await members(api, GRANTED_CLUB);
		const shown = listed.data!.items.map((m) => m.display_name);
		expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
		// In the club from the start, and hidden: an inactive account and a player aged 13 to 17.
		const codes = clubMembersOf(mockStore).map((m) => m.player);
		for (const name of ['Saul Pemberly', MINOR_PLAYER.displayName]) {
			const player = mockStore.state.players.find((p) => p.displayName === name)!;
			expect(codes).toContain(player.code);
			expect(shown).not.toContain(name);
		}
		expect(listed.data!.count).toBe(shown.length);
		expect((await read(api, GRANTED_CLUB)).member_count).toBe(shown.length);

		for (const field of ['club_visibility', 'search_visibility'] as const) {
			await join(api, GRANTED_CLUB);
			expect(await names(api, GRANTED_CLUB)).toContain(tamsin.displayName);
			await patch(api, { privacy: { [field]: 'private' } });
			expect(await names(api, GRANTED_CLUB)).toEqual(shown);
			expect(await read(api, GRANTED_CLUB)).toMatchObject({
				member_count: shown.length,
				is_member: true
			});
			await patch(api, { privacy: { [field]: 'signed_in' } });
		}
	});

	it('finds the start of a word in the name, and pages with the count of all', async () => {
		const api = await signedIn();
		expect(await names(api, GRANTED_CLUB, { q: ' QUI ' })).toEqual(['Oren Quill']);
		expect(await names(api, GRANTED_CLUB, { q: 'uil' })).toEqual([]);
		const all = (await names(api, GRANTED_CLUB))!;
		const second = await members(api, GRANTED_CLUB, { offset: 2, limit: 2 });
		expect(second.data?.items.map((m) => m.display_name)).toEqual(all.slice(2, 4));
		expect(second.data?.count).toBe(all.length);
	});

	it('counts the characters of the search, not their UTF-16 units', async () => {
		const api = await signedIn();
		expect((await members(api, GRANTED_CLUB, { q: '🎾🎾' })).response.status).toBe(422);
		expect((await members(api, GRANTED_CLUB, { q: '🎾'.repeat(64) })).response.status).toBe(200);
		expect((await members(api, GRANTED_CLUB, { q: '🎾'.repeat(65) })).response.status).toBe(422);
	});

	it('refuses a short text before it looks for the club', async () => {
		const api = await signedIn();
		const refused = await members(api, UNKNOWN, { q: ' ab ' });
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors?.[0].field).toBe('query.q');
		expect((await members(api, UNKNOWN)).response.status).toBe(404);
		expect((await members(api, GRANTED_CLUB, { limit: 21 })).response.status).toBe(422);
	});

	it('is a 404 for a club that OPEN took down, except for its admins', async () => {
		takeDown(TARNWICK_CLUB);
		expect((await members(await signedIn(), TARNWICK_CLUB)).response.status).toBe(404);
		const admin = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await members(admin, TARNWICK_CLUB)).response.status).toBe(200);
	});

	it('takes 30 requests a minute and 300 a day, a refused one included', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T10:00:00Z') });
		const api = await signedIn();
		const ask = () => members(api, GRANTED_CLUB, { q: 'x' });
		for (let i = 0; i < MEMBERS_PER_MINUTE; i++) expect((await ask()).response.status).toBe(422);
		const late = await members(api, UNGRANTED_CLUB);
		expect(late.response.status).toBe(429);
		expect(Number(late.response.headers.get('Retry-After'))).toBeLessThanOrEqual(60);
		for (let used = MEMBERS_PER_MINUTE; used < MEMBERS_PER_DAY; used += MEMBERS_PER_MINUTE) {
			vi.setSystemTime(Date.now() + 60_000);
			for (let i = 0; i < MEMBERS_PER_MINUTE; i++) await ask();
		}
		vi.setSystemTime(Date.now() + 60_000);
		const day = await members(api, GRANTED_CLUB);
		expect(day.response.status).toBe(429);
		expect(Number(day.response.headers.get('Retry-After'))).toBeGreaterThan(3600);
	});
});

/** `GET clubs/{code}/rankings` (backend `apps/ratings/club_api.py`, its ADR 0175). */
describe("a club's rankings", () => {
	type Query = { rating_format: 'singles' | 'doubles'; limit?: number; offset?: number };
	const rankings = (api: Api, code: string, query: Query = { rating_format: 'doubles' }) =>
		api.open.GET('/api/v1/clubs/{code}/rankings', { params: { path: { code }, query } });
	const ranked = async (api: Api, format: Query['rating_format'] = 'doubles') =>
		(await rankings(api, GRANTED_CLUB, { rating_format: format })).data!.entries.map(
			(entry) => entry.display_name
		);

	it('is a 401 when nobody is signed in', async () => {
		expect((await rankings(cookieJarApi(), GRANTED_CLUB)).response.status).toBe(401);
	});

	it('has members with a settled rating, best first, and nothing about an area', async () => {
		const api = await signedIn();
		await join(api, GRANTED_CLUB);
		const { data } = await rankings(api, GRANTED_CLUB);
		expect(Object.keys(data!).sort()).toEqual([
			'as_of',
			'demonstration',
			'entries',
			'has_more',
			'rating_format'
		]);
		expect(data).toMatchObject({ rating_format: 'doubles', demonstration: true, has_more: false });
		const ratings = data!.entries.map((entry) => entry.rating);
		expect(ratings.length).toBeGreaterThan(0);
		expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
		expect(data!.entries[0].rank).toBe(1);
		expect(data!.entries.every((entry) => entry.established)).toBe(true);
		const listed = (await names(api, GRANTED_CLUB))!;
		for (const entry of data!.entries) expect(listed).toContain(entry.display_name);
		expect(await ranked(api)).toContain(tamsin.displayName);
	});

	it('leaves out a member who hides, by any of the three settings, and not by the area one', async () => {
		const api = await signedIn();
		await join(api, GRANTED_CLUB);
		const all = await ranked(api);
		for (const field of ['club_visibility', 'search_visibility', 'ranking_visibility'] as const) {
			await patch(api, { privacy: { [field]: 'private' } });
			expect(await ranked(api)).toEqual(all.filter((name) => name !== tamsin.displayName));
			await patch(api, { privacy: { [field]: 'signed_in' } });
		}
		await patch(api, { privacy: { area_ranking_visibility: 'private' } });
		expect(await ranked(api)).toEqual(all);
	});

	it('is empty for a club with nobody to list, with no smallest number', async () => {
		const api = await signedIn();
		expect((await rankings(api, TARNWICK_CLUB)).data?.entries).toEqual([]);
		await join(api, TARNWICK_CLUB);
		expect((await rankings(api, TARNWICK_CLUB)).data?.entries.map((e) => [e.rank, e.code])).toEqual(
			[[1, tamsin.code]]
		);
	});

	it('pages, with the ranks counted over the whole club', async () => {
		const api = await signedIn();
		await join(api, GRANTED_CLUB);
		const all = (await rankings(api, GRANTED_CLUB)).data!.entries;
		expect(all.length).toBeGreaterThan(1);
		const one = await rankings(api, GRANTED_CLUB, {
			rating_format: 'doubles',
			limit: 1,
			offset: 1
		});
		expect(one.data?.entries).toEqual([all[1]]);
		expect(one.data?.has_more).toBe(all.length > 2);
	});

	it.each([
		[{ rating_format: 'mixed_doubles' }, 'query.rating_format'],
		[{ rating_format: 'doubles', limit: 26 }, 'query.limit'],
		[{ rating_format: 'doubles', offset: 76 }, 'query.offset']
	])('refuses %j before it looks for the club', async (query, field) => {
		const refused = await rankings(await signedIn(), UNKNOWN, query as Query);
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors?.map((issue) => issue.field)).toEqual([field]);
	});

	it('is a 404 for an unknown club and one that OPEN took down, except for its admins', async () => {
		takeDown(TARNWICK_CLUB);
		const api = await signedIn();
		expect((await rankings(api, UNKNOWN)).response.status).toBe(404);
		expect((await rankings(api, TARNWICK_CLUB)).response.status).toBe(404);
		const admin = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await rankings(admin, TARNWICK_CLUB)).response.status).toBe(200);
	});

	it('shares its limit with the list of members', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T10:00:00Z') });
		const api = await signedIn();
		for (let i = 0; i < MEMBERS_PER_MINUTE; i++) {
			const ask = i % 2 ? members(api, GRANTED_CLUB) : rankings(api, GRANTED_CLUB);
			expect((await ask).response.status).toBe(200);
		}
		for (const late of [await members(api, GRANTED_CLUB), await rankings(api, GRANTED_CLUB)]) {
			expect(late.response.status).toBe(429);
			expect(Number(late.response.headers.get('Retry-After'))).toBeGreaterThan(0);
		}
	});
});

it('loads a saved state from before memberships, and deletes them with the account', async () => {
	const saved = JSON.parse(mockStore.snapshot());
	delete saved.clubMembers;
	for (const player of saved.players) delete player.privacy.club_visibility;
	expect(mockStore.restore(JSON.stringify(saved))).toBe(true);
	const api = await signedIn();
	expect((await members(api, GRANTED_CLUB)).data!.count).toBeGreaterThan(0);
	await join(api, TARNWICK_CLUB);
	expect((await read(api, TARNWICK_CLUB)).member_count).toBe(1);
	mockStore.deleteAccount(VERIFIED_EMAIL);
	expect(clubMembersOf(mockStore).some((m) => m.player === tamsin.code)).toBe(false);
});
