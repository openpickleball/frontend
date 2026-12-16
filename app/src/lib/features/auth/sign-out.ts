/**
 * Signing out: the listeners that clean up first, the warning before it, and the call.
 */
import { allauthParams, api as appApi, type ApiOption } from '#lib/api/index.js';
import { session } from './session.svelte.js';
import { settle } from './allauth-call.js';
import { stateOf } from './session-read.js';

const signOutListeners = new Set<(email: string | null) => void>();

/**
 * Run `listener` when the player signs out on purpose or deletes their account (not when a
 * session expires), before the session ends, with the account's email. Other features use it to
 * delete what they keep on this device. A throwing listener never stops the sign out. Returns a
 * function that removes it.
 */
export function onSignOut(listener: (email: string | null) => void): () => void {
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

/** Tell every `onSignOut` listener, before the session changes. */
export function runSignOutListeners(email: string | null): void {
	for (const listener of signOutListeners) {
		try {
			listener(email);
		} catch {
			// Cleaning up must never keep a player signed in.
		}
	}
}

/** Sign out. The backend answers 401, which is the signed-out session. */
export async function logout({ api = appApi }: ApiOption = {}): Promise<void> {
	runSignOutListeners(session.email);
	try {
		const result = await settle(
			api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams })
		);
		stateOf(result);
	} finally {
		// Even if the call failed, this device should not look signed in.
		session.apply({ status: 'signed_out' });
	}
}
