/**
 * The clubs the signed-in account is an admin of (frontend#518), beside its organizer memberships.
 * Each list has its own read, wait, failure and hold, and a change of one never drops a read of the
 * other. Made-up clubs, organizers and addresses only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { noClub } from './index';
import { loadAccountState, loadClubs, resetBootstrap, settledClubs } from './services';
import { dropClubsRead, dropMembershipsRead, takeClub, takeMembership } from './services';
import { session, type ClubProfile, type OrganizerMembership } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const EMAIL = 'warden@example.com';
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-AAAA-0001',
	name: 'Mallowfen Paddle Crew',
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const club = (code: string, name: string): ClubProfile => ({
	club: code,
	name,
	city: '',
	region: ''
});
const OSIER = club('C-AAAA-0001', 'Osier Lane Club');
const TARN = club('C-CCCC-0003', 'Tarnwick Paddle Club');
const HELD = { code: 'agreements_required', message: 'x', errors: [] };

/** Answers for the two lists. A function can change its mind, or answer late. */
type Answer = () => Response | Promise<Response>;
const json = (body: unknown, status = 200) => HttpResponse.json(body as object, { status });
let reads: Record<'organizers' | 'clubs', number>;
function answer(lists: { organizers?: Answer; clubs?: Answer }) {
	server.use(
		http.get(`${BASE}/api/v1/organizer/organizers`, () => {
			reads.organizers++;
			return lists.organizers?.() ?? json([]);
		}),
		http.get(`${BASE}/api/v1/clubs`, () => {
			reads.clubs++;
			return lists.clubs?.() ?? json([]);
		}),
		http.get(`${BASE}/_allauth/browser/v1/account/authenticators`, () =>
			json({ status: 200, data: [{ type: 'totp' }] })
		)
	);
}
const api = createApi({ baseUrl: BASE });
/** Reads both lists, and waits for both. */
const load = async () => {
	await loadAccountState({ api });
	await settledClubs({ api });
};

beforeEach(() => {
	reads = { organizers: 0, clubs: 0 };
	resetBootstrap();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => session.reset());

describe('the clubs of the session', () => {
	it('say who is a club admin, and of which club', async () => {
		answer({ clubs: () => json([OSIER]) });
		expect([session.clubs, session.isClubAdmin, session.canOrganize]).toEqual([null, false, false]);
		await load();
		expect(session.clubs).toEqual([OSIER]);
		expect([session.isClubAdmin, session.isOrganizer, session.canOrganize]).toEqual([
			true,
			false,
			true
		]);
		expect(session.isAdminOfClub('caaaa0001')).toBe(true);
		expect(session.isAdminOfClub(TARN.club)).toBe(false);
	});

	it('are not needed for an organizer member to have Organize', async () => {
		answer({ organizers: () => json([MEMBERSHIP]) });
		await load();
		expect([session.clubs, session.isClubAdmin, session.canOrganize]).toEqual([[], false, true]);
	});

	it('go with the account', async () => {
		answer({ clubs: () => HttpResponse.error() });
		await load();
		expect(session.clubsFailed).toBe(true);
		session.clubs = [OSIER];
		session.clubsHeld = true;
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		expect([session.clubs, session.clubsFailed, session.clubsHeld]).toEqual([null, false, false]);
	});
});

describe('one list that fails', () => {
	it('changes neither the other nor the two-factor state', async () => {
		answer({ organizers: () => json([MEMBERSHIP]), clubs: () => HttpResponse.error() });
		await load();
		expect(session.organizers).toEqual([MEMBERSHIP]);
		expect([session.organizersFailed, session.clubsFailed]).toEqual([false, true]);
		expect([session.clubs, session.mfaEnrolled]).toEqual([null, true]);

		answer({ organizers: () => json({}, 500), clubs: () => json([OSIER]) });
		await load();
		expect([session.organizersFailed, session.clubsFailed]).toEqual([true, false]);
		expect([session.organizers, session.clubs]).toEqual([[], [OSIER]]);
	});

	it('is read again on the next visit, and not after that', async () => {
		let fail = true;
		answer({ clubs: () => (fail ? HttpResponse.error() : json([OSIER])) });
		await loadClubs({ api });
		expect([session.clubs, session.clubsFailed]).toEqual([null, true]);
		fail = false;
		await settledClubs({ api });
		await settledClubs({ api });
		expect([session.clubs, session.clubsFailed]).toEqual([[OSIER], false]);
		expect(reads).toEqual({ organizers: 0, clubs: 2 });
	});

	it('is read once by a visit that waited for it', async () => {
		answer({ clubs: () => json({}, 500) });
		void loadClubs({ api });
		await settledClubs({ api });
		expect(session.clubsFailed).toBe(true);
		expect(reads.clubs).toBe(1);
	});
});

describe('a change of one list', () => {
	it('puts a club in its place by OPEN Code', () => {
		session.clubs = [OSIER, TARN];
		takeClub({ ...TARN, city: 'Tarnwick' });
		takeClub(club('C-BBBB-0002', 'Fenwater Club'));
		expect(session.clubs.map((c) => `${c.club} ${c.city}`)).toEqual([
			'C-AAAA-0001 ',
			'C-BBBB-0002 ',
			'C-CCCC-0003 Tarnwick'
		]);
	});

	const late =
		(body: unknown): Answer =>
		async () => {
			await delay(30);
			return json(body);
		};

	it('is not overwritten by a read that is out, and drops only its own', async () => {
		answer({ organizers: late([MEMBERSHIP]), clubs: late([]) });
		const loading = load();
		takeClub(OSIER);
		await loading;
		expect(session.clubs).toEqual([OSIER]);
		expect(session.organizers).toEqual([MEMBERSHIP]);

		answer({ organizers: late([]), clubs: late([TARN]) });
		const again = load();
		takeMembership(MEMBERSHIP);
		await again;
		expect(session.organizers).toEqual([MEMBERSHIP]);
		expect(session.clubs).toEqual([TARN]);
	});

	it('can drop a read without a new value, for one list only', async () => {
		session.clubs = [OSIER];
		session.organizers = [];
		answer({ organizers: late([MEMBERSHIP]), clubs: late([]) });
		const loading = load();
		dropClubsRead();
		await loading;
		expect([session.clubs, session.organizers]).toEqual([[OSIER], [MEMBERSHIP]]);

		answer({ organizers: late([]), clubs: late([TARN]) });
		const again = load();
		dropMembershipsRead();
		await again;
		expect([session.clubs, session.organizers]).toEqual([[TARN], [MEMBERSHIP]]);
	});

	it('for another account is dropped', async () => {
		answer({ clubs: late([OSIER]) });
		const loading = loadClubs({ api });
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		await loading;
		expect(session.clubs).toBeNull();
		expect(session.clubsFailed).toBe(false);
	});
});

describe('the agreements hold', () => {
	it('keeps the clubs the app had', async () => {
		session.clubs = [OSIER];
		answer({ organizers: () => json(HELD, 403), clubs: () => json(HELD, 403) });
		await load();
		expect([session.clubs, session.clubsHeld, session.clubsFailed]).toEqual([[OSIER], true, false]);
	});
});

describe('a page for a club that is not among the clubs', () => {
	const refusal = () => {
		try {
			noClub();
		} catch (thrown) {
			return isHttpError(thrown) ? thrown.status : null;
		}
	};

	it('is not found only when the last read of the clubs worked', async () => {
		answer({ clubs: () => json(HELD, 403) });
		await load();
		expect([session.clubs, refusal()]).toEqual([null, 403]);
		answer({ clubs: () => json({}, 500) });
		await load();
		expect([session.clubs, refusal()]).toEqual([null, 503]);
		answer({ clubs: () => json([OSIER]) });
		await load();
		expect(refusal()).toBe(404);
	});
});
