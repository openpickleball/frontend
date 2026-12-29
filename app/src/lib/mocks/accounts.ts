import { dropMemberships } from './clubs';
import { canonicalEmailSchema, normalizeEmail } from '../domain/schemas';
import { now } from './clock';
import { hasMfa } from './mfa';
import type { LoginResult, MockAccount, MockStore, SignupDetails } from './store';

/**
 * The sign-in and account rules of the mock (allauth's login, sign-up, password reset and
 * password change, and `DELETE accounts/me`, backend ADR 0017, 0047 and 0094): the failed login
 * limit, holding sign-up details, signing up, deleting an account and the password changes.
 * They take the shared store and read and write through `store.state`, so a reset reaches them.
 * `store.login`, `store.checkLogin`, `store.holdSignup`, `store.refuseSignup`, `store.signup`,
 * `store.deleteAccount`, `store.requestPasswordReset`, `store.resetPassword` and
 * `store.changePassword` delegate here, so no handler, test or e2e helper changed. The handlers
 * are in `handlers/allauth.ts`.
 */

/** allauth's `login_failed` limits for one address (backend `ACCOUNT_RATE_LIMITS`). */
const LOGIN_FAILED_LIMITS: readonly { count: number; seconds: number }[] = [
	{ count: 5, seconds: 5 * 60 },
	{ count: 20, seconds: 60 * 60 }
];

/**
 * allauth's login: the address must be canonical, the password must match, and the address
 * verified. Before any of that, the address's failed login limit: allauth consumes one try,
 * refuses when over the limit (`locked`), and rolls the try back when the login succeeds.
 */
export function login(store: MockStore, email: string, password: string): LoginResult {
	const state = store.state;
	// The canonical address, the one the account lookup uses, so spaces or case do not
	// start a second count.
	const canonical = canonicalEmailSchema.safeParse(email);
	const key = canonical.success ? canonical.data : email.trim().toLowerCase();
	const failures = (state.loginFailures ??= {});
	const at = now();
	const recent = (failures[key] ?? []).filter((t) => at - t < 60 * 60);
	const locked = LOGIN_FAILED_LIMITS.some(
		(limit) => recent.filter((t) => at - t < limit.seconds).length >= limit.count
	);
	failures[key] = recent;
	if (locked) return 'locked';
	const result = store.checkLogin(email, password);
	if (result === 'mismatch') failures[key].push(at);
	return result;
}

/** The login itself, once the failed login limit let it through. */
export function checkLogin(store: MockStore, email: string, password: string): LoginResult {
	const state = store.state;
	const canonical = canonicalEmailSchema.safeParse(email);
	const account = canonical.success ? store.accountByEmail(canonical.data) : undefined;
	if (!account || !account.active || account.password !== password) return 'mismatch';
	if (!account.verified) {
		state.pendingEmail = account.email;
		store.sendMail('verify_email', account.email);
		return 'unverified';
	}
	return startLogin(store, account);
}

/**
 * Sign a verified account in, with the password or a provider. It ends any sign-up with a provider
 * that was waiting in this browser session.
 */
export function startLogin(store: MockStore, account: MockAccount): 'mfa' | 'ok' {
	const state = store.state;
	state.pendingEmail = null;
	state.providerSignup = null;
	// An account with two-factor stops at the code step: nobody is signed in yet.
	const stage = hasMfa(account) ? 'mfa' : null;
	state.session = {
		email: account.email,
		at: now(),
		stage,
		mfaAt: null,
		reauthAt: null,
		id: `mock-session-${store.nextCounter().toString(16).padStart(16, '0')}`
	};
	return stage ? 'mfa' : 'ok';
}

/**
 * `DELETE accounts/me`: the account goes, its session ends and its organizer memberships, club roles
 * and the clubs its player joined go with it. Its player stays, unlinked, so others see "Deleted player", and the same
 * address can sign up again.
 */
export function deleteAccount(store: MockStore, email: string): void {
	const state = store.state;
	state.accounts = state.accounts.filter((a) => a.email !== email);
	for (const player of state.players) {
		if (player.accountEmail !== email) continue;
		player.accountEmail = null;
		dropMemberships(store, player);
	}
	state.tokens = state.tokens.filter((t) => t.email !== email);
	state.outbox = state.outbox.filter((m) => m.to !== email);
	state.dataExports = (state.dataExports ?? []).filter((e) => e.email !== email);
	state.otherSessions = (state.otherSessions ?? []).filter((o) => o.email !== email);
	state.notifications = (state.notifications ?? []).filter((n) => n.email !== email);
	state.linkedApps = (state.linkedApps ?? []).filter((row) => row.email !== email);
	state.organizerInvites = (state.organizerInvites ?? []).filter(
		(invite) => invite.invitedBy !== email
	);
	state.clubInvites = (state.clubInvites ?? []).filter((invite) => invite.invitedBy !== email);
	if (state.session?.email === email) state.session = null;
	if (state.pendingEmail === email) state.pendingEmail = null;
	if (state.signupHold?.email === email) state.signupHold = null;
}

/** Hold sign-up details for `email`, or bound to no account when `email` is null. */
export function holdSignup(store: MockStore, email: string | null, details: SignupDetails): void {
	store.state.signupHold = { email, ...details };
}

/**
 * The backend's age refusal, the first and each later one: the session is refused from now on, and
 * the hold and a provider sign-up that waits both go.
 */
export function refuseSignup(store: MockStore): void {
	store.state.signupRefused = true;
	store.state.signupHold = null;
	store.state.providerSignup = null;
}

/**
 * allauth's sign-up with `ACCOUNT_PREVENT_ENUMERATION`: a taken address gets the same
 * answer as a new one, and its owner is mailed that an account exists. The details are
 * held for the new account. A taken address holds them bound to no account, unless the
 * session already holds details for that address (a repeated sign-up): those are kept,
 * as the backend's `_is_held_for_login` does.
 *
 * A sign-up with a provider has no password. When the provider `verified` its address, there is
 * nothing to email and nothing to wait for.
 */
export function signup(
	store: MockStore,
	email: string,
	password: string | null,
	details?: SignupDetails,
	verified = false
): void {
	const state = store.state;
	const normalized = normalizeEmail(email);
	if (store.accountByEmail(normalized)) {
		store.sendMail('account_exists', normalized);
		if (details && state.signupHold?.email !== normalized) store.holdSignup(null, details);
	} else {
		const passwordStamp = store.nextCounter();
		state.accounts.push({
			email: normalized,
			password,
			passwordStamp,
			verified,
			active: true,
			...(details
				? {
						signupDetails: {
							...details,
							passwordStamp,
							createdAt: new Date(now() * 1000).toISOString()
						}
					}
				: {})
		});
		if (verified) return;
		store.sendMail('verify_email', normalized);
		if (details) store.holdSignup(normalized, details);
	}
	state.pendingEmail = normalized;
}

export function requestPasswordReset(store: MockStore, email: string): void {
	const canonical = canonicalEmailSchema.safeParse(email);
	if (!canonical.success) return;
	const account = store.accountByEmail(canonical.data);
	if (account?.active) store.sendMail('reset_password', account.email);
}

/** Set a new password with a reset key. The key works once. */
export function resetPassword(store: MockStore, key: string, password: string): boolean {
	const state = store.state;
	const token = store.tokenFor(key, 'reset_password');
	const account = token ? store.accountByEmail(token.email) : undefined;
	if (!token || !account) return false;
	account.password = password;
	account.passwordStamp = store.nextCounter();
	// allauth clears the address's failed logins on a reset (`_delete_login_attempts_cached_email`).
	if (state.loginFailures) delete state.loginFailures[account.email.toLowerCase()];
	// Proving the mailbox is enough to count the address as verified.
	account.verified = true;
	// It disconnects every provider account (backend ADR 0151).
	if (account.providers) account.providers = [];
	state.tokens = state.tokens.filter((t) => t.key !== key);
	// A reset ends every session of the account (backend ADR 0047).
	state.otherSessions = (state.otherSessions ?? []).filter((o) => o.email !== account.email);
	if (state.session?.email === account.email) store.logout();
	return true;
}

/**
 * `account/password/change` for the signed-in account, once the handler has checked the
 * passwords: the new one is stored, and every other session of the account ends, as the
 * backend's `ChangePasswordView` does (ADR 0047). This session stays signed in.
 */
export function changePassword(store: MockStore, account: MockAccount, password: string): void {
	account.password = password;
	account.passwordStamp = store.nextCounter();
	store.state.otherSessions = (store.state.otherSessions ?? []).filter(
		(o) => o.email !== account.email
	);
}
