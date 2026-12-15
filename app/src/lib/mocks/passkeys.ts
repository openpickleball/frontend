import { now } from './clock';
import { looseCode } from './codes';
import { hasMfa } from './mfa';
import type { MockAccount, MockStore } from './store';

/**
 * The passkey rules of the mock (backend `apps/accounts/passkeys.py`, ADR 0056): challenges,
 * credential checks, adding and removing passkeys and the three ways to use one. They take the
 * shared store, as `pictures.ts` does. The handlers are in `handlers/passkeys.ts`.
 */

/**
 * A passkey (backend ADR 0056). `id` is the opaque id the API names it by, never the credential
 * id. `credentialId` is the credential's own id, which a passkey login finds it by. Times are in
 * seconds since the epoch.
 */
export type MockPasskey = {
	id: string;
	credentialId: string;
	name: string;
	createdAt: number;
	lastUsedAt: number | null;
};

/** What a WebAuthn challenge is for: adding a passkey, or one of the three ways to use one. */
export type WebauthnPurpose = 'add' | 'login' | 'authenticate' | 'reauthenticate';

/** Text as base64url, without padding. */
function base64url(bytes: Uint8Array): string {
	let text = '';
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The JSON a base64url text holds, or undefined. */
function base64urlJson(value: unknown): unknown {
	if (typeof value !== 'string' || !/^[\w-]*$/.test(value)) return undefined;
	try {
		return JSON.parse(atob(value.replaceAll('-', '+').replaceAll('_', '/')));
	} catch {
		return undefined;
	}
}
// The mock checks no signature: a credential passes when its id is one it stored, and its
// client data carries the challenge it issued, the page's origin and the right type.

/** A new one-time challenge for `purpose`, replacing any earlier one. */
export function issueChallenge(store: MockStore, purpose: WebauthnPurpose): string {
	const challenge = base64url(crypto.getRandomValues(new Uint8Array(32)));
	store.state.webauthnChallenge = { purpose, challenge };
	return challenge;
}

/**
 * Check a credential's client data against the challenge issued for `purpose` and the
 * page's `origin`. The challenge is used up either way, so it works once.
 */
export function checkCredential(
	store: MockStore,
	purpose: WebauthnPurpose,
	credential: unknown,
	origin: string
): string | null {
	const issued = store.state.webauthnChallenge;
	store.state.webauthnChallenge = null;
	const body =
		typeof credential === 'object' && credential !== null
			? (credential as Record<string, unknown>)
			: {};
	const response =
		typeof body.response === 'object' && body.response !== null
			? (body.response as Record<string, unknown>)
			: {};
	const client = base64urlJson(response.clientDataJSON) as Record<string, unknown> | undefined;
	const type = purpose === 'add' ? 'webauthn.create' : 'webauthn.get';
	const ok =
		issued?.purpose === purpose &&
		client?.challenge === issued.challenge &&
		client?.origin === origin &&
		client?.type === type &&
		typeof body.id === 'string' &&
		body.id !== '';
	return ok ? (body.id as string) : null;
}

/** The account and passkey holding this credential id, if any. */
export function passkeyByCredential(
	store: MockStore,
	credentialId: string
): { account: MockAccount; passkey: MockPasskey } | null {
	for (const account of store.state.accounts) {
		const passkey = account.passkeys?.find((p) => p.credentialId === credentialId);
		if (passkey) return { account, passkey };
	}
	return null;
}

/**
 * Add a passkey with a checked credential id. The first two-factor method makes recovery
 * codes. The enrolling session has passed the second factor it just set up. Null when any
 * account already holds the credential id.
 */
export function addPasskey(
	store: MockStore,
	account: MockAccount,
	name: string,
	credentialId: string
): { passkey: MockPasskey; recoveryCodesGenerated: boolean } | null {
	if (passkeyByCredential(store, credentialId)) return null;
	const passkey: MockPasskey = {
		id: `pk${store.nextCounter().toString(16).padStart(30, '0')}`,
		credentialId,
		name,
		createdAt: now(),
		lastUsedAt: null
	};
	account.passkeys = [...(account.passkeys ?? []), passkey];
	const recoveryCodesGenerated = !account.recoveryCodes;
	if (recoveryCodesGenerated) account.recoveryCodes = store.newRecoveryCodes();
	if (store.state.session) store.state.session.mfaAt = now();
	return { passkey, recoveryCodesGenerated };
}

/**
 * Remove passkeys by their ids. `unknown` for an id not on the account's list (nothing
 * changes), `last_mfa_admin` when it would leave the last admin with two-factor of an
 * organizer without any method (backend `_check_method_removal`). The recovery codes go
 * with the last method.
 */
export function removePasskeys(
	store: MockStore,
	account: MockAccount,
	ids: string[]
): 'ok' | 'unknown' | 'last_mfa_admin' {
	const own = account.passkeys ?? [];
	if (ids.some((id) => !own.some((p) => p.id === id))) return 'unknown';
	const left = own.filter((p) => !ids.includes(p.id));
	if (!account.totp && left.length === 0 && lastMfaAdmin(store, account)) {
		return 'last_mfa_admin';
	}
	account.passkeys = left;
	if (!hasMfa(account)) delete account.recoveryCodes;
	return 'ok';
}

/** Is the account an admin of an organizer with no other active admin with two-factor? */
export function lastMfaAdmin(store: MockStore, account: MockAccount): boolean {
	const admins = (account.organizers ?? []).filter((m) => m.role === 'admin');
	return admins.some(
		(mine) =>
			!store.state.accounts.some(
				(other) =>
					other !== account &&
					other.active &&
					hasMfa(other) &&
					(other.organizers ?? []).some(
						(m) => m.role === 'admin' && looseCode(m.organizer) === looseCode(mine.organizer)
					)
			)
	);
}

/** A passkey login. `unverified` waits on the email link, as a password login does. */
export function loginWithPasskey(
	store: MockStore,
	credentialId: string
): 'ok' | 'unknown' | 'unverified' {
	const found = passkeyByCredential(store, credentialId);
	if (!found || !found.account.active) return 'unknown';
	const { account, passkey } = found;
	if (!account.verified) {
		store.state.pendingEmail = account.email;
		store.sendMail('verify_email', account.email);
		return 'unverified';
	}
	passkey.lastUsedAt = now();
	store.state.pendingEmail = null;
	store.state.session = {
		email: account.email,
		at: now(),
		stage: null,
		mfaAt: now(),
		reauthAt: null,
		id: `mock-session-${store.nextCounter().toString(16).padStart(16, '0')}`
	};
	return 'ok';
}

/** Is this credential id one of the account's passkeys? Marks it used. */
export function usePasskey(account: MockAccount, credentialId: string): boolean {
	const passkey = account.passkeys?.find((p) => p.credentialId === credentialId);
	if (!passkey) return false;
	passkey.lastUsedAt = now();
	return true;
}

/** Finish a login at the two-factor step with a passkey. */
export function completeMfaWithPasskey(store: MockStore, credentialId: string): boolean {
	const account = store.pendingMfaAccount();
	const session = store.state.session;
	if (!account || !session || !usePasskey(account, credentialId)) return false;
	session.stage = null;
	session.mfaAt = now();
	return true;
}

/** `auth/webauthn/reauthenticate`: it also passes two-factor for this session. */
export function reauthenticateWithPasskey(store: MockStore, credentialId: string): boolean {
	const account = store.currentAccount();
	const session = store.state.session;
	if (!account || !session || !usePasskey(account, credentialId)) return false;
	session.reauthAt = now();
	session.reauthMethod = 'mfa';
	session.mfaAt = now();
	return true;
}
