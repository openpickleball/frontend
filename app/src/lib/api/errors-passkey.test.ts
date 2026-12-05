/**
 * Passkeys (frontend#440): allauth's `mfa_reauthenticate` flow lists `webauthn` in its `types`
 * when the account has a passkey. The prompt offers the passkey first, and the code only when the
 * flow takes a code.
 */
import { describe, expect, it } from 'vitest';
import { reauthCodeTypesOf, reauthFlowsOf, toAppError } from './index.js';

const reauth = (flows: { id: string; types?: string[] }[]) =>
	toAppError(
		{ status: 401, data: { flows, user: {}, methods: [] }, meta: { is_authenticated: true } },
		new Response(null, { status: 401 })
	);

describe('reauthFlowsOf with passkeys', () => {
	it('offers the passkey first, then the code, when the flow takes both', () => {
		const error = reauth([{ id: 'mfa_reauthenticate', types: ['recovery_codes', 'webauthn'] }]);
		expect(reauthFlowsOf(error)).toEqual(['passkey', 'code']);
	});

	it('offers the passkey alone when the flow takes only a passkey', () => {
		const error = reauth([{ id: 'mfa_reauthenticate', types: ['webauthn'] }]);
		expect(reauthFlowsOf(error)).toEqual(['passkey']);
	});

	it('puts the passkey before the password', () => {
		const error = reauth([
			{ id: 'reauthenticate' },
			{ id: 'mfa_reauthenticate', types: ['totp', 'recovery_codes', 'webauthn'] }
		]);
		expect(reauthFlowsOf(error)).toEqual(['passkey', 'password', 'code']);
	});

	it('offers no passkey when the flow lists none', () => {
		expect(reauthFlowsOf(reauth([{ id: 'mfa_reauthenticate', types: ['totp'] }]))).toEqual([
			'code'
		]);
		expect(reauthFlowsOf(reauth([{ id: 'mfa_reauthenticate' }]))).toEqual(['code']);
	});

	it('keeps the code kinds to the app and recovery codes', () => {
		const error = reauth([{ id: 'mfa_reauthenticate', types: ['recovery_codes', 'webauthn'] }]);
		expect(reauthCodeTypesOf(error)).toEqual(['recovery_codes']);
	});
});

describe('409 last_mfa_admin', () => {
	it("keeps the backend's message, which says what to do", () => {
		const message =
			'You are the last admin with two-factor authentication of an organizer. ' +
			'Make another admin, or have one set up two-factor authentication, first.';
		const error = toAppError(
			{ status: 409, errors: [{ message, code: 'last_mfa_admin' }] },
			new Response(null, { status: 409 })
		);
		expect(error.code).toBe('last_mfa_admin');
		expect(error.message).toBe(message);
	});
});
