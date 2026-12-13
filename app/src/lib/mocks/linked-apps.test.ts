/**
 * The mock of the connected apps calls (backend ADR 0117): the apps an account linked with Log in
 * with OPEN, and removing one. Made-up apps only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	AGREEMENTS_BOTH_EMAIL,
	LARKSPUR,
	LINK_HANDLES,
	LINK_REQUESTS,
	MFA_REQUIRED_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

async function signIn(api: Api, email: string): Promise<Api> {
	// The mock has one session at a time, as one browser does: sign the last account out first.
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}
const signedIn = (email = VERIFIED_EMAIL) => signIn(cookieJarApi(), email);

const list = (api: Api) => api.open.GET('/api/v1/me/linked-apps');
const apps = async (api: Api) => (await list(api)).data ?? [];
const remove = (api: Api, clientId: string) =>
	api.open.DELETE('/api/v1/me/linked-apps/{client_id}', {
		params: { path: { client_id: clientId } }
	});
const at = (handle: string) => ({ params: { path: { handle } } });
const approve = (api: Api, handle: string) =>
	api.open.POST('/api/v1/me/link-requests/{handle}/approve', at(handle));
const clientIdOf = (handle: string) =>
	LINK_REQUESTS.find((request) => request.handle === handle)?.clientId ?? '';

async function exported(api: Api) {
	await api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
		params: allauthParams,
		body: { password: MOCK_PASSWORD }
	});
	await api.open.POST('/api/v1/me/export');
	const file = await api.open.POST('/api/v1/me/export/download', {
		body: { key: MOCK_KEYS.dataExport },
		parseAs: 'text'
	});
	return JSON.parse(file.data ?? '{}') as { linked_apps?: unknown; link_consents?: unknown };
}

describe('the fixtures', () => {
	it('give an application one client id of 40 characters, the same on every request', () => {
		const ids = new Map<string, string>();
		for (const { application, clientId } of LINK_REQUESTS) {
			expect(clientId).toMatch(/^[A-Za-z0-9]{40}$/);
			expect(ids.get(application) ?? clientId).toBe(clientId);
			ids.set(application, clientId);
		}
		expect(new Set(ids.values()).size).toBe(ids.size);
	});
});

describe('GET /api/v1/me/linked-apps', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await list(cookieJarApi())).response.status).toBe(401);
	});

	it('is a plain empty list for an account with no app', async () => {
		const result = await list(await signedIn());
		expect(result.response.status).toBe(200);
		expect(result.data).toEqual([]);
	});

	it('starts with two for the organizer account, oldest first, one used and one not', async () => {
		const [first, second, ...rest] = await apps(await signedIn(ORGANIZER_EMAIL));
		expect(rest).toEqual([]);
		expect(first.owner).toEqual({ kind: 'platform', organizer: null, name: null });
		expect(Date.parse(first.last_used_at ?? '')).toBeGreaterThan(Date.parse(first.linked_at));
		expect(second.owner).toEqual({
			kind: 'organizer',
			organizer: LARKSPUR,
			name: 'Larkspur Paddle League'
		});
		expect(second.last_used_at).toBeNull();
		expect(Date.parse(first.linked_at)).toBeLessThan(Date.parse(second.linked_at));
	});

	it('is a 403 for an account that has something to do first', async () => {
		const held = await list(await signedIn(AGREEMENTS_BOTH_EMAIL));
		expect(held.error).toMatchObject({ code: 'agreements_required' });
		const noTwoFactor = await list(await signedIn(MFA_REQUIRED_EMAIL));
		expect(noTwoFactor.error).toMatchObject({ code: 'mfa_required' });
	});
});

describe('an allowed link request', () => {
	it('adds its app, never used, with what it can see', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') });
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		expect(await apps(api)).toEqual([
			{
				application: clientIdOf(LINK_HANDLES.platform),
				name: 'Paddle Planner',
				owner: { kind: 'platform', organizer: null, name: null },
				scopes: [
					{
						scope: 'profile:read',
						description: 'See your OPEN player ID and the link to your OPEN profile.'
					},
					{
						scope: 'ratings:read',
						description: 'See OPEN ratings, yours included, as any partner can.'
					}
				],
				linked_at: '2026-12-13T12:00:00.000Z',
				last_used_at: null
			}
		]);
	});

	it('lists the apps in the order they were linked, and only for that account', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.organizer);
		await approve(api, LINK_HANDLES.platform);
		expect((await apps(api)).map((app) => app.name)).toEqual([
			'Larkspur Sign-ups',
			'Paddle Planner'
		]);
		expect(await apps(await signedIn(ORGANIZER_EMAIL))).toHaveLength(2);
	});

	it('adds nothing when the account has the app already', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		const before = await apps(api);
		// The mock answers a request once, so make it new again, as a second visit from the app does.
		mockStore.state.linkRequests = {};
		expect((await approve(api, LINK_HANDLES.platform)).response.status).toBe(200);
		expect(await apps(api)).toEqual(before);
	});

	it('adds nothing when it was turned down or refused', async () => {
		const api = await signedIn();
		await api.open.POST('/api/v1/me/link-requests/{handle}/deny', at(LINK_HANDLES.platform));
		expect(await apps(api)).toEqual([]);
		const other = await signedIn(ORGANIZER_EMAIL);
		expect((await approve(other, LINK_HANDLES.longNames)).response.status).toBe(403);
		expect(await apps(other)).toHaveLength(2);
	});
});

describe('DELETE /api/v1/me/linked-apps/{client_id}', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await remove(cookieJarApi(), clientIdOf(LINK_HANDLES.platform));
		expect(result.response.status).toBe(401);
	});

	it('is a 403 without the CSRF token, and removes nothing', async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		const [first] = await apps(api);
		const result = await fetch(`http://localhost/api/v1/me/linked-apps/${first.application}`, {
			method: 'DELETE'
		});
		expect(result.status).toBe(403);
		expect(await apps(api)).toHaveLength(2);
	});

	it('removes that app alone with a 204, and is a 404 the second time', async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		const [first, second] = await apps(api);
		expect((await remove(api, first.application)).response.status).toBe(204);
		expect(await apps(api)).toEqual([second]);
		const again = await remove(api, first.application);
		expect(again.response.status).toBe(404);
		expect(again.error).toMatchObject({ code: 'not_found' });
	});

	it("is the same 404 for another account's app and an unknown one", async () => {
		const [theirs] = await apps(await signedIn(ORGANIZER_EMAIL));
		const api = await signedIn();
		for (const id of [theirs.application, 'x'.repeat(40)]) {
			const result = await remove(api, id);
			expect(result.response.status).toBe(404);
			expect(result.error).toMatchObject({ code: 'not_found' });
		}
		expect(await apps(await signedIn(ORGANIZER_EMAIL))).toHaveLength(2);
	});

	it('lets the app be linked again', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		await remove(api, clientIdOf(LINK_HANDLES.platform));
		mockStore.state.linkRequests = {};
		await approve(api, LINK_HANDLES.platform);
		expect(await apps(api)).toHaveLength(1);
	});
});

describe('what else holds the apps', () => {
	it('a reload keeps a linked app and a removal', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
		expect(await apps(api)).toHaveLength(1);
		await remove(api, clientIdOf(LINK_HANDLES.platform));
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
		expect(await apps(api)).toEqual([]);
	});

	it('a snapshot from before has none, and can get one', async () => {
		const api = await signedIn();
		const older = JSON.parse(mockStore.snapshot()) as Record<string, unknown>;
		delete older.linkedApps;
		expect(mockStore.restore(JSON.stringify(older))).toBe(true);
		expect(await apps(api)).toEqual([]);
		await approve(api, LINK_HANDLES.platform);
		expect(await apps(api)).toHaveLength(1);
	});

	it('the data export lists the same apps, with the scopes sorted in one string', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		await approve(api, LINK_HANDLES.organizer);
		const listed = await apps(api);
		expect((await exported(api)).linked_apps).toEqual(
			listed.map(({ application, name, linked_at, last_used_at }, index) => ({
				application,
				name,
				scope: ['profile:read ratings:read', 'profile:read'][index],
				linked_at,
				last_used_at
			}))
		);
		await remove(api, listed[0].application);
		expect((await exported(api)).linked_apps).toHaveLength(1);
	});

	it('the data export has what the player allowed each app, until it is removed', async () => {
		const api = await signedIn();
		await approve(api, LINK_HANDLES.platform);
		await approve(api, LINK_HANDLES.organizer);
		const [planner, larkspur] = await apps(api);
		expect((await exported(api)).link_consents).toEqual([
			{
				application: planner.application,
				scope: 'profile:read ratings:read',
				first_granted_at: planner.linked_at,
				granted_at: planner.linked_at
			},
			{
				application: larkspur.application,
				scope: 'profile:read',
				first_granted_at: larkspur.linked_at,
				granted_at: larkspur.linked_at
			}
		]);
		await remove(api, planner.application);
		expect((await exported(api)).link_consents).toHaveLength(1);
	});

	it('they follow the account to a new login address', async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		const before = await apps(api);
		const account = mockStore.accountByEmail(ORGANIZER_EMAIL)!;
		account.pendingEmail = 'moved@example.com';
		mockStore.state.tokens.push({
			key: 'made-up-move',
			kind: 'verify_email',
			email: 'moved@example.com'
		});
		expect(mockStore.verifyEmail('made-up-move')?.changedLogin).toBe(true);
		expect(before).toHaveLength(2);
		expect(await apps(api)).toEqual(before);
	});

	it('a deleted account takes its apps with it', async () => {
		expect(await apps(await signedIn(ORGANIZER_EMAIL))).toHaveLength(2);
		mockStore.deleteAccount(ORGANIZER_EMAIL);
		expect(mockStore.linkedApps(ORGANIZER_EMAIL)).toEqual([]);
	});
});
