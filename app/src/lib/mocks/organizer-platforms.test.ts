/**
 * The mock of an organizer's partner applications and grants (frontend#519, backend ADR 0118),
 * through the real client: `list_organizer_partner_applications`, `grant_organizer_application` and
 * `remove_organizer_application_grant`. They follow the backend's order: the body's schema (422),
 * two-factor, a recent two-factor step, then who may act (404), then the application (422 or 409).
 * Made-up organizers and platforms only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLATFORM_IDS,
	THISTLE_BAY,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

const UNKNOWN = 'No partner application with this client ID can be granted.';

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

/** The admin of the verified organizer, with two-factor on. */
async function admin(): Promise<Api> {
	mockStore.turnOnTwoFactor(ORGANIZER_EMAIL);
	return signedIn(ORGANIZER_EMAIL);
}

const list = (api: Api, code: string = LARKSPUR) =>
	api.open.GET('/api/v1/organizer/organizers/{code}/partner-applications', {
		params: { path: { code } }
	});
const grant = (api: Api, application: string, code: string = LARKSPUR) =>
	api.open.POST('/api/v1/organizer/organizers/{code}/application-grants', {
		params: { path: { code } },
		body: { application }
	});
const remove = (api: Api, application: string, code: string = LARKSPUR) =>
	api.open.DELETE('/api/v1/organizer/organizers/{code}/application-grants/{application}', {
		params: { path: { code, application } }
	});
const shown = async (api: Api, code?: string) =>
	((await list(api, code)).data ?? []).map((row) => `${row.relation} ${row.application}`);

describe('the list', () => {
	it('has the owned applications, then the granted ones, each by client ID', async () => {
		const rows = (await list(await admin())).data ?? [];
		const owned = rows.filter((row) => row.relation === 'owner');
		const granted = rows.filter((row) => row.relation === 'grant');
		expect(rows).toEqual([...owned, ...granted]);
		for (const part of [owned, granted]) {
			const ids = part.map((row) => row.application);
			expect(ids.length).toBeGreaterThan(1);
			expect(ids).toEqual([...ids].sort());
		}
		expect(owned.every((row) => row.granted_at === null)).toBe(true);
		expect(granted.every((row) => row.granted_at !== null)).toBe(true);
	});

	it('covers every status, and one application that is both owned and granted', async () => {
		const rows = (await list(await admin())).data ?? [];
		expect(new Set(rows.map((row) => row.status))).toEqual(
			new Set(['active', 'pending', 'suspended', 'revoked'])
		);
		const both = rows.filter((row) => row.application === PLATFORM_IDS.signUps);
		expect(both.map((row) => row.relation)).toEqual(['owner', 'grant']);
	});

	it('is for a match manager, an unverified organizer, and a code typed loosely', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		expect((await list(api)).response.status).toBe(200);
		expect(await shown(api, THISTLE_BAY)).toEqual([
			`owner ${PLATFORM_IDS.longNames}`,
			`grant ${PLATFORM_IDS.planner}`
		]);
		const loose = THISTLE_BAY.toLowerCase().replaceAll('-', '');
		expect(await shown(api, loose)).toHaveLength(2);
	});

	it('is empty for a new organizer', async () => {
		const api = await signedIn(TWO_FACTOR_EMAIL);
		const made = await api.open.POST('/api/v1/organizer/organizers', {
			body: { name: 'Saltmarsh Open Play' }
		});
		expect((await list(api, made.data?.organizer)).data).toEqual([]);
	});

	it('is a 403 mfa_required without two-factor, before the organizer is looked up', async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		for (const code of [LARKSPUR, 'G-ZZZZ-0000']) {
			const result = await list(api, code);
			expect(result.response.status).toBe(403);
			expect(result.error).toMatchObject({ code: 'mfa_required' });
		}
	});

	it('is a 401 signed out, and a 404 for a stranger', async () => {
		expect((await list(cookieJarApi())).response.status).toBe(401);
		expect((await list(await signedIn(TWO_FACTOR_EMAIL))).response.status).toBe(404);
	});
});

describe('a grant', () => {
	it('is a 201 with the row, and the list has it', async () => {
		const api = await admin();
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') });
		mockStore.state.session!.mfaAt = Date.now() / 1000;
		const result = await grant(api, PLATFORM_IDS.planner);
		expect(result.response.status).toBe(201);
		expect(result.data).toEqual({
			application: PLATFORM_IDS.planner,
			name: 'Paddle Planner',
			relation: 'grant',
			status: 'active',
			granted_at: '2026-12-13T12:00:00.000Z'
		});
		expect((await list(api)).data).toContainEqual(result.data);
	});

	it('is a 409 already_granted for one that is owned or granted, suspended ones too', async () => {
		const api = await admin();
		for (const id of [PLATFORM_IDS.courtBoard, PLATFORM_IDS.bracketwren, PLATFORM_IDS.quillcourt]) {
			const result = await grant(api, id);
			expect(result.response.status).toBe(409);
			expect(result.error).toMatchObject({
				code: 'already_granted',
				message: 'This organizer already owns or granted this partner application.'
			});
		}
	});

	it('is the same 422 for every client ID that cannot be granted', async () => {
		const api = await admin();
		const before = await shown(api);
		const bodies = [];
		for (const id of [PLATFORM_IDS.dovetail, 'unknown', '', 'x'.repeat(256), 'a\u0000b']) {
			const result = await grant(api, id);
			expect(result.response.status).toBe(422);
			bodies.push(result.error?.errors);
		}
		for (const errors of bodies) {
			expect(errors).toEqual([{ field: 'body.application', code: 'invalid', message: UNKNOWN }]);
		}
		expect(await shown(api)).toEqual(before);
	});

	it('checks the body first, then two-factor, then a recent step, then who may', async () => {
		const noTwoFactor = await signedIn(ORGANIZER_EMAIL);
		expect((await grant(noTwoFactor, '')).response.status).toBe(422);
		const refused = await grant(noTwoFactor, PLATFORM_IDS.planner, 'G-ZZZZ-0000');
		expect(refused.error).toMatchObject({ code: 'mfa_required' });

		const manager = await signedIn(MANAGER_EMAIL);
		mockStore.ageSteps();
		const old = await grant(manager, PLATFORM_IDS.planner);
		expect(old.response.status).toBe(403);
		expect(old.error).toMatchObject({ code: 'reauthentication_required' });
	});

	it('is a 404 for a match manager, an unverified organizer and a stranger', async () => {
		const manager = await signedIn(MANAGER_EMAIL);
		expect((await grant(manager, PLATFORM_IDS.planner)).response.status).toBe(404);
		expect((await grant(manager, 'unknown', THISTLE_BAY)).response.status).toBe(404);
		const stranger = await signedIn(TWO_FACTOR_EMAIL);
		expect((await grant(stranger, PLATFORM_IDS.planner)).response.status).toBe(404);
	});

	it('is a 403 without the CSRF token', async () => {
		await admin();
		const result = await fetch(
			`http://localhost/api/v1/organizer/organizers/${LARKSPUR}/application-grants`,
			{ method: 'POST', body: JSON.stringify({ application: PLATFORM_IDS.planner }) }
		);
		expect(result.status).toBe(403);
	});
});

describe('a removal', () => {
	it('is a 204, takes that grant alone, and is a 404 the second time', async () => {
		const api = await admin();
		const before = await shown(api);
		expect((await remove(api, PLATFORM_IDS.signUps)).response.status).toBe(204);
		// The organizer still owns it, so that row stays.
		expect(await shown(api)).toEqual(
			before.filter((row) => row !== `grant ${PLATFORM_IDS.signUps}`)
		);
		expect((await remove(api, PLATFORM_IDS.signUps)).response.status).toBe(404);
		// The other organizer's grants are its own.
		expect(await shown(await signedIn(MANAGER_EMAIL), THISTLE_BAY)).toHaveLength(2);
	});

	it('works for the admin of an unverified organizer', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		expect((await remove(api, PLATFORM_IDS.planner, THISTLE_BAY)).response.status).toBe(204);
	});

	it('is a 404 for an owned application, a match manager and a stranger', async () => {
		expect((await remove(await admin(), PLATFORM_IDS.courtBoard)).response.status).toBe(404);
		const manager = await signedIn(MANAGER_EMAIL);
		expect((await remove(manager, PLATFORM_IDS.bracketwren)).response.status).toBe(404);
		const stranger = await signedIn(TWO_FACTOR_EMAIL);
		expect((await remove(stranger, PLATFORM_IDS.bracketwren)).response.status).toBe(404);
	});

	it('wants two-factor, then a recent step, before the grant is looked up', async () => {
		const noTwoFactor = await signedIn(VERIFIED_EMAIL);
		expect((await remove(noTwoFactor, 'unknown')).error).toMatchObject({ code: 'mfa_required' });
		const api = await admin();
		mockStore.ageSteps();
		const old = await remove(api, 'unknown');
		expect(old.error).toMatchObject({ code: 'reauthentication_required' });
	});
});

describe('a reload', () => {
	it('keeps a grant and a removal, and an older snapshot starts from the fixtures', async () => {
		const api = await admin();
		const seeded = await shown(api);
		await grant(api, PLATFORM_IDS.planner);
		await remove(api, PLATFORM_IDS.bracketwren);
		const after = await shown(api);
		expect(after).toContain(`grant ${PLATFORM_IDS.planner}`);
		expect(after).not.toContain(`grant ${PLATFORM_IDS.bracketwren}`);
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
		expect(await shown(api)).toEqual(after);

		const older = JSON.parse(mockStore.snapshot()) as Record<string, unknown>;
		delete older.applicationGrants;
		expect(mockStore.restore(JSON.stringify(older))).toBe(true);
		expect(await shown(api)).toEqual(seeded);
	});
});
