/**
 * The two-factor stage of a login: a code, and starting over.
 */
import { allauthParams, api as appApi, type Api, type ApiOption } from '#lib/api/index.js';
import { session, type SessionState } from './session.svelte.js';
import { fail, settle, type Settled } from './allauth-call.js';
import { applyState, readSession, stateOf } from './session-read.js';
import { forgetUnclearOnSignIn } from './delete-account.js';
import { offerPasskey } from './sign-in.js';

/**
 * Finish a two-factor login with a code from the app or a recovery code. Resolves to
 * `signed_in`. A wrong code is an `AppError` with a message on `fields.code`, and the login
 * stays at the code step. When no login is waiting any more, the store takes the session as it
 * now is.
 */
export async function authenticateMfa(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<SessionState> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code }
		})
	);
	const { status } = result.response;
	if (status !== 200 && status !== 401 && status !== 409) fail(result);
	let state: SessionState;
	if (status === 409) {
		// No login is waiting: take the session as it now is.
		const read = await readSession({ api });
		if (read.status === 'dropped') return fail(result);
		state = read;
	} else {
		state = stateOf(result);
		applyState(state, { api });
	}
	forgetUnclearOnSignIn(state);
	if (state.status === 'signed_in') {
		offerPasskey(state);
		return state;
	}
	// The login's two-factor stage ran out: the sign-in page says why it is back.
	if (state.status !== 'pending_mfa') session.mfaTimedOut = true;
	return fail(result);
}

/**
 * An answer from the two-factor stage, as `authenticateMfa` takes it: 200 signs in, 401 is the
 * session as it now is (the stage is pending still, or it ended), 409 means no login is waiting.
 * A stage that ended sets `mfaTimedOut`. Anything but a sign-in throws.
 */
export async function stageAnswer(result: Settled, api: Api): Promise<SessionState> {
	const { status } = result.response;
	if (status !== 200 && status !== 401 && status !== 409) fail(result);
	let state: SessionState;
	if (status === 409) {
		const read = await readSession({ api });
		if (read.status === 'dropped') return fail(result);
		state = read;
	} else {
		state = stateOf(result);
		applyState(state, { api });
	}
	forgetUnclearOnSignIn(state);
	if (state.status === 'signed_in') {
		offerPasskey(state);
		return state;
	}
	if (state.status !== 'pending_mfa') session.mfaTimedOut = true;
	return fail(result);
}

/** "Start over" at the code step: end the waiting login, then this device is signed out. */
export async function cancelMfa({ api = appApi }: ApiOption = {}): Promise<void> {
	try {
		await settle(
			api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams })
		);
	} finally {
		session.apply({ status: 'signed_out' });
	}
}
