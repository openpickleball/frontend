/**
 * Defect: the clubs (frontend#518) were read and settled with the memberships. A clubs read that
 * never answered kept sign-in and every organizer page waiting, one that failed made the next page
 * read the memberships again, and it was stored as an empty list, as if there were no clubs.
 * Made-up clubs, organizers and addresses only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { organizerMemberships } from './index';
import { loadAccountState, resetBootstrap } from './services';
import { session, type ClubProfile, type OrganizerMembership } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const EMAIL = 'warden@example.com';
const PAGE = { pathname: '/organizer/new', search: '' };
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-AAAA-0001',
	name: 'Mallowfen Paddle Crew',
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const OSIER: ClubProfile = { club: 'C-AAAA-0001', name: 'Osier Lane Club', city: '', region: '' };

type Answer = () => Response | Promise<Response>;
const json = (body: object, status = 200) => HttpResponse.json(body, { status });
const never: Answer = async () => {
	await delay('infinite');
	return json([]);
};
let organizerReads = 0;
let organizers: Answer;
let clubs: Answer;

const api = createApi({ baseUrl: BASE });
/** What `work` gives, or `waiting` when it has not answered by then. */
const soon = <T>(work: Promise<T>) =>
	Promise.race([
		work,
		new Promise<'waiting'>((resolve) => setTimeout(() => resolve('waiting'), 500))
	]);

beforeEach(() => {
	organizerReads = 0;
	organizers = () => json([MEMBERSHIP]);
	clubs = () => json([OSIER]);
	server.use(
		http.get(`${BASE}/api/v1/organizer/organizers`, () => {
			organizerReads++;
			return organizers();
		}),
		http.get(`${BASE}/api/v1/clubs`, () => clubs()),
		http.get(`${BASE}/_allauth/browser/v1/account/authenticators`, () =>
			json({ status: 200, data: [{ type: 'totp' }] })
		),
		http.get(`${BASE}/_allauth/browser/v1/auth/session`, () =>
			json({ status: 200, data: { user: { email: EMAIL } }, meta: { is_authenticated: true } })
		)
	);
	resetBootstrap();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => session.reset());

describe('a clubs read that never answers', () => {
	beforeEach(() => {
		clubs = never;
	});

	it('does not keep the memberships and two-factor waiting', async () => {
		expect(await soon(loadAccountState({ api }))).toBeUndefined();
		expect([session.organizers, session.mfaEnrolled]).toEqual([[MEMBERSHIP], true]);
	});

	it('does not keep the load of an organizer page waiting', async () => {
		expect(await soon(organizerMemberships(PAGE, { api }))).toEqual([MEMBERSHIP]);
	});
});

describe('a clubs read that failed', () => {
	beforeEach(() => {
		clubs = () => HttpResponse.error();
	});

	it('does not make an organizer page read good memberships again', async () => {
		await loadAccountState({ api });
		await expect.poll(() => session.clubsFailed).toBe(true);
		const before = organizerReads;
		organizers = () => json({}, 500);
		expect(await organizerMemberships(PAGE, { api })).toEqual([MEMBERSHIP]);
		expect(organizerReads).toBe(before);
	});

	it('leaves the clubs unknown when they never were known', async () => {
		await loadAccountState({ api });
		await expect.poll(() => session.clubsFailed).toBe(true);
		expect(session.clubs).toBeNull();
	});

	it('keeps the clubs the app had', async () => {
		session.clubs = [OSIER];
		await loadAccountState({ api });
		await expect.poll(() => session.clubsFailed).toBe(true);
		expect(session.clubs).toEqual([OSIER]);
	});
});
