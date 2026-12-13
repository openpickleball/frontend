/**
 * The mock of web push (frontend#340, backend ADR 0075): `get_push_config` says push is on with a
 * made-up key, and the subscription calls answer 204. All of them need sign-in.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

useMockApi();

async function signedIn(): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

// Made up: the mocks keep nothing and send no push.
const SUBSCRIPTION = {
	endpoint: 'https://push.example.test/made-up-endpoint',
	expirationTime: null,
	keys: { p256dh: 'made-up-p256dh', auth: 'made-up-auth' }
};

describe('web push mocks', () => {
	it('need sign-in', async () => {
		const api = cookieJarApi();
		expect((await api.open.GET('/api/v1/push/config')).response.status).toBe(401);
		const register = await api.open.POST('/api/v1/me/push-subscriptions', { body: SUBSCRIPTION });
		expect(register.response.status).toBe(401);
		const remove = await api.open.DELETE('/api/v1/me/push-subscriptions', {
			body: { endpoint: SUBSCRIPTION.endpoint }
		});
		expect(remove.response.status).toBe(401);
	});

	it('say push is on, with a P-256 key in urlsafe base64', async () => {
		const api = await signedIn();
		const { data } = await api.open.GET('/api/v1/push/config');
		expect(data?.enabled).toBe(true);
		const key = data?.public_key ?? '';
		expect(key).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(Buffer.from(key, 'base64url')).toHaveLength(65);
	});

	it('register and remove a subscription', async () => {
		const api = await signedIn();
		const register = await api.open.POST('/api/v1/me/push-subscriptions', { body: SUBSCRIPTION });
		expect(register.response.status).toBe(204);
		const remove = await api.open.DELETE('/api/v1/me/push-subscriptions', {
			body: { endpoint: SUBSCRIPTION.endpoint }
		});
		expect(remove.response.status).toBe(204);
	});
});
