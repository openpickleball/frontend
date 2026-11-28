/**
 * Review finding (plan `change-password`, fix 2): allauth's `ChangePasswordInput` reads both
 * passwords with Django's `CharField`, which strips them. The mock did not, so it stored a new
 * password of only spaces and refused a current password typed with a trailing space.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

useMockApi();

async function signedIn(): Promise<Api> {
	const api = cookieJarApi();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

const change = (api: Api, current_password: string, new_password: string) =>
	api.allauth.POST('/_allauth/{client}/v1/account/password/change', {
		params: allauthParams,
		body: { current_password, new_password }
	});

/** Sign out, then try to sign in with `password`. */
const loginStatus = async (password: string) => {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password }
	});
	return result.response.status;
};

describe('POST account/password/change strips both passwords, as CharField does', () => {
	it('refuses a new password of only spaces as required, and keeps the old one', async () => {
		const api = await signedIn();
		const result = await change(api, MOCK_PASSWORD, ' '.repeat(8));
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ code: 'required', param: 'new_password' }] });
		expect(await loginStatus(MOCK_PASSWORD)).toBe(200);
	});

	it('takes the current password with a space around it', async () => {
		const api = await signedIn();
		const result = await change(api, ` ${MOCK_PASSWORD} `, 'a-fresh-mock-pass-42');
		expect(result.response.status).toBe(200);
	});

	it('stores the new password without the spaces around it', async () => {
		const api = await signedIn();
		expect((await change(api, MOCK_PASSWORD, '  a-fresh-mock-pass-42  ')).response.status).toBe(
			200
		);
		expect(await loginStatus('a-fresh-mock-pass-42')).toBe(200);
	});
});
