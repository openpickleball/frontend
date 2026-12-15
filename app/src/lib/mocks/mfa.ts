import type { MockAccount } from './store';

/** A two-factor method: TOTP or a passkey (backend `has_mfa`, ADR 0056). */
export function hasMfa(account: MockAccount): boolean {
	return Boolean(account.totp) || (account.passkeys?.length ?? 0) > 0;
}
