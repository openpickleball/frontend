/**
 * The mock of `GET` and `DELETE /_allauth/browser/v1/auth/sessions` (plan `active-sessions`,
 * criterion 9), as OPEN's `SessionsView` answers: the list has this session first, ids are
 * strings, a refused id ends nothing, and ending this session signs it out.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	OTHER_SESSIONS,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { MOCK_CURRENT_IP, mockStore } from './store';

useMockApi();

const others = OTHER_SESSIONS.filter((s) => s.email === VERIFIED_EMAIL).map((s) => s.id);

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

const list = (api: Api) =>
	api.allauth.GET('/_allauth/{client}/v1/auth/sessions', { params: allauthParams });

const end = (api: Api, sessions: unknown) =>
	api.allauth.DELETE('/_allauth/{client}/v1/auth/sessions', {
		params: allauthParams,
		body: { sessions } as { sessions: string[] }
	});

const isSignedIn = async (api: Api) =>
	(await api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams })).response
		.status === 200;

describe('GET auth/sessions', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await list(cookieJarApi())).response.status).toBe(401);
	});

	it('lists this session first, then the others, each by a string id', async () => {
		const api = await signedIn();
		const result = await list(api);
		expect(result.response.status).toBe(200);
		const data = result.data?.data ?? [];
		expect(data[0]).toMatchObject({ is_current: true, ip: MOCK_CURRENT_IP });
		expect(data.slice(1).map((s) => s.id)).toEqual(others);
		expect(data.slice(1).every((s) => !s.is_current)).toBe(true);
		for (const row of data) {
			expect(typeof row.id).toBe('string');
			expect(typeof row.created_at).toBe('number');
		}
	});

	it("lists only the signed-in account's sessions", async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		const data = (await list(api)).data?.data ?? [];
		expect(data).toHaveLength(1);
		expect(data[0].is_current).toBe(true);
	});
});

describe('DELETE auth/sessions', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await end(cookieJarApi(), [others[0]])).response.status).toBe(401);
	});

	it('ends another session and answers the new list', async () => {
		const api = await signedIn();
		const result = await end(api, [others[0]]);
		expect(result.response.status).toBe(200);
		const ids = (result.data?.data ?? []).map((s) => s.id);
		expect(ids).not.toContain(others[0]);
		expect(ids).toContain(others[1]);
		expect(await isSignedIn(api)).toBe(true);
	});

	it('refuses the whole request, with fixed text, for an unknown, empty or non-string id', async () => {
		const api = await signedIn();
		for (const sessions of [[others[0], 'not-a-session'], [], [42], 'x', undefined]) {
			const result = await end(api, sessions);
			expect(result.response.status, JSON.stringify(sessions)).toBe(400);
			expect(result.error).toMatchObject({
				errors: [{ code: 'invalid', message: 'Select sessions from your session list.' }]
			});
		}
		expect(((await list(api)).data?.data ?? []).map((s) => s.id).slice(1)).toEqual(others);
	});

	it("refuses another account's session id", async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		expect((await end(api, [others[0]])).response.status).toBe(400);
	});

	it('signs this session out when it is ended', async () => {
		const api = await signedIn();
		const current = (await list(api)).data?.data?.[0]?.id ?? '';
		const result = await end(api, [current]);
		expect(result.response.status).toBe(401);
		expect(await isSignedIn(api)).toBe(false);
	});

	it('needs the CSRF token', async () => {
		const api = await signedIn();
		const response = await fetch('http://localhost/_allauth/browser/v1/auth/sessions', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ sessions: [others[0]] })
		});
		expect(response.status).toBe(403);
		expect(((await list(api)).data?.data ?? []).map((s) => s.id).slice(1)).toEqual(others);
	});
});

describe('account deletion', () => {
	it("ends the account's other sessions, so a new account with the address has none", () => {
		mockStore.deleteAccount(VERIFIED_EMAIL);
		expect((mockStore.state.otherSessions ?? []).filter((s) => s.email === VERIFIED_EMAIL)).toEqual(
			[]
		);
	});
});

describe('password reset', () => {
	it("ends the account's other sessions", async () => {
		const api = await signedIn();
		await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
		await api.allauth.POST('/_allauth/{client}/v1/auth/password/reset', {
			params: allauthParams,
			body: { key: MOCK_KEYS.resetPassword, password: 'a-new-mock-pass-5678' }
		});
		const again = cookieJarApi();
		await again.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: 'a-new-mock-pass-5678' }
		});
		const data = (await list(again)).data?.data ?? [];
		expect(data.map((s) => s.is_current)).toEqual([true]);
	});
});
