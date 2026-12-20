/**
 * Listing an organizer on openpb.org and taking it off (frontend#512), against the mocks through the
 * real client. An answer that lands after another account signed in is dropped. Made-up organizers
 * and players only.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { loadAccountState, reauthPrompt, session } from '#lib/features/auth/index.js';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL
} from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { AccountChanged, setOrganizerListing } from './services.js';

useMockApi();

const MEMBERSHIPS = 'GET /api/v1/organizer/organizers';
const SENT = `PUT /api/v1/organizer/organizers/${BRACKENMOOR}/listing`;
let api: Api;
let calls: string[];
/** Runs once the next answer is in, before the app reads it. */
let afterAnswer: (() => void) | null;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		calls.push(`${request.method} ${new URL(request.url).pathname}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		const run = afterAnswer;
		afterAnswer = null;
		run?.();
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

async function signIn(email: string) {
	mockStore.logout();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	session.apply({ status: 'signed_in', email });
	await loadAccountState({ api });
	calls.length = 0;
}

const own = (code: string) => session.organizers?.find((m) => m.organizer === code);

beforeEach(async () => {
	calls = [];
	afterAnswer = null;
	api = browserApi();
	session.reset();
	await signIn(CAPTAIN_EMAIL);
});
afterEach(() => session.reset());

describe('setOrganizerListing', () => {
	it('sends one PUT each way, and the memberships have the answer', async () => {
		await setOrganizerListing(BRACKENMOOR, true, { api });
		expect(calls).toEqual([SENT]);
		expect(own(BRACKENMOOR)?.listed).toBe(true);
		expect(own(MALLOWFEN)?.listed).toBe(false);
		await setOrganizerListing(BRACKENMOOR, false, { api });
		expect(calls).toEqual([SENT, SENT]);
		expect(own(BRACKENMOOR)?.listed).toBe(false);
	});

	it('asks for no code after an old two-factor step', async () => {
		mockStore.ageSteps();
		await setOrganizerListing(BRACKENMOOR, true, { api });
		expect(reauthPrompt.request).toBeNull();
	});

	it('reads the memberships again on a 409 listing_unverified', async () => {
		mockStore
			.accountByEmail(CAPTAIN_EMAIL)!
			.organizers!.find((m) => m.organizer === BRACKENMOOR)!.verified = false;
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			code: 'listing_unverified'
		});
		expect(calls).toContain(MEMBERSHIPS);
		expect(own(BRACKENMOOR)?.verified).toBe(false);
	});

	it('reads the memberships again on a 404', async () => {
		mockStore.removeMembership(CAPTAIN_EMAIL, BRACKENMOOR);
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			status: 404
		});
		expect(calls).toContain(MEMBERSHIPS);
		expect(own(BRACKENMOOR)).toBeUndefined();
	});

	it('only throws on a 409 listing_age, which says nothing about the membership', async () => {
		mockStore.playerOfAccount(CAPTAIN_EMAIL)!.birthYear = null;
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			code: 'listing_age'
		});
		expect(calls).toEqual([SENT]);
	});

	it('only throws on a 403 mfa_required', async () => {
		await signIn(ORGANIZER_EMAIL);
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			code: 'mfa_required'
		});
		expect(calls).toEqual([SENT]);
	});

	it.each([
		['an answer', BRACKENMOOR],
		['a refusal', MALLOWFEN]
	])('drops %s for an account that is gone, with no read', async (_, code) => {
		afterAnswer = () => session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		await expect(setOrganizerListing(code, true, { api })).rejects.toBeInstanceOf(AccountChanged);
		expect(calls).toHaveLength(1);
		expect(session.organizers).toBeNull();
	});
});
