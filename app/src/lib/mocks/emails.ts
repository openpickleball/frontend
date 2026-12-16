import { normalizeEmail } from '../domain/schemas';
import { now } from './clock';
import { hasMfa } from './mfa';
import type { MockAccount, MockStore, MockToken } from './store';

/**
 * The email address rules of the mock (allauth's manage email view, `ACCOUNT_CHANGE_EMAIL`,
 * backend ADR 0081 and 0105): the rate limit, adding, resending and removing the pending new
 * address, and whether this session may add one. They take the shared store and read and write
 * through `store.state`, so a reset reaches them. `store.emailRateLimited`, `store.mayAddEmail`,
 * `store.addEmail`, `store.resendEmail`, `store.removeEmail` and `store.tokenFor` delegate here, so no handler, test
 * or e2e helper changed. The handlers are in `handlers/allauth.ts`.
 */

/**
 * May this session add an email address? It needs a recent reauthentication, and for an
 * account with two-factor the latest one must be a code or a passkey (backend ADR 0105).
 */
export function mayAddEmail(store: MockStore, account: MockAccount): boolean {
	if (!store.recentlyReauthenticated()) return false;
	return !hasMfa(account) || store.state.session?.reauthMethod === 'mfa';
}

/** Count a call and say whether it is over `manage_email`'s 10 a minute (a 429). */
export function emailRateLimited(store: MockStore): boolean {
	const state = store.state;
	const t = now();
	const calls = (state.emailCalls ?? []).filter((at) => t - at < 60);
	const limited = calls.length >= 10;
	if (!limited) calls.push(t);
	state.emailCalls = calls;
	return limited;
}

/** `POST account/email`: a new pending address, and a link sent to it. It replaces an earlier one. */
export function addEmail(store: MockStore, account: MockAccount, email: string): void {
	const state = store.state;
	const address = normalizeEmail(email);
	if (account.pendingEmail) {
		const earlier = account.pendingEmail;
		state.tokens = state.tokens.filter((t) => t.email !== earlier);
	}
	account.pendingEmail = address;
	store.sendMail('verify_email', address);
}

/** `PUT account/email`: send the link again. False when there is no such pending address. */
export function resendEmail(store: MockStore, account: MockAccount, email: string): boolean {
	if (!account.pendingEmail || account.pendingEmail !== normalizeEmail(email)) return false;
	const address = account.pendingEmail;
	store.state.tokens = store.state.tokens.filter((t) => t.email !== address);
	store.sendMail('verify_email', address);
	return true;
}

/** `DELETE account/email`: drop the pending address, which cancels the change. */
export function removeEmail(store: MockStore, account: MockAccount, email: string): boolean {
	if (!account.pendingEmail || account.pendingEmail !== normalizeEmail(email)) return false;
	const address = account.pendingEmail;
	store.state.tokens = store.state.tokens.filter((t) => t.email !== address);
	delete account.pendingEmail;
	return true;
}

/** The email key of this kind, or undefined. */
export function tokenFor(
	store: MockStore,
	key: string,
	kind: MockToken['kind']
): MockToken | undefined {
	return store.state.tokens.find((t) => t.key === key && t.kind === kind);
}
