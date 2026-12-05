/**
 * The passkey in the reauthentication prompt (frontend#440): offered first when the backend or
 * the session says the account has one, and never in a browser without passkeys.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reauthPrompt, requestReauth } from './reauth.svelte';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'passkey@example.com' });
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const methods = () => reauthPrompt.request?.methods;
const codeTypes = () => reauthPrompt.request?.codeTypes;

describe('requestReauth with a passkey', () => {
	it('keeps the passkey first where the browser has passkeys', () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		void requestReauth(['passkey', 'password', 'code']);
		expect(methods()).toEqual(['passkey', 'password', 'code']);
	});

	it('drops the passkey where the browser has none, and keeps the rest', () => {
		void requestReauth(['passkey', 'password', 'code']);
		expect(methods()).toEqual(['password', 'code']);
	});

	it('adds the passkey to a code step-up for an account known to have one', () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		session.mfaEnrolled = true;
		session.passkeys = 1;
		void requestReauth(['code']);
		expect(methods()).toEqual(['passkey', 'code']);
	});

	it('adds no passkey for an account with none', () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		session.mfaEnrolled = true;
		session.passkeys = 0;
		void requestReauth(['code']);
		expect(methods()).toEqual(['code']);
	});

	it('asks for a recovery code, not an app code, from an account with no app', () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		session.mfaEnrolled = true;
		session.totp = false;
		session.passkeys = 1;
		void requestReauth(['code']);
		expect(codeTypes()).toEqual(['recovery_codes']);
	});

	it('puts a joining passkey first', () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		void requestReauth(['password']);
		void requestReauth(['passkey']);
		expect(methods()).toEqual(['passkey', 'password']);
	});
});
