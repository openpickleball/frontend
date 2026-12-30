/**
 * The mock of `POST /api/v1/me/export` and `POST /api/v1/me/export/download` (plan
 * `data-export`, criterion 12): a request needs a recent reauthentication, the fixed mock key
 * downloads once for the account that asked, and every other key is the same 404.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	TARNWICK_CLUB,
	MFA_REQUIRED_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { clubsOf } from './clubs';
import { cookieJarApi, useMockApi } from './node';
import { DATA_EXPORT_REQUESTS, mockStore } from './store';

useMockApi();

/** Sign in as `email`, after signing out whoever was: the mock has one browser session. */
async function login(api: Api, email: string): Promise<void> {
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

const reauthenticate = (api: Api) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
		params: allauthParams,
		body: { password: MOCK_PASSWORD }
	});

const request = (api: Api) => api.open.POST('/api/v1/me/export');

const download = (api: Api, key: string) =>
	api.open.POST('/api/v1/me/export/download', { body: { key }, parseAs: 'text' });

/** Signed in as `email`, reauthenticated, with an export requested. */
async function requested(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await login(api, email);
	await reauthenticate(api);
	expect((await request(api)).response.status).toBe(202);
	return api;
}

describe('POST /api/v1/me/export', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await request(cookieJarApi());
		expect(result.response.status).toBe(401);
	});

	it('is a 403 reauthentication_required without a recent reauthentication', async () => {
		const api = cookieJarApi();
		await login(api, VERIFIED_EMAIL);
		const result = await request(api);
		expect(result.response.status).toBe(403);
		expect(result.error).toMatchObject({ code: 'reauthentication_required' });
		expect(mockStore.state.outbox.filter((m) => m.kind === 'data_export')).toEqual([]);
	});

	it('is a 403 mfa_required for an account that must have two-factor and has none', async () => {
		const api = cookieJarApi();
		await login(api, MFA_REQUIRED_EMAIL);
		const result = await request(api);
		expect(result.response.status).toBe(403);
		expect(result.error).toMatchObject({ code: 'mfa_required' });
	});

	it('answers 202 with requested_at and emails the mock key to the login address', async () => {
		const api = cookieJarApi();
		await login(api, VERIFIED_EMAIL);
		await reauthenticate(api);
		const result = await request(api);
		expect(result.response.status).toBe(202);
		expect(Number.isNaN(Date.parse(result.data?.requested_at ?? ''))).toBe(false);
		expect(mockStore.state.outbox).toContainEqual({
			kind: 'data_export',
			to: VERIFIED_EMAIL,
			key: MOCK_KEYS.dataExport
		});
	});

	it(`is a 429 after ${DATA_EXPORT_REQUESTS} requests from the account`, async () => {
		const api = await requested();
		for (let i = 1; i < DATA_EXPORT_REQUESTS; i++) {
			expect((await request(api)).response.status).toBe(202);
		}
		const result = await request(api);
		expect(result.response.status).toBe(429);
		expect(result.error).toMatchObject({ code: 'throttled' });
	});
});

describe('POST /api/v1/me/export/download', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await download(cookieJarApi(), MOCK_KEYS.dataExport);
		expect(result.response.status).toBe(401);
	});

	it('is a 404 for the mock key before any request', async () => {
		const api = cookieJarApi();
		await login(api, VERIFIED_EMAIL);
		expect((await download(api, MOCK_KEYS.dataExport)).response.status).toBe(404);
	});

	it('needs no reauthentication and sends the made-up export once', async () => {
		const api = await requested();
		const fresh = cookieJarApi();
		await login(fresh, VERIFIED_EMAIL);
		const first = await download(fresh, MOCK_KEYS.dataExport);
		expect(first.response.status).toBe(200);
		expect(first.response.headers.get('Content-Disposition')).toBe(
			'attachment; filename="open-data-export.json"'
		);
		const body = JSON.parse(first.data ?? '') as Record<string, unknown>;
		expect(body).toMatchObject({
			format_version: '7',
			account: { email: VERIFIED_EMAIL },
			profile: { code: mockStore.playerOfAccount(VERIFIED_EMAIL)?.code },
			profile_picture: null,
			picture_reports: [],
			link_consents: [],
			linked_apps: []
		});
		expect((await download(fresh, MOCK_KEYS.dataExport)).response.status).toBe(404);
		expect((await download(api, MOCK_KEYS.dataExport)).response.status).toBe(404);
	});

	it('has the sign-in accounts it connected, and an empty list without one', async () => {
		const { data: none } = await download(await requested(), MOCK_KEYS.dataExport);
		expect(JSON.parse(none ?? '')).toMatchObject({ connected_providers: [] });

		const account = mockStore.accountByEmail(VERIFIED_EMAIL);
		if (!account) throw new Error('no account');
		account.providers = [{ provider: 'dummy', uid: 'made-up-1', connectedAt: 1_790_000_000 }];
		const { data } = await download(await requested(), MOCK_KEYS.dataExport);
		expect(JSON.parse(data ?? '')).toMatchObject({
			connected_providers: [
				{ provider: 'dummy', uid: 'made-up-1', connected_at: '2026-09-21T14:13:20.000Z' }
			]
		});
	});

	it('has the clubs the account is an admin of, with the role', async () => {
		const api = await requested(CARETAKER_EMAIL);
		const { data } = await download(api, MOCK_KEYS.dataExport);
		const { club_roles } = JSON.parse(data ?? '') as { club_roles: unknown };
		expect(club_roles).toEqual([{ club: GRANTED_CLUB, name: 'Juniper Court Club', role: 'admin' }]);
	});

	it('has the clubs the player is in, the home club and one that is down included', async () => {
		const player = mockStore.playerOfAccount(VERIFIED_EMAIL)!;
		const api = await requested();
		mockStore.state.clubMembers = [{ club: GRANTED_CLUB, player: player.code }];
		await api.open.PATCH('/api/v1/me/player', { body: { home_club: TARNWICK_CLUB } as never });
		clubsOf(mockStore).find((club) => club.code === GRANTED_CLUB)!.takenDown = true;
		const { data } = await download(api, MOCK_KEYS.dataExport);
		const { club_memberships } = JSON.parse(data ?? '') as { club_memberships: unknown };
		const joined_at = expect.stringMatching(/^\d{4}-\d\d-\d\dT/) as string;
		expect(club_memberships).toEqual([
			{ club: GRANTED_CLUB, name: 'Juniper Court Club', joined_at },
			{ club: TARNWICK_CLUB, name: 'Tarnwick Paddle Club', joined_at }
		]);
	});

	it('is a 404 for an unknown key', async () => {
		const api = await requested();
		const result = await download(api, 'not-the-key');
		expect(result.response.status).toBe(404);
		expect(result.error).toMatchObject({ code: 'not_found' });
	});

	it("is a 404 for another account's key, which still works for that account", async () => {
		await requested(VERIFIED_EMAIL);
		const other = cookieJarApi();
		await login(other, ORGANIZER_EMAIL);
		expect((await download(other, MOCK_KEYS.dataExport)).response.status).toBe(404);
		const owner = cookieJarApi();
		await login(owner, VERIFIED_EMAIL);
		expect((await download(owner, MOCK_KEYS.dataExport)).response.status).toBe(200);
	});

	it('is a 422 without a key', async () => {
		const api = cookieJarApi();
		await login(api, VERIFIED_EMAIL);
		const result = await api.open.POST('/api/v1/me/export/download', {
			body: {} as { key: string }
		});
		expect(result.response.status).toBe(422);
	});
});
