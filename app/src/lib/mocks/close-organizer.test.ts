/**
 * The mock of `close_organizer` (frontend#994, backend ADR 0054 as amended), through the real client.
 * It follows the backend's order: two-factor, a recent step, who may act (404), then the four 409s.
 * A close takes everything that names the organizer. Made-up organizers and players only.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	BOTH_ROLES_EMAIL,
	CAPTAIN_EMAIL,
	GRANTED_CLUB,
	KEEPER_EMAIL,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLATFORMS,
	SCORER_EMAIL,
	THISTLE_BAY
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { clubGrantsOf } from './clubs';
import { applicationGrants, membershipOf } from './organizers';
import { mockStore } from './store';

useMockApi();

const UNKNOWN = 'G-ZZZZ-0000';

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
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
	return api;
}
const close = (api: Api, code: string = MALLOWFEN) =>
	api.open.POST('/api/v1/organizer/organizers/{code}/close', { params: { path: { code } } });

async function refusal(api: Api, code?: string) {
	const { response, error } = await close(api, code);
	return [response.status, (error as { code?: string } | undefined)?.code];
}

const membership = (email: string, code: string = MALLOWFEN) =>
	membershipOf(mockStore.accountByEmail(email), code);

/** Gives the organizer an Event, as a verified one that was unverified again can have. */
function addEvent(organizer: string) {
	const [first] = mockStore.state.events;
	mockStore.state.events.push({ ...first, code: 'E-TEST-0009', organizer });
}

describe('POST /api/v1/organizer/organizers/{code}/close', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await close(cookieJarApi())).response.status).toBe(401);
	});

	it('refuses an account with no two-factor before anything else', async () => {
		expect(await refusal(await signedIn(ORGANIZER_EMAIL), UNKNOWN)).toEqual([403, 'mfa_required']);
	});

	it('refuses an old two-factor step before it looks the organizer up', async () => {
		const api = await signedIn(CAPTAIN_EMAIL);
		mockStore.ageSteps();
		expect(await refusal(api, UNKNOWN)).toEqual([403, 'reauthentication_required']);
	});

	it('is one 404 for an unknown code, a stranger and a match manager', async () => {
		expect(await refusal(await signedIn(CAPTAIN_EMAIL), UNKNOWN)).toEqual([404, 'not_found']);
		expect(await refusal(await signedIn(BOTH_ROLES_EMAIL))).toEqual([404, 'not_found']);
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		expect(await refusal(await signedIn(SCORER_EMAIL))).toEqual([404, 'not_found']);
	});

	it('refuses in the order of the backend: verified, a request, an Event, a platform', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const own = membership(MANAGER_EMAIL, THISTLE_BAY)!;
		addEvent(THISTLE_BAY);
		own.verified = true;
		expect(await refusal(api, THISTLE_BAY)).toEqual([409, 'already_verified']);
		own.verified = false;
		expect(await refusal(api, THISTLE_BAY)).toEqual([409, 'request_open']);
		await api.open.DELETE('/api/v1/organizer/organizers/{code}/verification-request', {
			params: { path: { code: THISTLE_BAY } }
		});
		expect(await refusal(api, THISTLE_BAY)).toEqual([409, 'organizer_has_events']);
		mockStore.state.events = mockStore.state.events.filter((e) => e.organizer !== THISTLE_BAY);
		// It owns a platform in the fixtures.
		expect(await refusal(api, THISTLE_BAY)).toEqual([409, 'organizer_owns_application']);
		expect(membership(MANAGER_EMAIL, THISTLE_BAY)).toBeDefined();
	});
});

describe('a close', () => {
	let api: Api;
	beforeEach(async () => {
		api = await signedIn(CAPTAIN_EMAIL);
		await api.open.POST('/api/v1/organizer/organizers/{code}/invites', {
			params: { path: { code: MALLOWFEN } },
			body: { email: 'invited@example.com', role: 'match_manager' }
		});
		clubGrantsOf(mockStore).push({
			club: GRANTED_CLUB,
			organizer: MALLOWFEN,
			createdAt: '2026-12-01T12:00:00Z'
		});
		applicationGrants(mockStore).push({
			organizer: MALLOWFEN,
			clientId: PLATFORMS[0].clientId,
			grantedAt: '2026-12-01T12:00:00Z'
		});
		(mockStore.accountByEmail(KEEPER_EMAIL)!.organizerHolds ??= {})[MALLOWFEN] =
			'2099-01-01T00:00:00Z';
	});

	const naming = (rows: readonly { organizer: string }[] | undefined) =>
		(rows ?? []).filter((row) => row.organizer === MALLOWFEN).length;

	it('takes the memberships, holds, invites and grants of that organizer, and no other', async () => {
		const others = {
			clubs: clubGrantsOf(mockStore).length - 1,
			platforms: applicationGrants(mockStore).length - 1
		};
		expect(naming(mockStore.state.organizerInvites)).toBeGreaterThan(0);
		const { response, data } = await close(api);
		expect(response.status).toBe(204);
		expect(data).toBeUndefined();
		for (const email of [CAPTAIN_EMAIL, SCORER_EMAIL, KEEPER_EMAIL]) {
			expect(membership(email)).toBeUndefined();
		}
		expect(mockStore.accountByEmail(KEEPER_EMAIL)!.organizerHolds).not.toHaveProperty(MALLOWFEN);
		expect(naming(mockStore.state.organizerInvites)).toBe(0);
		expect(naming(clubGrantsOf(mockStore))).toBe(0);
		expect(naming(applicationGrants(mockStore))).toBe(0);
		expect(clubGrantsOf(mockStore)).toHaveLength(others.clubs);
		expect(applicationGrants(mockStore)).toHaveLength(others.platforms);
		const left = await api.open.GET('/api/v1/organizer/organizers');
		expect(left.data?.map((m) => m.name)).toEqual(['Brackenmoor Ladder']);
	});

	it('takes a code in any case, and a second close is a 404', async () => {
		expect((await close(api, MALLOWFEN.toLowerCase())).response.status).toBe(204);
		expect(await refusal(api)).toEqual([404, 'not_found']);
	});
});
