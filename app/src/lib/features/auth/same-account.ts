import { onDestroy, untrack } from 'svelte';
import { invalidateAll } from '$app/navigation';
import { refreshSession } from './services.js';
import { session } from './session.svelte.js';

export interface SameAccount {
	/**
	 * Is the account that was signed in at mount still the one signed in, here, and is the component
	 * still mounted? Reads only this device's state, so a late answer can check it without a call.
	 */
	current: () => boolean;
	/**
	 * Ask the backend whether the account that was signed in at mount still is. Another tab shares
	 * the cookie and can change the account, so ask before a change that must not reach another one.
	 * When it isn't (another account, or nobody), the guard or the page follows the account that is.
	 * Only an ended session is marked as ended. Throws when the backend can't say.
	 */
	stillSameAccount: () => Promise<boolean>;
}

/**
 * Ask the backend whether `email` is still the account signed in. `SameAccount.stillSameAccount`
 * is this for the account at a component's mount.
 */
export async function stillSignedInAs(email: string | null): Promise<boolean> {
	const revision = session.signOutRevision;
	const state = await refreshSession();
	// The player signed out here meanwhile, so the answer may be a dropped one. That sign out goes
	// on by itself.
	if (session.signOutPending || session.signOutRevision !== revision) return false;
	if (state.status === 'signed_in') return state.email === email;
	// The guard goes to Sign in and back. Only an ended session says that it ended. The read put
	// its answer in the store, unless another account began to sign in here meanwhile
	// (frontend#609): then the answer was dropped, and that account's session stays as it is.
	if (state.status === 'signed_out' && session.status === 'signed_out') {
		session.expire(session.mark());
	}
	void invalidateAll();
	return false;
}

/** Call while a component initializes: it captures the signed-in account and the mount. */
export function watchSameAccount(): SameAccount {
	const email = untrack(() => session.email);
	let mounted = true;
	onDestroy(() => {
		mounted = false;
	});

	return {
		current: () => mounted && session.isSignedIn && session.email === email,
		stillSameAccount: () => stillSignedInAs(email)
	};
}
