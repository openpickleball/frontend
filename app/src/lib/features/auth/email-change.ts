/**
 * Verify an email, and change the login email.
 */
import { allauthParams, api as appApi, type ApiOption } from '#lib/api/index.js';
import { fail, settle } from './allauth-call.js';
import { refreshSession } from './session-read.js';

/**
 * Verify an email with the key from the link. Resolves when it is verified: `signed_out` when
 * nobody is signed in here (verifying does not sign anyone in), `signed_in` when this browser
 * has the account's session, which is a new login address confirmed (the backend answers 200, and
 * the session is read again so `session.email` is the new address). An unknown, used or expired
 * key is an `AppError` with code `invalid_or_expired_key`.
 */
export async function verifyEmail(
	key: string,
	{ api = appApi }: ApiOption = {}
): Promise<'signed_in' | 'signed_out'> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/email/verify', {
			params: allauthParams,
			body: { key }
		})
	);
	// 401 is the answer for a signed-out browser: confirmed, still signed out.
	if (result.response.status !== 401 && result.response.status !== 200) fail(result);
	// A sign-up in this browser may have been waiting on this link.
	await refreshSession({ api }).catch(() => undefined);
	return result.response.status === 200 ? 'signed_in' : 'signed_out';
}

/** The new login address waiting for its link, or null (`GET account/email`). */
export async function fetchPendingEmail({ api = appApi }: ApiOption = {}): Promise<string | null> {
	const result = await settle(
		api.allauth.GET('/_allauth/{client}/v1/account/email', { params: allauthParams })
	);
	if (result.response.status !== 200) fail(result);
	return pendingEmailOf(result.data);
}

/** The pending address in an email list: unverified and not the login. */
function pendingEmailOf(data: unknown): string | null {
	const list = (data as { data?: { email?: unknown; primary?: unknown; verified?: unknown }[] })
		?.data;
	const pending = Array.isArray(list) ? list.find((a) => !a.verified && !a.primary) : undefined;
	return typeof pending?.email === 'string' ? pending.email : null;
}

/**
 * Start a change of login email (`POST account/email`): the backend sends a link to `email`, and
 * the login stays as it is until the link is opened. Resolves to the pending address. A bad
 * address, or one this account already has, is an `AppError` with `fields.email`. A 401
 * is this session ended, or a request to reauthenticate (run it through `withReauth`). For an
 * account with two-factor that 401 lists the password too, but the backend then takes only a code,
 * a passkey or a recovery code (backend ADR 0105). Another account's address is accepted: the
 * backend does not say which addresses have accounts.
 */
export async function requestEmailChange(
	email: string,
	{ api = appApi }: ApiOption = {}
): Promise<string> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/account/email', {
			params: allauthParams,
			body: { email }
		})
	);
	if (result.response.status !== 200) fail(result);
	return pendingEmailOf(result.data) ?? email;
}

/**
 * Send the link for the pending address again (`PUT account/email`, which needs no
 * reauthentication). False when the backend sent none, which it answers 403.
 */
export async function resendEmailChange(
	email: string,
	{ api = appApi }: ApiOption = {}
): Promise<boolean> {
	const result = await settle(
		api.allauth.PUT('/_allauth/{client}/v1/account/email', {
			params: allauthParams,
			body: { email }
		})
	);
	if (result.response.status === 200) return true;
	if (result.response.status === 403) return false;
	return fail(result);
}

/** Cancel the pending change (`DELETE account/email`). A 401 may ask to reauthenticate. */
export async function cancelEmailChange(
	email: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.DELETE('/_allauth/{client}/v1/account/email', {
			params: allauthParams,
			body: { email }
		})
	);
	if (result.response.status !== 200) fail(result);
}
