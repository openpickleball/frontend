/**
 * Watch the API for a session that ended, and for a 403 `mfa_required`.
 */
import { api as appApi, type ApiOption } from '#lib/api/index.js';
import { session } from './session.svelte.js';
import { accountStateRead, checkMfaEnrolled } from './account-state.js';

/**
 * Notice when the session ends while the app is open (it expired, or the player signed out on
 * another tab or device): the first 401 from the API marks this device signed out, then calls
 * `onExpired` once so the caller can send the player to sign in. A 401 while already signed
 * out, or during a sign out, changes nothing. Returns a function that stops watching.
 */
export function watchSessionExpiry(
	onExpired: () => void,
	{ api = appApi }: ApiOption = {}
): () => void {
	return api.onUnauthenticated(() => {
		if (!session.isSignedIn || session.signingOut) return;
		session.expire();
		onExpired();
	});
}

/**
 * Notice every 403 `mfa_required` from the API, so one place can explain it. `notify` gets
 * whether the account has two-factor: then this session only has to confirm with a code;
 * otherwise two-factor needs setting up. Returns a function that stops watching.
 */
export function watchMfaRequired(
	notify: (enrolled: boolean) => void,
	{ api = appApi }: ApiOption = {}
): () => void {
	return api.onMfaRequired(() => {
		// The refusal belongs to the account signed in now. Any later account is not told about it.
		const email = session.isSignedIn ? session.email : null;
		if (!email) return;
		const same = () => session.isSignedIn && session.email === email;
		// Right after a sign-in two-factor may still be loading: wait for it, so an account that
		// has it is offered the code and not told to set it up.
		const loading = accountStateRead() ?? Promise.resolve();
		void loading.then(async () => {
			if (!same()) return;
			// The cached answer may be old: two-factor turned on from another device is the usual
			// way a session meets this refusal. Unless it already says on, ask again.
			if (session.mfaEnrolled !== true) {
				await checkMfaEnrolled({ api });
				if (!same()) return;
			}
			notify(session.mfaEnrolled === true);
		});
	});
}
