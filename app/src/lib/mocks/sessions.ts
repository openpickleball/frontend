import type { MockAccount, MockSessionOut, MockStore } from './store';

/**
 * The session list and the sign-out of the mock (backend ADR 0047 and 0081): `GET` and
 * `DELETE auth/sessions`, the delete-account attempt limit and logging out. They take the shared
 * store and read and write the session through `store.state`, so a reset reaches them.
 * `store.sessionsOf`, `store.endSessions`, `store.deleteAttemptThrottled` and `store.logout`
 * delegate here, so no handler, test or e2e helper changed. The login is in `accounts.ts`. The handlers are in `handlers/allauth.ts`.
 */

/** The id a session saved before session ids existed gets. */
const LEGACY_SESSION_ID = 'mock-session-current';

/** The current session's IP address in the list: a documentation address (RFC 5737). */
export const MOCK_CURRENT_IP = '192.0.2.10';

/** `DELETE accounts/me` attempts a session may make before it is throttled (a 429). */
export const DELETE_ACCOUNT_ATTEMPTS = 5;

/**
 * `GET auth/sessions`: the account's sessions, this one first, as the backend lists them.
 * `userAgent` is this request's, which the backend stored at login.
 */
export function sessionsOf(
	store: MockStore,
	account: MockAccount,
	userAgent: string
): MockSessionOut[] {
	const state = store.state;
	const session = state.session;
	const current: MockSessionOut[] = session
		? [
				{
					id: session.id ?? LEGACY_SESSION_ID,
					user_agent: userAgent,
					ip: MOCK_CURRENT_IP,
					created_at: Math.floor(session.at),
					is_current: true
				}
			]
		: [];
	const others = (state.otherSessions ?? [])
		.filter((other) => other.email === account.email)
		.map((other) => ({
			id: other.id,
			user_agent: other.userAgent,
			ip: other.ip,
			created_at: other.createdAt,
			is_current: false
		}));
	return [...current, ...others];
}

/**
 * `DELETE auth/sessions`: end the sessions named by `ids`. An empty list, a value that is
 * not a string, or an id that is not one of the account's sessions refuses the whole
 * request and ends nothing (`invalid`). Ending this session signs it out (`signed_out`).
 */
export function endSessions(
	store: MockStore,
	account: MockAccount,
	ids: unknown
): 'invalid' | 'signed_out' | 'ok' {
	const state = store.state;
	if (!Array.isArray(ids) || ids.length === 0) return 'invalid';
	if (!ids.every((id): id is string => typeof id === 'string')) return 'invalid';
	const known = new Set(store.sessionsOf(account, '').map((row) => row.id));
	if (!ids.every((id) => known.has(id))) return 'invalid';
	const ending = new Set(ids);
	state.otherSessions = (state.otherSessions ?? []).filter(
		(other) => other.email !== account.email || !ending.has(other.id)
	);
	const currentId = state.session?.id ?? LEGACY_SESSION_ID;
	if (ending.has(currentId)) {
		store.logout();
		return 'signed_out';
	}
	return 'ok';
}

/**
 * Count a `DELETE accounts/me` attempt of this session and say whether it is over the limit.
 * Every attempt counts, refused ones too, as a rate limit would.
 */
export function deleteAttemptThrottled(store: MockStore): boolean {
	const session = store.state.session;
	if (!session) return false;
	session.deleteAttempts = (session.deleteAttempts ?? 0) + 1;
	return session.deleteAttempts > DELETE_ACCOUNT_ATTEMPTS;
}

/** Logging out flushes the session: the hold goes, the refusal flag stays (ADR 0017). */
export function logout(store: MockStore): void {
	const state = store.state;
	state.session = null;
	state.pendingEmail = null;
	state.webauthnChallenge = null;
	state.signupHold = null;
	state.providerSignup = null;
}
