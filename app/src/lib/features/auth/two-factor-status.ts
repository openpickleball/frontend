/** What the session knows of the account's two-factor methods. */
type TwoFactorState = {
	mfaEnrolled: boolean | null;
	totp: boolean | null;
	passkeys: number | null;
};

/**
 * The two-factor row's text: off, or on with the methods it has (an authenticator app, passkeys).
 * Null while unknown.
 */
export function twoFactorStatus({ mfaEnrolled, totp, passkeys }: TwoFactorState): string | null {
	if (mfaEnrolled === null) return null;
	if (!mfaEnrolled) return 'Off';
	const methods: string[] = [];
	if (totp) methods.push('authenticator app');
	if (passkeys) methods.push(passkeys === 1 ? 'passkey' : 'passkeys');
	return methods.length > 0 ? `On: ${methods.join(' and ')}` : 'On';
}
