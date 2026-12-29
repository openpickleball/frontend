/**
 * Defect (frontend#993): the club's page put the whole club it had read in the app's clubs, and so
 * undid an edit that landed while the page still loaded. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { session, takeClub } from '#lib/features/auth/index.js';
import { ClubView } from './club-view.svelte.js';
import { OSIER, TARNWICK, deferred } from './components/clubs-testing.js';
import type { ClubProfile } from './services.js';

const UP: ClubProfile = { ...OSIER, picture: null, taken_down: false };

beforeEach(() => session.apply({ status: 'signed_in', email: 'quill@example.com' }));
afterEach(() => session.reset());

it('keeps an edit that landed after the club was read, and takes only that it is down', async () => {
	session.clubs = [UP, TARNWICK];
	const own = deferred<string | null>();
	const read = deferred<void>();
	const view = new ClubView({
		fetchClub: async () => {
			read.resolve();
			return { ...UP, picture: null, taken_down: true, member_count: 0, is_member: false };
		},
		settledClubs: async () => {},
		ownCode: () => own.promise
	});
	const loaded = view.load(UP.club);
	await read.promise;
	const edited = { ...UP, name: 'Osier Lane Paddle Club', city: 'Saltmere', region: 'South Fen' };
	takeClub(edited);
	own.resolve('P-MADE-UP');
	expect(await loaded).toBe(true);
	expect(session.clubs).toEqual([{ ...edited, taken_down: true }, TARNWICK]);
});
