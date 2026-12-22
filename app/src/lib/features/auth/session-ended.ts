import { invalidateAll } from '$app/navigation';
import { endsSession, toAppError } from '#lib/api/index.js';
import { session, type AccountMark } from './session.svelte.js';

/**
 * Is this failure a session that ended, here or from another device? Then mark this device signed
 * out and run the guard again, which sends the player to sign in and back. allauth's answers don't
 * reach `watchSessionExpiry`, which watches the OPEN API. A 401 that asks to reauthenticate is not
 * one, and neither is one that says there is no way to.
 *
 * `sent` is the session's mark from when the call was sent: an answer for an account that has left
 * since changes nothing for whoever is signed in now (frontend#609).
 */
export function endedHere(
	cause: unknown,
	sent: AccountMark,
	refresh: () => Promise<void> = invalidateAll
): boolean {
	if (!endsSession(toAppError(cause))) return false;
	if (!session.isCurrent(sent)) return true;
	if (session.isSignedIn) session.expire(sent);
	void refresh();
	return true;
}
