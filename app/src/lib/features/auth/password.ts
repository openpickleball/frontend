/**
 * Password reset, and changing the password.
 */
import { allauthParams, api as appApi, toAppError, type ApiOption } from '#lib/api/index.js';
import { fail, settle } from './allauth-call.js';
import { refreshSession } from './session-read.js';
import { session } from './session.svelte.js';

/** Ask for a reset link. The answer is the same whether or not the address has an account. */
export async function requestPasswordReset(
	email: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/password/request', {
			params: allauthParams,
			body: { email }
		})
	);
	if (!result.response.ok) fail(result);
}

/**
 * Is this reset link still good? False for an unknown, used or expired key. Any other
 * failure (such as no network) throws, so the caller doesn't call a good link bad.
 */
export async function checkResetKey(
	key: string,
	{ api = appApi }: ApiOption = {}
): Promise<boolean> {
	const result = await settle(
		api.allauth.GET('/_allauth/{client}/v1/auth/password/reset', {
			params: { ...allauthParams, header: { 'X-Password-Reset-Key': key } }
		})
	);
	if (result.response.ok) return true;
	const error = toAppError(result.error, result.response);
	if (error.status === 400 && error.fields.key) return false;
	throw error;
}

/**
 * Set a new password with the key from the emailed link. Resolves when it is changed, which does
 * not sign anyone in. It ends every session of the link's account, so `signed_in` means that
 * another account is signed in in this browser, and still is. `signed_out`: nobody is now, also
 * when the link's own account was. A bad password is an `AppError` with `fields.password`; a bad
 * key has `fields.key`.
 */
export async function resetPassword(
	key: string,
	password: string,
	{ api = appApi }: ApiOption = {}
): Promise<'signed_in' | 'signed_out'> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/password/reset', {
			params: allauthParams,
			body: { key, password }
		})
	);
	// Both mean changed. The status only says whether this browser has a session now.
	if (result.response.status !== 401 && result.response.status !== 200) fail(result);
	// The reset may have ended the session here. The password is changed whatever this read says.
	await refreshSession({ api }).catch(() => undefined);
	return result.response.status === 200 ? 'signed_in' : 'signed_out';
}

/**
 * Change the signed-in player's password (`POST account/password/change`). Resolves when it is
 * changed: this session stays signed in, and the backend ends the account's other sessions
 * (ADR 0047). A wrong current password is an `AppError` with `fields.current_password`; a new
 * password the rules refuse has `fields.new_password` (and `fieldCodes`, for a breached one).
 * An account with no password gives null for the current one and gets its first password.
 * A 401 is this session ended, or a request to reauthenticate (run it through `withReauth`).
 */
export async function changePassword(
	currentPassword: string | null,
	newPassword: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const sent = session.mark();
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/account/password/change', {
			params: allauthParams,
			body: {
				...(currentPassword === null ? {} : { current_password: currentPassword }),
				new_password: newPassword
			}
		})
	);
	// The schema lists only 400 and 401. The backend answers 200 on success.
	if (result.response.status !== 200) fail(result);
	if (session.isCurrent(sent)) session.passwordless = false;
}
