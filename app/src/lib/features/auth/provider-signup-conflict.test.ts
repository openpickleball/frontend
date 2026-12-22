/**
 * A sign-up that is over, while an older one waits for its email: the address typed here got no
 * link (review finding 7, frontend#765). Made-up data only.
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { finishProviderSignup } from './provider-sign-in';
import { resetBootstrap } from './services';
import { session } from './session.svelte';

useMockApi();

const providerSignup = { id: 'dummy', name: 'Dummy' };

beforeEach(() => {
	resetBootstrap();
	session.reset();
	server.use(
		http.post('*/_allauth/browser/v1/auth/provider/signup', () =>
			HttpResponse.json({ status: 409 }, { status: 409 })
		),
		http.get('*/_allauth/browser/v1/auth/session', () =>
			HttpResponse.json(
				{
					status: 401,
					data: { flows: [{ id: 'verify_email', is_pending: true }] },
					meta: { is_authenticated: false }
				},
				{ status: 401 }
			)
		)
	);
});

it.each([
	['no address', () => session.apply({ status: 'signed_out', providerSignup })],
	[
		'an older address',
		() => session.apply({ status: 'pending_verification', providerSignup }, 'older@example.com')
	]
])('names no address when this page knew %s', async (_, before) => {
	before();
	const state = await finishProviderSignup(
		{
			email: 'typed@example.com',
			birth_year: 1990,
			birth_month: 4,
			gender_division: 'womens',
			first_name: 'Rowan',
			last_name: 'Fennimore',
			accepted_terms: true,
			accepted_privacy: true
		},
		{ api: cookieJarApi() }
	);
	expect(state.status).toBe('pending_verification');
	expect(session.status).toBe('pending_verification');
	expect(session.email).toBeNull();
});
