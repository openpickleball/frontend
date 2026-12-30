/**
 * The mock of a club's matches (frontend#993, `GET clubs/{code}/matches` in backend
 * `apps/matches/club_api.py`, its ADRs 0176 and 0177), through the real client. Made-up clubs, players
 * and matches only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { unwrap, type Api } from '../api';
import { buildCode } from '../domain/codes';
import { clubGrantsOf, clubsOf, dropMemberships } from './clubs';
import { codeOf, signedIn } from './event-matches-testing';
import {
	GRANTED_CLUB,
	LARKSPUR,
	MINOR_PLAYER,
	SECOND_ADMIN_EMAIL,
	TARNWICK_CLUB,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from './fixtures';
import { MEMBERS_PER_MINUTE } from './handlers/club-members';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

useMockApi();
// Without the club's match from the fixtures, so each test says what is there.
beforeEach(() => {
	const { state } = mockStore;
	state.matches = state.matches.filter((match) => match.club?.code !== GRANTED_CLUB);
});
afterEach(() => vi.useRealTimers());

const UNKNOWN = buildCode('club', 'N0NE000');
const AT_CLUB = { code: GRANTED_CLUB, name: 'Juniper Court Club' };
/** An Event of Larkspur, which this club allows to name it. */
const EVENT = { code: 'E-SEED-0001', name: 'Larkspur Winter League', organizer: LARKSPUR };

let made = 0;
/** One more confirmed match between Tamsin and Oren, at the club unless `change` says otherwise. */
function add(change: Partial<MockMatch> = {}): string {
	const like = mockStore.state.matches.find((m) => m.status === 'confirmed' && !m.hold)!;
	const code = buildCode('match', `CXBM${String(++made).padStart(7, '0')}`);
	mockStore.state.matches.push({
		...structuredClone(like),
		code,
		format: 'singles',
		playedOn: '2026-11-20',
		teamA: [codeOf('tamsin')],
		teamB: [codeOf('oren')],
		seq: 1000 + made,
		event: undefined,
		club: AT_CLUB,
		sentByApp: undefined,
		...change
	});
	return code;
}

const matches = (api: Api, code: string, query: { limit?: number; offset?: number } = {}) =>
	api.open.GET('/api/v1/clubs/{code}/matches', { params: { path: { code }, query } });
const codes = async (api: Api, club = GRANTED_CLUB) =>
	(await unwrap(matches(api, club))).items.map((match) => match.code);

describe("a club's matches", () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await matches(cookieJarApi(), GRANTED_CLUB)).response.status).toBe(401);
	});

	it('has one from the start', async () => {
		mockStore.reset();
		const page = await unwrap(matches(await signedIn(VERIFIED_EMAIL), GRANTED_CLUB));
		expect([page.count, page.items[0].event_name]).toEqual([1, 'Larkspur Winter League']);
	});

	it('sends a match with nothing about its status, its organizer or the viewer', async () => {
		const code = add({ event: EVENT });
		const page = await unwrap(matches(await signedIn(VERIFIED_EMAIL), GRANTED_CLUB));
		expect(page.count).toBe(1);
		expect(Object.keys(page.items[0]).sort()).toEqual([
			'best_of',
			'code',
			'event_name',
			'format',
			'game_target',
			'games',
			'played_on',
			'score_cap',
			'scoring_type',
			'team_a',
			'team_b',
			'win_by'
		]);
		expect(page.items[0]).toMatchObject({
			code,
			event_name: 'Larkspur Winter League',
			team_a: [{ code: codeOf('tamsin'), display_name: 'Tamsin Vale' }]
		});
	});

	it('lists confirmed matches that name the club, held ones left out', async () => {
		const listed = add();
		add({ status: 'pending' });
		add({ status: 'disputed' });
		add({ status: 'voided' });
		add({ hold: { vouched: [], otherVouched: false } });
		add({ club: { code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club' } });
		add({ club: undefined });
		const api = await signedIn(VERIFIED_EMAIL);
		expect(await codes(api)).toEqual([listed]);
		expect((await matches(api, TARNWICK_CLUB)).data).toEqual({ items: [], count: 0 });
	});

	it('lists a match that names no club by its Event, while the club allows the organizer', async () => {
		const byEvent = add({ club: undefined, event: EVENT });
		add({ club: { code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club' }, event: EVENT });
		const named = add({ event: EVENT });
		const api = await signedIn(VERIFIED_EMAIL);
		expect(await codes(api)).toEqual([named, byEvent]);
		clubGrantsOf(mockStore).length = 0;
		expect(await codes(api)).toEqual([named]);
	});

	it('takes a match out when one player hides their clubs, is under 18 or is not active', async () => {
		const shown = add();
		add({ teamB: [MINOR_PLAYER.code] });
		add({ teamB: [codeOf('saul')] });
		const minor = mockStore.state.players.find((p) => p.code === MINOR_PLAYER.code)!;
		Object.assign(minor.privacy, { club_visibility: 'signed_in' });
		const saul = mockStore.state.players.find((p) => p.code === codeOf('saul'))!;
		Object.assign(saul.privacy, { club_visibility: 'signed_in' });
		const api = await signedIn(VERIFIED_EMAIL);
		expect(await codes(api)).toEqual([shown]);
		const oren = mockStore.state.players.find((p) => p.code === codeOf('oren'))!;
		Object.assign(oren.privacy, { club_visibility: 'private' });
		expect(await codes(api)).toEqual([]);
	});

	it('needs nobody to be a member or in player search', async () => {
		const code = add();
		for (const key of ['tamsin', 'oren']) {
			const player = mockStore.state.players.find((p) => p.code === codeOf(key))!;
			dropMemberships(mockStore, player);
			Object.assign(player.privacy, { search_visibility: 'private' });
		}
		expect(await codes(await signedIn(VERIFIED_EMAIL))).toEqual([code]);
	});

	it('is newest first by the date, then by the time recorded, and pages by 5', async () => {
		const older = add({ playedOn: '2026-11-01', createdAt: '2026-11-25T10:00:00Z' });
		const late = add({ createdAt: '2026-11-21T12:00:00Z' });
		const early = add({ createdAt: '2026-11-21T10:00:00Z' });
		const rest = Array.from({ length: 4 }, (_, i) => add({ playedOn: `2026-10-0${4 - i}` }));
		const api = await signedIn(VERIFIED_EMAIL);
		const first = await unwrap(matches(api, GRANTED_CLUB));
		const all = [late, early, older, ...rest];
		expect(first.items.map((m) => m.code)).toEqual(all.slice(0, 5));
		expect(first.count).toBe(7);
		const next = await unwrap(matches(api, GRANTED_CLUB, { limit: 1, offset: 5 }));
		expect(next.items.map((m) => m.code)).toEqual([all[5]]);
	});

	it.each([
		[{ limit: 6 }, 'query.limit'],
		[{ limit: 0 }, 'query.limit'],
		[{ offset: -1 }, 'query.offset']
	])('refuses %j before it looks for the club', async (query, field) => {
		const refused = await matches(await signedIn(VERIFIED_EMAIL), UNKNOWN, query);
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors?.map((issue) => issue.field)).toEqual([field]);
	});

	it('is a 404 for an unknown club and one that OPEN took down, except for its admins', async () => {
		clubsOf(mockStore).find((club) => club.code === TARNWICK_CLUB)!.takenDown = true;
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await matches(api, UNKNOWN)).response.status).toBe(404);
		expect((await matches(api, TARNWICK_CLUB)).response.status).toBe(404);
		const admin = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await matches(admin, TARNWICK_CLUB)).response.status).toBe(200);
	});

	it('shares its limit with the members and the rankings', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T10:00:00Z') });
		const api = await signedIn(VERIFIED_EMAIL);
		const at = { params: { path: { code: GRANTED_CLUB } } };
		const members = () => api.open.GET('/api/v1/clubs/{code}/members', at);
		for (let i = 0; i < MEMBERS_PER_MINUTE; i++) {
			const ask = i % 2 ? members() : matches(api, GRANTED_CLUB);
			expect((await ask).response.status).toBe(200);
		}
		const late = await matches(api, GRANTED_CLUB);
		expect(late.response.status).toBe(429);
		expect(Number(late.response.headers.get('Retry-After'))).toBeGreaterThan(0);
		expect((await members()).response.status).toBe(429);
	});
});
