import { now } from './clock';
import { MOCK_TOTP_CODE, MOCK_TOTP_SECRET } from './fixtures';
import { hasMfa } from './mfa';
import type { MfaGuard, MockAccount, MockRecoveryCodes, MockStore } from './store';

/**
 * The two-factor and reauthentication rules of the mock (backend ADR 0056 and 0105): the login's
 * code step, reauthenticating by password or by code, the management views' guard, TOTP and
 * recovery codes. They take the shared store and read and write the session through
 * `store.state`, so a reset reaches them. The passkey rules are in `passkeys.ts`, the handlers
 * in `handlers/allauth.ts` and `handlers/passkeys.ts`.
 */

/** allauth's `ACCOUNT_REAUTHENTICATION_TIMEOUT`: a reauthentication counts for 300 seconds. */
export const REAUTHENTICATION_SECONDS = 300;

/** The account of a login waiting for its two-factor code, or undefined. */
export function pendingMfaAccount(store: MockStore): MockAccount | undefined {
	const session = store.state.session;
	if (session?.stage !== 'mfa') return undefined;
	const account = store.accountByEmail(session.email);
	return account?.active ? account : undefined;
}

/** Did this session pass two-factor (a code at login or a code reauthentication)? */
export function sessionPassedMfa(store: MockStore): boolean {
	return store.state.session?.mfaAt != null;
}

/** Did this session reauthenticate in the last 300 seconds? A login does not count. */
export function recentlyReauthenticated(store: MockStore): boolean {
	const at = store.state.session?.reauthAt;
	return at != null && now() - at <= REAUTHENTICATION_SECONDS;
}

/**
 * Is `code` the account's current code, or one of its unused recovery codes? A recovery
 * code is used up here, so it works once.
 */
export function useMfaCode(account: MockAccount, code: string): 'totp' | 'recovery_codes' | null {
	if (!hasMfa(account)) return null;
	const trimmed = code.trim();
	if (account.totp && trimmed === MOCK_TOTP_CODE) return 'totp';
	const codes = account.recoveryCodes;
	if (codes && codes.codes.includes(trimmed) && !codes.used.includes(trimmed)) {
		codes.used.push(trimmed);
		return 'recovery_codes';
	}
	return null;
}

/** Finish a login at the code step. False for a wrong code, or no login waiting. */
export function completeMfaLogin(store: MockStore, code: string): boolean {
	const account = pendingMfaAccount(store);
	const session = store.state.session;
	if (!account || !session || !useMfaCode(account, code)) return false;
	session.stage = null;
	session.mfaAt = now();
	return true;
}

/** `auth/reauthenticate`: the password, again. */
export function reauthenticate(store: MockStore, password: string): boolean {
	const account = store.currentAccount();
	const session = store.state.session;
	if (!account || !session || account.password !== password) return false;
	session.reauthAt = now();
	session.reauthMethod = 'password';
	return true;
}

/** `auth/2fa/reauthenticate`: a code. It also passes two-factor for this session. */
export function reauthenticateMfa(store: MockStore, code: string): boolean {
	const account = store.currentAccount();
	const session = store.state.session;
	if (!account || !session || !useMfaCode(account, code)) return false;
	session.reauthAt = now();
	session.reauthMethod = 'mfa';
	session.mfaAt = now();
	return true;
}

/**
 * The management views' order (backend `mfa_views.py`): signed in, then, for an account
 * with two-factor (TOTP or a passkey), a session that passed two-factor (else only the code flow), then, when
 * `recent` is set, a recent reauthentication (the password flow, and the code flow for an
 * account with two-factor). Only then is any input read.
 */
export function guardMfaChange(store: MockStore, recent: boolean): MfaGuard {
	const account = store.currentAccount();
	if (!account) return { ok: false, kind: 'unauthenticated' };
	if (hasMfa(account) && !sessionPassedMfa(store)) {
		return { ok: false, kind: 'reauthenticate', flows: ['mfa_reauthenticate'] };
	}
	if (recent && !recentlyReauthenticated(store)) {
		return {
			ok: false,
			kind: 'reauthenticate',
			flows: [
				...(account.password === null ? [] : ['reauthenticate' as const]),
				...(hasMfa(account) ? ['mfa_reauthenticate' as const] : [])
			]
		};
	}
	return { ok: true, account };
}

/** Ten new made-up recovery codes, not yet shown. */
export function newRecoveryCodes(store: MockStore): MockRecoveryCodes {
	const batch = store.nextCounter();
	const codes = Array.from(
		{ length: 10 },
		(_, i) => `r${String(batch).padStart(3, '0')}${String(i).padStart(4, '0')}`
	);
	return { codes, used: [], createdAt: now(), viewed: false };
}

/** Turn TOTP on with the current code. New recovery codes come with it. */
export function activateTotp(
	store: MockStore,
	account: MockAccount,
	code: string
): 'ok' | 'incorrect' | 'conflict' {
	if (account.totp) return 'conflict';
	if (code.trim() !== MOCK_TOTP_CODE) return 'incorrect';
	account.totp = { secret: MOCK_TOTP_SECRET, createdAt: now() };
	account.recoveryCodes = newRecoveryCodes(store);
	// The enrolling session has passed the second factor it just set up.
	if (store.state.session) store.state.session.mfaAt = now();
	return 'ok';
}

/** Turn TOTP off. The recovery codes go with it, unless a passkey keeps them. */
export function deactivateTotp(account: MockAccount): void {
	delete account.totp;
	if (!hasMfa(account)) delete account.recoveryCodes;
}

/**
 * Should the OPEN API refuse this session with 403 `mfa_required`? Yes for an account that
 * must have two-factor and has none, and for one with it whose session did not pass it.
 */
export function mfaRequiredNow(store: MockStore): boolean {
	const account = store.currentAccount();
	if (!account) return false;
	if (hasMfa(account)) return !sessionPassedMfa(store);
	return account.mfaRequired === true;
}

/** Turns two-factor on for an account, as if it had enrolled earlier. */
export function turnOnTwoFactor(store: MockStore, email: string): void {
	const account = store.accountByEmail(email);
	if (!account || account.totp) return;
	account.totp = { secret: MOCK_TOTP_SECRET, createdAt: now() };
	account.recoveryCodes = newRecoveryCodes(store);
}
