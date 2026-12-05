/** The two-factor row on Password and security names the methods that are on (frontend#440). */
import { describe, expect, it } from 'vitest';
import { twoFactorStatus } from './two-factor-status';

describe('twoFactorStatus', () => {
	it('says nothing while unknown', () => {
		expect(twoFactorStatus({ mfaEnrolled: null, totp: null, passkeys: null })).toBeNull();
	});

	it('says off', () => {
		expect(twoFactorStatus({ mfaEnrolled: false, totp: false, passkeys: 0 })).toBe('Off');
	});

	it('names the authenticator app, the passkeys, or both', () => {
		expect(twoFactorStatus({ mfaEnrolled: true, totp: true, passkeys: 0 })).toBe(
			'On: authenticator app'
		);
		expect(twoFactorStatus({ mfaEnrolled: true, totp: false, passkeys: 1 })).toBe('On: passkey');
		expect(twoFactorStatus({ mfaEnrolled: true, totp: false, passkeys: 2 })).toBe('On: passkeys');
		expect(twoFactorStatus({ mfaEnrolled: true, totp: true, passkeys: 2 })).toBe(
			'On: authenticator app and passkeys'
		);
	});

	it('says on when the methods are not known', () => {
		expect(twoFactorStatus({ mfaEnrolled: true, totp: null, passkeys: null })).toBe('On');
	});
});
