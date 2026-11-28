/**
 * The mock of `POST /_allauth/browser/v1/account/password/change` (plan `change-password`,
 * criterion 9), as OPEN's `ChangePasswordView` answers: 401 signed out, the CSRF check, the
 * current password on `current_password`, the password rules on `new_password`, and on success
 * the new password, with the account's other sessions ended and this one kept.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, TWO_FACTOR_EMAIL, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { BREACHED_PASSWORDS, mockStore } from './store';

useMockApi();

const NEW_PASSWORD = 'a-fresh-mock-pass-42';

async function signedIn(email = VERIFIED_EMAIL, password = MOCK_PASSWORD): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});
	expect(result.response.status).toBe(200);
	return api;
}

const change = (api: Api, body: Record<string, unknown>) =>
	api.allauth.POST('/_allauth/{client}/v1/account/password/change', {
		params: allauthParams,
		body: body as { current_password?: string; new_password: string }
	});

const isSignedIn = async (api: Api) =>
	(await api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams })).response
		.status === 200;

const loginStatus = async (password: string, email = VERIFIED_EMAIL) => {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});
	return result.response.status;
};

const othersOf = (email: string) =>
	(mockStore.state.otherSessions ?? []).filter((s) => s.email === email);

describe('POST account/password/change', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await change(cookieJarApi(), {
			current_password: MOCK_PASSWORD,
			new_password: NEW_PASSWORD
		});
		expect(result.response.status).toBe(401);
	});

	it('needs the CSRF token, and changes nothing without it', async () => {
		await signedIn();
		const response = await fetch('http://localhost/_allauth/browser/v1/account/password/change', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ current_password: MOCK_PASSWORD, new_password: NEW_PASSWORD })
		});
		expect(response.status).toBe(403);
		expect(await loginStatus(MOCK_PASSWORD)).toBe(200);
	});

	it('asks for the current password when it is missing', async () => {
		const api = await signedIn();
		const result = await change(api, { new_password: NEW_PASSWORD });
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({
			errors: [{ code: 'required', param: 'current_password' }]
		});
	});

	it('refuses a wrong current password on current_password, in allauth words', async () => {
		const api = await signedIn();
		const result = await change(api, {
			current_password: 'not-the-password',
			new_password: NEW_PASSWORD
		});
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({
			errors: [
				{
					code: 'enter_current_password',
					message: 'Please type your current password.',
					param: 'current_password'
				}
			]
		});
		expect(await loginStatus(MOCK_PASSWORD)).toBe(200);
	});

	it('asks for the new password when it is missing', async () => {
		const api = await signedIn();
		const result = await change(api, { current_password: MOCK_PASSWORD });
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ code: 'required', param: 'new_password' }] });
	});

	it('runs the password rules on new_password, breached included', async () => {
		const api = await signedIn();
		const short = await change(api, { current_password: MOCK_PASSWORD, new_password: 'short' });
		expect(short.response.status).toBe(400);
		expect(short.error).toMatchObject({
			errors: [{ code: 'password_too_short', param: 'new_password' }]
		});
		const breached = await change(api, {
			current_password: MOCK_PASSWORD,
			new_password: BREACHED_PASSWORDS[0]
		});
		expect(breached.response.status).toBe(400);
		expect(breached.error).toMatchObject({
			errors: [{ code: 'password_breached', param: 'new_password' }]
		});
		expect(await loginStatus(MOCK_PASSWORD)).toBe(200);
	});

	it('changes the password: the old one stops working and the new one works', async () => {
		const api = await signedIn();
		const result = await change(api, {
			current_password: MOCK_PASSWORD,
			new_password: NEW_PASSWORD
		});
		expect(result.response.status).toBe(200);
		expect(await isSignedIn(api)).toBe(true);
		expect(await loginStatus(MOCK_PASSWORD)).toBe(400);
		expect(await loginStatus(NEW_PASSWORD)).toBe(200);
	});

	it("ends the account's other sessions, keeps this one, and leaves other accounts alone", async () => {
		expect(othersOf(VERIFIED_EMAIL).length).toBeGreaterThan(0);
		// twofactor@example.com has its own session on another device, which must stay.
		const twoFactorOthers = othersOf(TWO_FACTOR_EMAIL).length;
		expect(twoFactorOthers).toBeGreaterThan(0);
		const api = await signedIn();
		await change(api, { current_password: MOCK_PASSWORD, new_password: NEW_PASSWORD });
		expect(othersOf(VERIFIED_EMAIL)).toEqual([]);
		expect(othersOf(TWO_FACTOR_EMAIL)).toHaveLength(twoFactorOthers);
		expect(await isSignedIn(api)).toBe(true);
		const list = await api.allauth.GET('/_allauth/{client}/v1/auth/sessions', {
			params: allauthParams
		});
		expect((list.data?.data ?? []).map((s) => s.is_current)).toEqual([true]);
	});
});
