/**
 * Defect (frontend#993): the admin page reads `session.clubs`, which could still say that a club is up
 * after its own page had read that OPEN took it down, or the reverse. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { loadClubs, session } from '#lib/features/auth/index.js';
import { ClubView } from './club-view.svelte.js';
import { OSIER, TARNWICK, deferred } from './components/clubs-testing.js';
import type { ClubPageData, ClubProfile } from './services.js';

const UP: ClubProfile = { ...OSIER, picture: null, taken_down: false };
const DOWN: ClubProfile = { ...UP, taken_down: true };
const read = (club: ClubProfile): ClubPageData => ({
	...club,
	picture: null,
	taken_down: club.taken_down ?? false,
	member_count: 12,
	is_member: true
});

/** The page of `club` loads, with the clubs as the test left them. */
async function open(club: ClubProfile, settledClubs = async () => {}) {
	const view = new ClubView({
		fetchClub: async () => read(club),
		settledClubs,
		ownCode: async () => 'P-MADE-UP'
	});
	return view.load(club.club);
}

beforeEach(() => session.apply({ status: 'signed_in', email: 'quill@example.com' }));
afterEach(() => session.reset());

it.each([
	['taken down', UP, DOWN],
	['put back', DOWN, UP]
])('the clubs of the app follow a club that was %s', async (_, before, now) => {
	session.clubs = [before, TARNWICK];
	expect(await open(now)).toBe(true);
	// In its place, and with nothing that only the club's page has.
	expect(session.clubs).toEqual([now, TARNWICK]);
});

it.each([
	['clubs without it', [TARNWICK]],
	['no clubs', []],
	['unknown clubs', null]
])('it is never added to %s', async (_, clubs) => {
	session.clubs = clubs;
	await open(DOWN);
	expect(session.clubs).toEqual(clubs);
});

it('a failed read of the clubs stays failed', async () => {
	[session.clubs, session.clubsFailed] = [[UP], true];
	await open(DOWN);
	expect([session.clubs, session.clubsFailed]).toEqual([[DOWN], true]);
});

it('a read of the clubs that is out still counts', async () => {
	session.clubs = [UP];
	const answer = deferred<{ data: ClubProfile[]; response: Response }>();
	const api = { open: { GET: () => answer.promise } } as unknown as Api;
	const loading = loadClubs({ api });
	await open(DOWN);
	expect(session.clubs).toEqual([DOWN]);
	answer.resolve({ data: [DOWN, TARNWICK], response: new Response(null, { status: 200 }) });
	await loading;
	expect(session.clubs).toEqual([DOWN, TARNWICK]);
});

it('an answer for another account changes nothing', async () => {
	session.clubs = [UP];
	const loaded = open(DOWN, async () => {
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		session.clubs = [UP];
	});
	expect(await loaded).toBe(false);
	expect(session.clubs).toEqual([UP]);
});
