/**
 * Sign in and sign up with a password, and the sign-up checks.
 */
import {
	allauthParams,
	api as appApi,
	type AllauthComponents,
	type ApiOption
} from '#lib/api/index.js';
import { session, type SessionState } from './session.svelte.js';
import { fail, settle, type Settled } from './allauth-call.js';
import { applyState, readSession, stateOf } from './session-read.js';
import { forgetUnclearOnSignIn } from './delete-account.js';

export type Credentials = { email: string; password: string };

/**
 * What sign-up sends, taken from the generated allauth schema: the credentials, the birth month
 * and year (no day, ADR 0017), the gender, the names, an optional city and region, an optional
 * estimated rating, and the two agreements. The backend checks all of it.
 */
export type SignupDetails = AllauthComponents['schemas']['Signup'];

/** What the age check sends: only the birth year and month. */
export type SignupAge = { birth_year: number; birth_month: number };

/** If the backend says we are already signed in (409), take its word for it. */
export async function alreadySignedIn(result: Settled, options: ApiOption): Promise<SessionState> {
	if (result.response.status !== 409) fail(result);
	const state = await readSession(options);
	return state.status === 'dropped' ? fail(result) : state;
}

/**
 * Sign in. Resolves to `signed_in`, `pending_verification` when the email isn't
 * confirmed yet (the backend also sends a new link then, at most once every 3 minutes per
 * address), or `pending_mfa` when the account has two-factor and a code comes next. A wrong
 * password is an `AppError` with code `email_password_mismatch`.
 */
export async function login(
	{ email, password }: Credentials,
	{ api = appApi }: ApiOption = {}
): Promise<SessionState> {
	// A new attempt: the reason the last code step ended no longer applies, even if this one fails.
	session.mfaTimedOut = false;
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email, password }
		})
	);
	const state =
		result.response.status === 409 ? await alreadySignedIn(result, { api }) : stateOf(result);
	if (state.status === 'signed_out') fail(result);
	applyState(state, { api }, email);
	forgetUnclearOnSignIn(state);
	offerPasskey(state);
	return state;
}

/**
 * After a sign-in with the password (alone, or with a code or passkey at the two-factor stage),
 * the app may offer to add a passkey. The offer shows only once the account is known to have
 * none (`PasskeyOffer`). A sign-in with a passkey never sets it.
 */
export function offerPasskey(state: SessionState): void {
	if (state.status === 'signed_in') session.passkeyOffer = true;
}

/**
 * Create an account. Resolves to `pending_verification`: the backend answers the same
 * for a new address and for one that already has an account, and so do we. An age the
 * backend refuses is an `AppError` with code `signup_refused` and no field.
 */
export async function signup(
	details: SignupDetails,
	{ api = appApi }: ApiOption = {}
): Promise<SessionState> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/signup', {
			params: allauthParams,
			body: details
		})
	);
	const state =
		result.response.status === 409 ? await alreadySignedIn(result, { api }) : stateOf(result);
	if (state.status === 'signed_out') fail(result);
	session.apply(state, details.email);
	forgetUnclearOnSignIn(state);
	return state;
}

/**
 * Check the birth month and year before asking for anything else. Resolves when the backend
 * accepts them. An age it refuses is an `AppError` with code `signup_refused` and no field,
 * and the backend then refuses every later sign-up in this session the same way. A missing
 * or malformed value carries `fields`. It never changes the session store.
 */
export async function checkSignupAge(
	{ birth_year, birth_month }: SignupAge,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/signup/age-check', {
			params: allauthParams,
			body: { birth_year, birth_month }
		})
	);
	if (result.response.status !== 200) fail(result);
}

/**
 * Check a new password with the backend's password rules before the rest of sign-up. Resolves
 * when it passes. A password the rules refuse is an `AppError` with a message on `fields.password`.
 * Nothing is stored and no email is sent: sign-up checks the password again.
 */
export async function checkSignupPassword(
	{ email, password }: Credentials,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/signup/password-check', {
			params: allauthParams,
			body: { email, password }
		})
	);
	if (result.response.status !== 200) fail(result);
}
