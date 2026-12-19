/**
 * Signing out: the listeners that clean up first, the warning before it, and the call.
 */
import { allauthParams, api as appApi, type ApiOption } from '#lib/api/index.js';
import { session } from './session.svelte.js';
import { fail, settle } from './allauth-call.js';
import { stateOf } from './session-read.js';

/** What cleans up on a sign out. A promise it returns is waited for, any other value is ignored. */
type SignOutListener = (email: string | null) => unknown;

const signOutListeners = new Set<SignOutListener>();

/** How long a sign out waits for the clean-up. A browser that never answers must not hold it. */
const CLEAN_UP_MS = 3000;

/**
 * Run `listener` when the player signs out on purpose or deletes their account (not when a
 * session expires), before the session ends, with the account's email. Other features use it to
 * delete what they keep on this device. Return a promise for work that takes time: a sign out waits
 * for it, up to 3 seconds, before the player looks signed out. A listener that throws, rejects or
 * hangs never stops the sign out. Returns a function that removes it.
 */
export function onSignOut(listener: SignOutListener): () => void {
	signOutListeners.add(listener);
	return () => void signOutListeners.delete(listener);
}

let signOutWarningSource: () => string | null = () => null;

/**
 * Say what signing out would delete, so every Sign out button can ask first. `source` returns the
 * warning, or null when there is nothing to warn about. The root layout sets it once (the offline
 * queue's unsent matches). Returns a function that removes it.
 */
export function setSignOutWarning(source: () => string | null): () => void {
	signOutWarningSource = source;
	return () => {
		if (signOutWarningSource === source) signOutWarningSource = () => null;
	};
}

/** The warning to show before signing out, or null to sign out at once. */
export function signOutWarning(): string | null {
	try {
		return signOutWarningSource();
	} catch {
		return null;
	}
}

/**
 * Tell every `onSignOut` listener, before the session changes. All of them are called before this
 * returns. The promise settles once their work ended, or after 3 seconds, and never rejects.
 */
export function runSignOutListeners(email: string | null): Promise<void> {
	const work: unknown[] = [];
	for (const listener of signOutListeners) {
		try {
			work.push(listener(email));
		} catch {
			// Cleaning up must never keep a player signed in.
		}
	}
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, CLEAN_UP_MS);
		void Promise.allSettled(work).then(() => {
			clearTimeout(timer);
			resolve();
		});
	});
}

let underWay: Promise<void> | null = null;

/**
 * Sign out. The player can start it in several places, so a call while one is out joins it: there is
 * one request and one clean-up, and nothing is left over that could reach the next account. Buttons
 * use `signOut` (`sign-out-flow.svelte.ts`), which also goes on to the next page.
 *
 * The backend answers 401, which is the signed-out session, and nothing else confirms it:
 * the session cookie is HttpOnly, so this device can't end the session itself. After any other
 * answer, or none, this device forgets the account, `session.signOutUnconfirmed` says so, and this
 * throws. Either way it first waits for the clean-up on this device (`onSignOut`). Until then
 * `session.signingOut` is true, and no other answer ends or changes the session.
 */
export function logout(options: ApiOption = {}): Promise<void> {
	underWay ??= endSession(options).finally(() => (underWay = null));
	return underWay;
}

/** Settles once no sign out is out, at once when there is none. Never rejects. */
export async function signOutOver(): Promise<void> {
	await underWay?.catch(() => {});
}

async function endSession({ api = appApi }: ApiOption): Promise<void> {
	session.beginSignOut();
	try {
		const cleanedUp = runSignOutListeners(session.email);
		try {
			const result = await settle(
				api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams })
			);
			if (stateOf(result).status !== 'signed_out') fail(result);
		} catch (cause) {
			await cleanedUp;
			session.markSignOutUnconfirmed();
			throw cause;
		}
		await cleanedUp;
		session.apply({ status: 'signed_out' });
	} finally {
		// Whatever threw: this must not stay on for the life of the tab.
		session.endSignOut();
	}
}
