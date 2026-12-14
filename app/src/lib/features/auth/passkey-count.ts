/** The Passkeys row's text: how many the account has, from `session.passkeys`. Null while unknown. */
export function passkeyCount(passkeys: number | null): string | null {
	if (passkeys === null) return null;
	if (passkeys === 0) return 'None';
	return passkeys === 1 ? '1 passkey' : `${passkeys} passkeys`;
}
