/**
 * Deleting the account, and what this page remembers about a try whose answer was unclear.
 */
import {
	api as appApi,
	endsSession,
	isAppError,
	toAppError,
	type Api,
	type ApiOption
} from '#lib/api/index.js';
import { session, type AccountDeleted, type SessionState } from './session.svelte.js';
import { fail, settle } from './allauth-call.js';
import { readSession } from './session-read.js';
import { runSignOutListeners, signOutOver } from './sign-out.js';

let unsentMatchesSource: () => number = () => 0;

/**
 * Say how many matches on this device have not reached the backend, so deleting the account can
 * warn that it deletes them too. The root layout sets it once (the offline queue). Returns a
 * function that removes it.
 */
export function setUnsentMatchesSource(source: () => number): () => void {
	unsentMatchesSource = source;
	return () => {
		if (unsentMatchesSource === source) unsentMatchesSource = () => 0;
	};
}

/** How many matches on this device have not been sent. 0 when unknown. */
export function unsentMatches(): number {
	try {
		return unsentMatchesSource();
	} catch {
		return 0;
	}
}

let forgetDeleted: (email: string) => unknown = () => {};

/**
 * Say how to delete what this device keeps for a deleted account while another account is signed in
 * here, without touching that one: its unsent matches (the offline queue's `forgetEmail`). The root
 * layout sets it once. Returns a function that removes it.
 */
export function setForgetDeletedAccount(forget: (email: string) => unknown): () => void {
	forgetDeleted = forget;
	return () => {
		if (forgetDeleted === forget) forgetDeleted = () => {};
	};
}

/**
 * Delete the signed-in account (`DELETE /api/v1/accounts/me`). On 204 the backend has ended every
 * session of the account, so this ends it here too (`endDeletedAccount`) before it resolves, and
 * resolves `deleted`. No code that waits on it sees a signed-in session, so a later 401 can't make
 * it look expired. The email is read before the request is sent: a request that raced the delete
 * may get its 401 first and sign this device out, and the cleanup still needs the deleted
 * account's email.
 *
 * Some answers leave it unclear whether the backend deleted the account, so this ends it as
 * `maybe` deleted (with the email read before sending) and resolves `maybe`:
 * - No answer (a `network` error: a timeout or a dropped connection), or a 5xx `server` error
 *   (such as a proxy's 502 or 504), when this device is signed out: the session already expired
 *   or is not signed in, or else allauth says so when asked once (`readSession`, which an OPEN
 *   401 watcher never hears). Still signed in, or the check failed too: it throws the error, and
 *   this page remembers that a try for this email had an unclear answer.
 * - A 401 on the DELETE after such a try: the session ended, perhaps because that try deleted
 *   the account. The session watcher may have expired the session first; that is cleared, so
 *   sign in says the account may be gone, not that the player was signed out.
 *
 * Any other 401 is a plain expiry: the session ended on the backend (an idle timeout, or a sign
 * out elsewhere) and the backend deleted nothing. It throws the 401, nothing on this device is
 * deleted (no `onSignOut` listener runs, so the unsent matches stay), and the watcher's expiry
 * stands. The unclear try is forgotten on a 204, on the maybe end, on a 409 (a staff account,
 * which the backend never deletes), when a sign-in with that email succeeds, and once it is older
 * than `UNCLEAR_DELETE_MS`. A 429, a 403 or any other answer keeps it, since the unclear try may
 * still commit.
 *
 * A sign out can be out at the same time, though the buttons hold each other (`session.deleting`).
 * - While one is out or not confirmed, an unclear answer ends nothing, the 401 above included: only
 *   the sign out says who is signed in. It throws, and the try is remembered.
 * - A 204 wins. It waits until the sign out is over, so Sign in can't open before, and then ends
 *   the account. Nothing is left unconfirmed.
 * - An account that signed in here meanwhile is left alone (frontend#609), also once it has signed
 *   out again, even when that sign out was not confirmed. After a 204, only the deleted account's
 *   unsent matches are deleted then (`setForgetDeletedAccount`).
 *
 * Anything else is an `AppError`, such as 403 `reauthentication_required` (run it through
 * `withReauth`), 403 `mfa_required`, 409 `conflict` for a staff account, or `throttled`.
 */
export async function deleteAccount({ api = appApi }: ApiOption = {}): Promise<AccountDeleted> {
	const email = session.email;
	session.deleting = true;
	try {
		return await sendDelete(api, email);
	} finally {
		session.deleting = false;
	}
}

async function sendDelete(api: Api, email: string | null): Promise<AccountDeleted> {
	try {
		const result = await settle(api.open.DELETE('/api/v1/accounts/me'));
		const status = result.response.status;
		const stillTheirs = !session.signOutPending && !isAnotherAccount(email);
		const ended = status === 401 && endsSession(toAppError(result.error, result.response));
		if (ended && hadUnclearTry(email) && stillTheirs) return endUnclear(email);
		if (status !== 204) fail(result);
	} catch (cause) {
		if (!unclearAnswer(cause)) {
			if (isAppError(cause) && cause.status === 409) forgetUnclear(email);
		} else if (await signedOutNow(api, email)) return endUnclear(email);
		else if (email !== null) unclearDeletes.set(email, Date.now());
		throw cause;
	}
	await signOutOver();
	forgetUnclear(email);
	if (!isAnotherAccount(email)) endDeletedAccount(email);
	else if (email !== null) forgetDeletedAway(email);
	return 'deleted';
}

/**
 * How long an unclear delete try counts: 10 minutes. A slow backend commits or gives up well
 * within that, and the player who just pressed Delete tries again within it. Later, a 401 is far
 * more likely a session that ended than that old try, so it is a plain expiry again.
 */
const UNCLEAR_DELETE_MS = 10 * 60 * 1000;

/**
 * The emails whose delete try in this page had an unclear answer (no answer, or a 5xx while still
 * signed in), with the time of the latest such try. Only then does a 401 on a later try mean the
 * account may be gone.
 */
const unclearDeletes = new Map<string, number>();

/** Forget every unclear delete try. For tests (`resetBootstrap`). */
export function clearUnclearDeletes(): void {
	unclearDeletes.clear();
}

/** Did a delete try for this email have an unclear answer, within `UNCLEAR_DELETE_MS`? */
function hadUnclearTry(email: string | null): boolean {
	if (email === null) return false;
	const at = unclearDeletes.get(email);
	if (at === undefined) return false;
	if (Date.now() - at <= UNCLEAR_DELETE_MS) return true;
	unclearDeletes.delete(email);
	return false;
}

/** The next 401 for this email is a plain expiry again. */
function forgetUnclear(email: string | null): void {
	if (email !== null) unclearDeletes.delete(email);
}

/**
 * A sign-in with this email succeeded, so its account exists and no earlier try deleted it. Not
 * called for a session read (`readSession`): a read that says `signed_in` can come before a
 * slow try commits. `signedOutNow` runs its own `readSession`, which can return `signed_in`
 * that way, and that same call is about to set the memory.
 */
export function forgetUnclearOnSignIn(state: SessionState): void {
	if (state.status === 'signed_in') forgetUnclear(state.email);
}

/**
 * Did someone else sign in here, or start to, since the delete for `email` was sent? Also after they
 * signed out again: what is on screen (a sign out not confirmed, say) is theirs, not this account's.
 */
function isAnotherAccount(email: string | null): boolean {
	if (session.status !== 'signed_out' && session.email !== email) return true;
	return !session.wasLastSignedIn(email);
}

/** Delete the deleted account's unsent matches, leaving the account here alone. Never throws. */
function forgetDeletedAway(email: string): void {
	try {
		void Promise.resolve(forgetDeleted(email)).catch(() => {});
	} catch {
		// Cleaning up must never stop the delete from resolving.
	}
}

/** End the account as `maybe` deleted after an unclear answer. */
function endUnclear(email: string | null): AccountDeleted {
	forgetUnclear(email);
	endDeletedAccount(email, 'maybe');
	return 'maybe';
}

/** No answer, or a 5xx: the backend may have deleted the account anyway. */
function unclearAnswer(cause: unknown): boolean {
	if (!isAppError(cause)) return false;
	if (cause.kind === 'network') return true;
	return cause.kind === 'server' && cause.status !== null && cause.status >= 500;
}

/**
 * Is nobody signed in on this device? Yes when the session already expired or is not signed in,
 * without asking. Otherwise allauth is asked once. False when it can't tell, as while a sign out is
 * under way or not confirmed.
 */
async function signedOutNow(api: Api, email: string | null): Promise<boolean> {
	if (session.signOutPending || isAnotherAccount(email)) return false;
	if (session.expired || !session.isSignedIn) return true;
	try {
		return (await readSession({ api })).status === 'signed_out';
	} catch {
		return false;
	}
}

/**
 * The account is gone: delete what this device keeps for it (the `onSignOut` listeners, with
 * `email`, the deleted account's address), then sign out and set `session.accountDeleted` to
 * `state`. `deleteAccount` calls it with the email it read before sending, so callers don't.
 */
export function endDeletedAccount(
	email: string | null = session.email,
	state: AccountDeleted = 'deleted'
): void {
	// Nothing waits for the clean-up: the account is gone, and this never rejects.
	void runSignOutListeners(email);
	session.markDeleted(state);
}
