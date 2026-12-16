/**
 * Passkey calls: sign in, finish the two-factor stage and reauthenticate. Each gets request options, asks the browser for the passkey, then sends it.
 */
import {
	allauthParams,
	api as appApi,
	toAppError,
	type AllauthComponents,
	type Api,
	type ApiOption
} from '#lib/api/index.js';
import { session, type SessionState } from './session.svelte.js';
import { fail, settle, type Settled } from './allauth-call.js';
import { applyState, stateOf } from './session-read.js';
import { forgetUnclearOnSignIn } from './delete-account.js';
import { alreadySignedIn } from './sign-in.js';
import { stageAnswer } from './mfa-login.js';
import { loadAccountState } from './account-state.js';
import { getPasskeyCredential } from './webauthn.js';

/** The JSON request or creation options in an allauth WebAuthn answer, for the browser. */
export function passkeyOptionsOf(
	data: unknown,
	key: 'request_options' | 'creation_options'
): unknown {
	const options = (data as { data?: Record<string, unknown> } | undefined)?.data?.[key];
	const publicKey = (options as { publicKey?: unknown } | undefined)?.publicKey;
	if (typeof publicKey === 'object' && publicKey !== null) return publicKey;
	throw toAppError(new SyntaxError('The passkey options have an unexpected shape.'));
}

/** The credential JSON, as the schema names the request body. */
export type WebAuthnCredential = AllauthComponents['schemas']['WebAuthnCredential'];

type RequestOptionsPath =
	| '/_allauth/{client}/v1/auth/webauthn/login'
	| '/_allauth/{client}/v1/auth/webauthn/authenticate'
	| '/_allauth/{client}/v1/auth/webauthn/reauthenticate';

/** Get request options from `path`, then the passkey from the browser. */
async function usePasskey(api: Api, path: RequestOptionsPath): Promise<WebAuthnCredential> {
	const result = await settle(api.allauth.GET(path, { params: allauthParams }));
	if (!result.response.ok) fail(result);
	return passkeyFrom(result);
}

/** The passkey from the browser, for the request options in `result`. */
async function passkeyFrom(result: Settled): Promise<WebAuthnCredential> {
	const credential = await getPasskeyCredential(passkeyOptionsOf(result.data, 'request_options'));
	return credential as WebAuthnCredential;
}

/**
 * Sign in with a passkey alone. Resolves like `login`: `signed_in`, or `pending_verification`
 * when the email is not verified yet. A passkey the backend does not know is an `AppError` with
 * code `incorrect_code`. Never offers a passkey afterwards.
 */
export async function loginWithPasskey({ api = appApi }: ApiOption = {}): Promise<SessionState> {
	session.mfaTimedOut = false;
	const credential = await usePasskey(api, '/_allauth/{client}/v1/auth/webauthn/login');
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/login', {
			params: allauthParams,
			body: { credential }
		})
	);
	const state =
		result.response.status === 409 ? await alreadySignedIn(result, { api }) : stateOf(result);
	if (state.status === 'signed_out') fail(result);
	applyState(state, { api });
	forgetUnclearOnSignIn(state);
	return state;
}

/**
 * Finish a two-factor login with a passkey, as `authenticateMfa` does with a code. A passkey the
 * backend refuses is an `AppError` with code `incorrect_code`, and the login stays at the step.
 */
export async function authenticateWithPasskey({
	api = appApi
}: ApiOption = {}): Promise<SessionState> {
	// The options come from the stage too: once it ended they are a 401 (review C1), and the
	// browser's sheet never opens.
	const options = await settle(
		api.allauth.GET('/_allauth/{client}/v1/auth/webauthn/authenticate', { params: allauthParams })
	);
	if (!options.response.ok) return stageAnswer(options, api);
	const credential = await passkeyFrom(options);
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/authenticate', {
			params: allauthParams,
			body: { credential }
		})
	);
	return stageAnswer(result, api);
}

/**
 * Confirm it is the player with a passkey. Like a code, it also counts as passing two-factor for
 * this session. A passkey the backend refuses is an `AppError` with code `incorrect_code`.
 */
export async function reauthenticateWithPasskey({ api = appApi }: ApiOption = {}): Promise<void> {
	const credential = await usePasskey(api, '/_allauth/{client}/v1/auth/webauthn/reauthenticate');
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/reauthenticate', {
			params: allauthParams,
			body: { credential }
		})
	);
	if (!result.response.ok) fail(result);
	void loadAccountState({ api });
}
