/**
 * Before each change, ask the backend whose session this browser has.
 */
import { accountChanged, allauthParams, api as appApi, type ApiOption } from '#lib/api/index.js';
import { settle } from './allauth-call.js';
import { session } from './session.svelte.js';
import { applyState, stateOf } from './session-read.js';

/**
 * Tabs share the session cookie, but each one remembers by itself who is signed in. So a tab left
 * open for one player would act as another who signed in in another tab. This asks who is signed in
 * right before every change (`api.beforeChange`). For another account nothing is sent: the call
 * rejects with `ACCOUNT_CHANGED`, this tab follows that account, and `onOther` gets its address, once.
 *
 * When the backend can't say, nothing is sent either, and the call rejects with that failure. An
 * ended session is left to the change's own 401, which every caller handles already. Nothing is asked
 * while nobody is signed in here or a sign out is under way.
 *
 * Another account can still sign in between the answer and the change. Only the backend can close
 * that gap. Returns a function that stops checking.
 */
export function watchAccountBeforeChanges(
	onOther: (email: string) => void,
	{ api = appApi }: ApiOption = {}
): () => void {
	return api.beforeChange(() => {
		if (!session.isSignedIn || session.signOutPending) return null;
		const { email } = session;
		return async () => {
			const state = stateOf(
				await settle(
					api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams })
				)
			);
			if (state.status !== 'signed_in' || state.email === email) return;
			// Not when this tab follows an account already, or a sign out decides who is signed in.
			if (session.isSignedIn && session.email === email && !session.signOutPending) {
				applyState(state, { api });
				onOther(state.email);
			}
			throw accountChanged();
		};
	});
}
