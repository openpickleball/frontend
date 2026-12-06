/**
 * Review round 1, finding 7 (issue #448). The backend's `_take_hold` removes only the session
 * hold bound to the account whose player now exists. The mock's create dropped any hold, such as
 * one bound to no account after a sign-up with a taken address. Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, createApi } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL, WAITING_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const HELD = {
	birthYear: 1990,
	birthMonth: 6,
	genderDivision: 'womens',
	firstName: 'Fern',
	lastName: 'Mock',
	city: '',
	region: ''
};

async function signedIn(email: string): Promise<ReturnType<typeof createApi>> {
	const api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

describe("POST me/player keeps a session hold that is not the account's", () => {
	it('on a 201', async () => {
		const api = await signedIn(WAITING_EMAIL);
		mockStore.holdSignup(null, HELD);
		const made = await api.open.POST('/api/v1/me/player', { body: {} });
		expect(made.response.status).toBe(201);
		expect(mockStore.state.signupHold).toMatchObject({ email: null, firstName: 'Fern' });
	});

	it('on a 200', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		mockStore.holdSignup('someone.else@example.com', HELD);
		const result = await api.open.POST('/api/v1/me/player', { body: {} });
		expect(result.response.status).toBe(200);
		expect(mockStore.state.signupHold?.email).toBe('someone.else@example.com');
	});
});
