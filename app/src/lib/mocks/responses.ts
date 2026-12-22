/**
 * Response bodies in the shapes the backend sends. Read from its source:
 *
 * - `config/api_errors.py`: the OPEN API's `ErrorResponse`, `{code, message, errors}`.
 * - `config/auth.py`: ninja's 401 and the CSRF 403 (`CSRF check Failed`).
 * - django-allauth headless (`allauth/headless/base/response.py`): `{status, data, meta}`
 *   for authentication, `{status, errors: [{code, param, message}]}` for 400.
 *
 * allauth's browser views are not CSRF exempt, so a missing token gets Django's HTML 403 page.
 */
import { HttpResponse } from 'msw';
import { CSRF_COOKIE_NAME } from '../api/csrf';
import type { OrganizerChangeResult } from './event-matches';
import { hasMfa } from './mfa';
import {
	mfaTypesOf,
	type FieldIssue,
	type MfaGuard,
	type MockAccount,
	type MockStore
} from './store';

// OPEN API (ninja)

export function ninjaError(
	status: number,
	code: string,
	message: string,
	errors: FieldIssue[] = []
): Response {
	return HttpResponse.json({ code, message, errors }, { status });
}

export const unauthorized = () => ninjaError(401, 'unauthorized', 'Authentication required.');

/** The agreements hold (backend ADR 0082): the account must accept the current versions first. */
export const agreementsRequired = () =>
	ninjaError(
		403,
		'agreements_required',
		'Accept the current Terms of Service and Privacy Policy to continue.'
	);

export const csrfFailed = () => ninjaError(403, 'forbidden', 'CSRF check Failed');

export const notFound = () => ninjaError(404, 'not_found', 'Not found.');

export const validationError = (errors: FieldIssue[]) =>
	ninjaError(422, 'validation_error', 'The request is not valid.', errors);

/** A sensitive operation without a reauthentication in the last 300 seconds. */
export const reauthenticationRequiredOpen = () =>
	ninjaError(
		403,
		'reauthentication_required',
		'Confirm your password or a two-factor code again, then retry.'
	);

export const throttled = () => ninjaError(429, 'throttled', 'Too many requests.');

/** A refusal after a day's limit, with the seconds to wait. */
export function throttledForADay(): Response {
	const refusal = throttled();
	refusal.headers.set('Retry-After', '86400');
	return refusal;
}

/** `MatchPermissionDenied`: fixed text, never which rule failed. */
export const cannotSubmit = () =>
	ninjaError(403, 'forbidden', 'You are not allowed to submit this match.');

/** `MatchStateError`. */
export const stateConflict = () =>
	ninjaError(409, 'conflict', 'This match cannot make this change in its current status.');

/**
 * `DuplicateMatchError`: names the earlier match, which the submitter played in, in the message
 * and as the item's `existing_code`. Null names none: an organizer who may not know it.
 */
export function duplicateMatch(existingCode: string | null): Response {
	const named = existingCode === null ? '' : ` as ${existingCode}`;
	const message = `This match was already submitted${named}.`;
	const item = { field: 'match', code: 'duplicate_match', message };
	return ninjaError(409, 'duplicate_match', message, [
		existingCode === null ? item : { ...item, existing_code: existingCode }
	]);
}

// allauth headless

/** Django sets the CSRF cookie on every browser view (`get_token`). */
function csrfCookie(store: MockStore): string {
	// The mocks stand in for a local backend (DEBUG on), so the cookie keeps the local name.
	return `${CSRF_COOKIE_NAME}=${store.state.csrfToken}; Path=/; SameSite=Lax`;
}

export function allauthJson(store: MockStore, status: number, body: object): Response {
	return HttpResponse.json(body, { status, headers: { 'Set-Cookie': csrfCookie(store) } });
}

/** Django's CSRF failure page: HTML, not JSON. */
export function allauthCsrfFailed(store: MockStore): Response {
	return new HttpResponse(
		'<!doctype html><html lang="en"><head><title>403 Forbidden</title></head>' +
			'<body><h1>Forbidden (403)</h1><p>CSRF verification failed. Request aborted.</p></body></html>',
		{
			status: 403,
			headers: { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': csrfCookie(store) }
		}
	);
}

export type AllauthIssue = { code: string; message: string; param?: string };

/** `ErrorResponse`: a 400 with the problems found. */
export function allauthErrors(store: MockStore, errors: AllauthIssue[]): Response {
	return allauthJson(store, 400, { status: 400, errors });
}

export const required = (param: string): AllauthIssue => ({
	code: 'required',
	message: 'This field is required.',
	param
});

export const invalidEmail = (): AllauthIssue => ({
	code: 'invalid',
	message: 'Enter a valid email address.',
	param: 'email'
});

/** A bare status body, such as the 409 `ConflictResponse`. */
export const allauthStatus = (store: MockStore, status: number) =>
	allauthJson(store, status, { status });

export function userOut(store: MockStore, email: string) {
	const has_usable_password = store.accountByEmail(email)?.password !== null;
	return { display: email, email, has_usable_password };
}

/** allauth's `_provider_data` for a provider that redirects, as Google and Facebook do. */
export function providerOut(store: MockStore, id: string) {
	const name = store.state.providers?.find((provider) => provider.id === id)?.name ?? id;
	return { id, name, flows: ['provider_redirect', 'provider_token'] };
}

/** allauth's `get_reauthentication_flows`: every way the account has, which can be none. */
export function waysToReauthenticate(account: MockAccount): string[] {
	return [
		...(account.password === null ? [] : ['reauthenticate']),
		...(hasMfa(account) ? ['mfa_reauthenticate'] : [])
	];
}

type MockFlow = { id: string; is_pending?: true; types?: string[]; provider?: object };

/**
 * The flows an unauthenticated session can start, plus the pending email verification, or the
 * pending two-factor step of a login.
 */
export function flows(store: MockStore) {
	const list: MockFlow[] = [{ id: 'login' }, { id: 'signup' }];
	if (store.state.pendingEmail) list.push({ id: 'verify_email', is_pending: true });
	const pending = store.pendingMfaAccount();
	if (pending) list.push({ id: 'mfa_authenticate', is_pending: true, types: mfaTypesOf(pending) });
	const signup = store.state.providerSignup;
	// allauth lists it only while a provider is on.
	if (signup && store.state.providers?.length) {
		const provider = providerOut(store, signup.provider);
		list.push({ id: 'provider_signup', is_pending: true, provider });
	}
	return list;
}

/** `AuthenticationResponse`: 401 with the flows, whenever nobody is signed in. */
export function unauthenticated(store: MockStore): Response {
	return allauthJson(store, 401, {
		status: 401,
		data: { flows: flows(store) },
		meta: { is_authenticated: false }
	});
}

/** The ways this session authenticated: the password, and two-factor once it passed it. */
function methods(store: MockStore, email: string, at: number) {
	const list: object[] = [{ method: 'password', at, email }];
	const mfaAt = store.state.session?.mfaAt;
	if (mfaAt != null) list.push({ method: 'mfa', at: mfaAt, type: 'totp' });
	return list;
}

/** `AuthenticatedResponse`: 200 for a signed-in session. */
export function authenticated(store: MockStore, email: string, at: number): Response {
	return allauthJson(store, 200, {
		status: 200,
		data: { user: userOut(store, email), methods: methods(store, email, at) },
		meta: { is_authenticated: true }
	});
}

/** `ReauthenticationResponse`: 401 for a signed-in session that must reauthenticate first. */
export function reauthenticationRequired(
	store: MockStore,
	email: string,
	ids: readonly string[]
): Response {
	const at = store.state.session?.at ?? 0;
	const account = store.accountByEmail(email);
	// allauth lists the types the account has.
	const types = account ? mfaTypesOf(account) : [];
	return allauthJson(store, 401, {
		status: 401,
		data: {
			flows: ids.map((id) => (id === 'mfa_reauthenticate' ? { id, types } : { id })),
			user: userOut(store, email),
			methods: methods(store, email, at)
		},
		meta: { is_authenticated: true }
	});
}

/** The answer to a two-factor management call the session may not make yet. */
export function mfaGuardRefusal(
	store: MockStore,
	guard: Exclude<MfaGuard, { ok: true }>
): Response {
	if (guard.kind === 'unauthenticated') return unauthenticated(store);
	return reauthenticationRequired(store, store.state.session?.email ?? '', guard.flows);
}

/** A credential the backend refuses (allauth's `incorrect_code`), on the `credential` field. */
export const incorrectCredential = (): AllauthIssue => ({
	code: 'incorrect_code',
	message: 'Incorrect code.',
	param: 'credential'
});

/** A wrong code, on the `code` field, as allauth words it. */
export const incorrectCode = (): AllauthIssue => ({
	code: 'incorrect_code',
	message: 'Incorrect code.',
	param: 'code'
});

/** A wrong password at reauthentication, on the `password` field. */
export const incorrectPassword = (): AllauthIssue => ({
	code: 'incorrect_password',
	message: 'Incorrect password.',
	param: 'password'
});

const STEP_UP = 'Confirm your two-factor method again, then retry.';
const STEP_UP_NO_MFA = 'Confirm your password or a two-factor code again, then retry.';

/** A two-factor step older than a few minutes: 403 `reauthentication_required`. */
export function stepUpRefusal(store: MockStore, email: string): Response {
	return ninjaError(
		403,
		'reauthentication_required',
		enrolledIn(store, email) ? STEP_UP : STEP_UP_NO_MFA
	);
}

/** The backend's `has_mfa`: an authenticator app or a passkey (ADR 0056). */
export function enrolledIn(store: MockStore, email: string): boolean {
	const account = store.accountByEmail(email);
	return account ? hasMfa(account) : false;
}

const ORGANIZER_TRIAL =
	'Your organizer is in its trial, or the match was recorded during it, so it cannot be changed here.';
const CHANGE_WINDOW_CLOSED = 'The Event ended more than 30 days ago, so its matches cannot change.';

/** The refusal of an organizer's change of an Event's match, as the backend sends it. */
export function organizerChangeRefusal(
	store: MockStore,
	result: Extract<OrganizerChangeResult, { ok: false }>,
	email: string
): Response {
	switch (result.kind) {
		case 'reauthenticate':
			return stepUpRefusal(store, email);
		case 'not_found':
			return notFound();
		case 'organizer_trial':
			return ninjaError(409, 'organizer_trial', ORGANIZER_TRIAL);
		case 'change_window_closed':
			return ninjaError(409, 'change_window_closed', CHANGE_WINDOW_CLOSED);
		case 'conflict':
			return stateConflict();
		case 'duplicate':
			return duplicateMatch(result.existing);
		case 'validation':
			return validationError(result.issues);
	}
}
