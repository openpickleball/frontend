/**
 * The clubs the signed-in account is an admin of (frontend#518), beside its organizer memberships.
 * Each list has its own read, failure and hold, and a change of one never drops a read of the
 * other. Made-up clubs, organizers and addresses only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { noMembership, organizerMemberships } from './index';
import { loadAccountState, resetBootstrap } from './services';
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
const load = () => loadAccountState({ api });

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
		expect([session.clubs, session.mfaEnrolled]).toEqual([[], true]);

		answer({ organizers: () => json({}, 500), clubs: () => json([OSIER]) });
		await load();
		expect([session.organizersFailed, session.clubsFailed]).toEqual([true, false]);
		expect([session.organizers, session.clubs]).toEqual([[], [OSIER]]);
	});

	it('is read again on the next visit, and not after that', async () => {
		let fail = true;
		answer({
			organizers: () => json([MEMBERSHIP]),
			clubs: () => (fail ? HttpResponse.error() : json([OSIER]))
		});
		server.use(
			http.get(`${BASE}/_allauth/browser/v1/auth/session`, () =>
				json({ status: 200, data: { user: { email: EMAIL } }, meta: { is_authenticated: true } })
			)
		);
		await load();
		fail = false;
		const url = { pathname: '/organizer', search: '' };
		await organizerMemberships(url, { api });
		expect(session.clubs).toEqual([OSIER]);
		const before = reads.clubs;
		await organizerMemberships(url, { api });
		expect(reads.clubs).toBe(before);
	});

	it('does not keep the other waiting', async () => {
		answer({
			organizers: () => json([MEMBERSHIP]),
			clubs: async () => {
				await delay(200);
				return json([OSIER]);
			}
		});
		const loading = load();
		await expect.poll(() => session.organizers, { timeout: 150 }).toEqual([MEMBERSHIP]);
		expect(session.clubs).toBeNull();
		await loading;
		expect(session.clubs).toEqual([OSIER]);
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
		const loading = load();
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		await loading;
		expect(session.clubs).toBeNull();
	});
});

describe('the agreements hold', () => {
	const refusal = () => {
		try {
			noMembership();
		} catch (thrown) {
			return isHttpError(thrown) ? thrown.status : null;
		}
	};

	it('keeps the clubs the app had', async () => {
		session.clubs = [OSIER];
		answer({ organizers: () => json(HELD, 403), clubs: () => json(HELD, 403) });
		await load();
		expect([session.clubs, session.clubsHeld, session.clubsFailed]).toEqual([[OSIER], true, false]);
	});

	it('answers 403 while either list is unknown because of it, and 404 otherwise', async () => {
		answer({ clubs: () => json(HELD, 403) });
		await load();
		expect(session.clubs).toBeNull();
		expect(refusal()).toBe(403);
		answer({});
		await load();
		expect(refusal()).toBe(404);
		answer({ organizers: () => json(HELD, 403) });
		session.organizers = null;
		await load();
		expect(refusal()).toBe(403);
	});
});
