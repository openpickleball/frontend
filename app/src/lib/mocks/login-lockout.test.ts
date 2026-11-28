/**
 * The mock's login lockout and breached password rule (plan `login-lockout-breached-password`,
 * criteria 7 and 8), as the backend's `apps/accounts/lockout.py` and `breached.py` behave.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { BREACHED_PASSWORDS, mockStore, passwordErrors } from './store';

useMockApi();

afterEach(() => {
	vi.useRealTimers();
});

const login = (api: Api, email: string, password: string) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});

async function failTimes(api: Api, times: number, email = VERIFIED_EMAIL): Promise<void> {
	for (let i = 0; i < times; i += 1) {
		const result = await login(api, email, 'not-the-password-9');
		expect(result.response.status).toBe(400);
	}
}

async function resetPassword(api: Api, password: string): Promise<number> {
	await api.allauth.POST('/_allauth/{client}/v1/auth/password/request', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL }
	});
	const key = mockStore.state.outbox.findLast((m) => m.kind === 'reset_password')?.key as string;
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/password/reset', {
		params: allauthParams,
		body: { key, password }
	});
	return result.response.status;
}

function freezeAt(iso: string): void {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(iso));
}

describe('the login lockout', () => {
	it('refuses the 6th try after 5 failures with a bare 429 and no Retry-After', async () => {
		const api = cookieJarApi();
		await failTimes(api, 5);
		const sixth = await login(api, VERIFIED_EMAIL, 'not-the-password-9');
		expect(sixth.response.status).toBe(429);
		expect(sixth.error).toEqual({ status: 429 });
		expect(sixth.response.headers.get('Retry-After')).toBeNull();
	});

	it('refuses the right password while locked', async () => {
		const api = cookieJarApi();
		await failTimes(api, 5);
		const right = await login(api, VERIFIED_EMAIL, MOCK_PASSWORD);
		expect(right.response.status).toBe(429);
		expect(mockStore.state.session).toBeNull();
	});

	it('lets 4 failures and then the right password through, and a success does not count', async () => {
		const api = cookieJarApi();
		await failTimes(api, 4);
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
		await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
		// The success neither counted nor cleared: one more failure is the 5th.
		await failTimes(api, 1);
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(429);
	});

	it('counts the address without regard to case', async () => {
		const api = cookieJarApi();
		await failTimes(api, 3, 'PLAYER@example.com');
		await failTimes(api, 2, 'player@EXAMPLE.com');
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(429);
	});

	it('keeps other addresses apart', async () => {
		const api = cookieJarApi();
		await failTimes(api, 5, 'someone-else@example.com');
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
	});

	it('opens again once the 5 failures are older than 5 minutes', async () => {
		freezeAt('2026-06-01T10:00:00Z');
		const api = cookieJarApi();
		await failTimes(api, 5);
		vi.setSystemTime(new Date('2026-06-01T10:05:01Z'));
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
	});

	it('refuses after 20 failures in an hour, even when spread out', async () => {
		freezeAt('2026-06-01T10:00:00Z');
		const api = cookieJarApi();
		for (let round = 0; round < 5; round += 1) {
			vi.setSystemTime(new Date(Date.parse('2026-06-01T10:00:00Z') + round * 301_000));
			await failTimes(api, 4);
		}
		vi.setSystemTime(new Date('2026-06-01T10:30:00Z'));
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(429);
		vi.setSystemTime(new Date('2026-06-01T11:00:01Z'));
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
	});

	it('clears the address once its password is reset', async () => {
		const api = cookieJarApi();
		await failTimes(api, 5);
		expect(await resetPassword(api, 'a-brand-new-pass-7')).toBe(401);
		expect((await login(api, VERIFIED_EMAIL, 'a-brand-new-pass-7')).response.status).toBe(200);
	});

	it('is cleared by the mock reset', async () => {
		const api = cookieJarApi();
		await failTimes(api, 5);
		mockStore.reset();
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
	});
});

describe('the breached password rule', () => {
	const breached = BREACHED_PASSWORDS[0] as string;
	const issue = {
		code: 'password_breached',
		message:
			'This password has appeared in a data breach, so it is not safe to use. Choose a different password.'
	};

	it('has stand-ins that only this rule refuses', () => {
		expect(BREACHED_PASSWORDS.length).toBeGreaterThan(0);
		for (const password of BREACHED_PASSWORDS) {
			expect(passwordErrors(password, 'new-player@example.com')).toEqual([issue]);
		}
	});

	it('comes last, after the other rules', () => {
		const errors = passwordErrors('password', 'new-player@example.com');
		expect(errors.map((e) => e.code)).toEqual(['password_too_common']);
		// The breached rule checks the exact password, so a case change is not breached.
		const local = breached.slice(0, 5);
		expect(passwordErrors(breached, `${local}@example.com`).map((e) => e.code)).toEqual([
			'password_too_similar',
			'password_breached'
		]);
		expect(passwordErrors(breached.toUpperCase(), 'x@example.com')).toEqual([]);
	});

	it('is refused by the signup password check', async () => {
		const api = cookieJarApi();
		const result = await api.allauth.POST('/_allauth/{client}/v1/auth/signup/password-check', {
			params: allauthParams,
			body: { email: 'new-player@example.com', password: breached }
		});
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ ...issue, param: 'password' }] });
	});

	it('is refused by the reset', async () => {
		const api = cookieJarApi();
		expect(await resetPassword(api, breached)).toBe(400);
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(200);
	});
});
