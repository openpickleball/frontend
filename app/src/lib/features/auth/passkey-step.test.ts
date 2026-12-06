import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agreements } from './agreements.svelte.js';
import { passkeyStepDue } from './passkey-step.js';
import { session } from './session.svelte.js';
import { passkeysSupported } from './webauthn.js';

vi.mock('./webauthn.js', async (original) => ({
	...(await original<typeof import('./webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

beforeEach(() => {
	vi.mocked(passkeysSupported).mockReturnValue(true);
	session.apply({ status: 'signed_in', email: 'nopasskey@example.com' });
	session.passkeys = 0;
	session.passkeyOffer = true;
});

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

describe('passkeyStepDue', () => {
	it('is due after a password sign-in for an account with no passkey', () => {
		expect(passkeyStepDue()).toBe(true);
	});

	it('is not due after a passkey sign-in or a sign-up, which never set the offer', () => {
		session.passkeyOffer = false;
		expect(passkeyStepDue()).toBe(false);
	});

	it('is not due until the account is known to have no passkey', () => {
		session.passkeys = null;
		expect(passkeyStepDue()).toBe(false);
	});

	it('is not due for an account that has a passkey', () => {
		session.passkeys = 1;
		expect(passkeyStepDue()).toBe(false);
	});

	it('is not due where the browser has no passkeys', () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		expect(passkeyStepDue()).toBe(false);
	});

	it('is not due while the agreements notice holds the account', () => {
		agreements.status = 'held';
		expect(passkeyStepDue()).toBe(false);
	});

	it('is not due when signed out', () => {
		session.reset();
		expect(passkeyStepDue()).toBe(false);
	});
});
