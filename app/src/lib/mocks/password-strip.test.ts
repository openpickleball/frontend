/**
 * Review finding (plan `change-password`, fix 3): allauth's headless inputs read the password
 * with Django's `CharField`, which strips it, at sign-in, sign-up, the sign-up password check and
 * the reset. After fix 2 the mock stripped only the change, so a password changed to padded text
 * was stored stripped, and signing in with the same padded text failed. Reauthentication uses
 * allauth's `PasswordField` (`strip=False`), so it keeps the spaces.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_KEYS, MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const PADDED = '  a-fresh-mock-pass-42  ';
const SPACES = ' '.repeat(8);

async function signedOut(): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	return api;
}

const login = async (password: string) =>
	(
		await (
			await signedOut()
		).allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password }
		})
	).response.status;

/** POST to an allauth path with a body the generated types do not need to know. */
async function post(api: Api, path: string, body: Record<string, unknown>) {
	const response = await api.allauth.POST(path as '/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: body as { email: string; password: string }
	});
	return response;
}

const failuresOf = (email: string) => mockStore.state.loginFailures?.[email.toLowerCase()] ?? [];

describe('the mock strips passwords where allauth does', () => {
	it('signs in with the same padded text a password was changed to, and counts no failure', async () => {
		expect(await login(MOCK_PASSWORD)).toBe(200);
		const api = cookieJarApi();
		const changed = await post(api, '/_allauth/{client}/v1/account/password/change', {
			current_password: MOCK_PASSWORD,
			new_password: PADDED
		});
		expect(changed.response.status).toBe(200);
		expect(await login(PADDED)).toBe(200);
		expect(failuresOf(VERIFIED_EMAIL)).toEqual([]);
	});

	it('signs in with a space around the password', async () => {
		expect(await login(` ${MOCK_PASSWORD} `)).toBe(200);
	});

	it('refuses a sign-up password of only spaces as required', async () => {
		const result = await post(await signedOut(), '/_allauth/{client}/v1/auth/signup', {
			birth_year: 1990,
			birth_month: 6,
			gender_division: 'mens',
			first_name: 'Sam',
			last_name: 'Rivera',
			accepted_terms: true,
			accepted_privacy: true,
			email: 'new.player@example.com',
			password: SPACES
		});
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ code: 'required', param: 'password' }] });
	});

	it('refuses a password of only spaces at the sign-up password check as required', async () => {
		const result = await post(
			await signedOut(),
			'/_allauth/{client}/v1/auth/signup/password-check',
			{ email: 'new.player@example.com', password: SPACES }
		);
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ code: 'required', param: 'password' }] });
	});

	it('stores a reset password without the spaces around it', async () => {
		const result = await post(await signedOut(), '/_allauth/{client}/v1/auth/password/reset', {
			key: MOCK_KEYS.resetPassword,
			password: PADDED
		});
		expect(result.response.status).toBe(401);
		expect(await login(PADDED.trim())).toBe(200);
	});

	it('keeps the spaces at reauthentication, as allauth does', async () => {
		expect(await login(MOCK_PASSWORD)).toBe(200);
		const result = await post(cookieJarApi(), '/_allauth/{client}/v1/auth/reauthenticate', {
			password: ` ${MOCK_PASSWORD} `
		});
		expect(result.response.status).toBe(400);
	});
});
