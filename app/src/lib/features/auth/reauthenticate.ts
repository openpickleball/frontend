/**
 * Confirm it is the player, for a call that needs a recent reauthentication.
 */
import { allauthParams, api as appApi, type ApiOption } from '#lib/api/index.js';
import { fail, settle } from './allauth-call.js';
import { loadAccountState } from './account-state.js';

/**
 * Confirm it is the player with the password, for a call that needs a recent reauthentication.
 * A wrong password is an `AppError` with a message on `fields.password`.
 */
export async function reauthenticate(
	password: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
			params: allauthParams,
			body: { password }
		})
	);
	if (!result.response.ok) fail(result);
}

/**
 * Confirm it is the player with a two-factor code (from the app, or a recovery code). It also
 * counts as passing two-factor for this session. A wrong code is an `AppError` with a message on
 * `fields.code`.
 */
export async function reauthenticateMfa(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code }
		})
	);
	if (!result.response.ok) fail(result);
	// The session passed two-factor now, so calls the API refused before may answer: read again.
	void loadAccountState({ api });
}
