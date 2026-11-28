/**
 * The mock's login lockout keys on the canonical address, the same value the account lookup
 * uses, so spaces around an address do not open a second count.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const login = (api: Api, email: string, password: string) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});

describe('the login lockout with a padded address', () => {
	it('counts failures with spaces around the address against the address', async () => {
		const api = cookieJarApi();
		for (let i = 0; i < 5; i += 1) {
			const result = await login(api, ` ${VERIFIED_EMAIL} `, 'not-the-password-9');
			expect(result.response.status).toBe(400);
		}
		expect((await login(api, VERIFIED_EMAIL, MOCK_PASSWORD)).response.status).toBe(429);
	});

	it('is cleared by a reset after failures with a padded address', async () => {
		const api = cookieJarApi();
		for (let i = 0; i < 5; i += 1) {
			await login(api, ` ${VERIFIED_EMAIL}`, 'not-the-password-9');
		}
		await api.allauth.POST('/_allauth/{client}/v1/auth/password/request', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL }
		});
		const key = mockStore.state.outbox.findLast((m) => m.kind === 'reset_password')?.key as string;
		await api.allauth.POST('/_allauth/{client}/v1/auth/password/reset', {
			params: allauthParams,
			body: { key, password: 'a-brand-new-pass-7' }
		});
		expect((await login(api, ` ${VERIFIED_EMAIL}`, 'a-brand-new-pass-7')).response.status).toBe(
			200
		);
	});
});
