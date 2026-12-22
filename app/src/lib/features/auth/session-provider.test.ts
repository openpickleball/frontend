/**
 * What a session answer says about a sign-in with a provider: a sign-up that waits to be finished,
 * and an account with no password. Made-up data only.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { stateOf } from './session-read';
import { session } from './session.svelte';

const EMAIL = 'player@example.com';

const signup = {
	id: 'provider_signup',
	provider: { id: 'dummy', name: 'Dummy', flows: [] },
	is_pending: true
};
const flows = (...list: object[]) =>
	stateOf({
		error: { status: 401, data: { flows: [{ id: 'login' }, ...list] }, meta: {} },
		response: new Response(null, { status: 401 })
	});
const user = (fields: object) =>
	stateOf({
		data: { status: 200, data: { user: { email: EMAIL, ...fields } } },
		response: new Response(null, { status: 200 })
	});

afterEach(() => session.reset());

describe('a sign-up with a provider that is not finished', () => {
	it('is signed out, with the provider', () => {
		expect(flows(signup)).toEqual({
			status: 'signed_out',
			providerSignup: { id: 'dummy', name: 'Dummy' }
		});
	});

	it('is nothing when the flow is not pending', () => {
		expect(flows({ ...signup, is_pending: false })).toEqual({ status: 'signed_out' });
	});

	it('gives way to a two-factor step and to an email to verify', () => {
		expect(flows(signup, { id: 'verify_email', is_pending: true }).status).toBe(
			'pending_verification'
		);
		expect(
			flows(signup, { id: 'mfa_authenticate', is_pending: true, types: ['totp'] }).status
		).toBe('pending_mfa');
	});

	it.each([
		['an email to verify', { id: 'verify_email', is_pending: true }],
		['a two-factor step', { id: 'mfa_authenticate', is_pending: true, types: ['totp'] }]
	])('is still known beside %s from before', (_, step) => {
		session.apply(flows(step, signup));
		expect(session.isSignedIn).toBe(false);
		expect(session.providerSignup).toEqual({ id: 'dummy', name: 'Dummy' });
	});

	it('is in the store until the next answer', () => {
		session.apply(flows(signup));
		expect(session.status).toBe('signed_out');
		expect(session.providerSignup).toEqual({ id: 'dummy', name: 'Dummy' });
		session.apply({ status: 'signed_out' });
		expect(session.providerSignup).toBeNull();
	});
});

describe('an account with no password', () => {
	it('is known only when the backend says so', () => {
		session.apply(user({ has_usable_password: false }));
		expect(session.passwordless).toBe(true);
		session.apply(user({ has_usable_password: true }));
		expect(session.passwordless).toBe(false);
		session.apply(user({}));
		expect(session.passwordless).toBe(false);
	});

	it('is forgotten when the account leaves', () => {
		session.apply(user({ has_usable_password: false }));
		session.expire(session.mark());
		expect(session.passwordless).toBe(false);
	});
});
