/**
 * The auth calls, to allauth headless (`/_allauth/browser/v1`). Each one keeps the
 * session store current and throws an `AppError` when it fails.
 *
 * How this backend behaves (checked against its source), and what that means here:
 * - Verifying an email does NOT sign the player in. `POST email/verify` answers 401.
 * - A password reset with a key does NOT sign the player in either. It also answers 401.
 * - `POST email/verify/resend` always answers 409, because verification is by link, so
 *   there is no resend call here. Signing in again with the same email sends a new link, at
 *   most once every 3 minutes per address (the backend's `confirm_email` rate limit).
 * - Signing up with an address that already has an account looks the same as a new
 *   sign-up: 401 with a pending `verify_email` flow. We never reveal which it was.
 * - A 401 that carries `flows` is session state, not an error. A pending `verify_email`
 *   flow means "check your email".
 * - Too many logins is a 429, which `toAppError` turns into kind `throttled`.
 * - A login for an account with two-factor stops after the password: 401 with a pending
 *   `mfa_authenticate` flow. That is `pending_mfa`, not signed in. `POST auth/2fa/authenticate`
 *   with a code finishes it, and the backend keeps the stage across a reload.
 * - After every change to signed in, `loadAccountState` reads the organizer memberships and
 *   whether two-factor is on. It never throws, and nothing waits for it.
 * - A passkey is a two-factor method (backend ADR 0056): it signs in alone
 *   (`auth/webauthn/login`), finishes the two-factor stage (`auth/webauthn/authenticate`) and
 *   reauthenticates (`auth/webauthn/reauthenticate`). Each GETs request options with a one-time
 *   challenge, asks the browser for the passkey, then POSTs its JSON. A cancelled passkey sheet
 *   throws the browser's `DOMException`, not an `AppError`, and changes nothing.
 */
import {
	AGREEMENTS_REQUIRED,
	allauthParams,
	api as appApi,
	isAppError,
	toAppError,
	type AllauthComponents,
	type Api,
	type ApiOption,
	type AppError
} from '#lib/api/index.js';
import {
	session,
	type AccountDeleted,
	type MfaType,
	type OrganizerMembership,
	type SessionState
} from './session.svelte.js';
import { getPasskeyCredential } from './webauthn.js';

type Settled = { data?: unknown; error?: unknown; response: Response };

/** Await a call. A rejected fetch becomes a `network` AppError. */
async function settle(call: Promise<Settled>): Promise<Settled> {
	try {
		return await call;
	} catch (cause) {
		throw toAppError(cause);
	}
}

function fail(result: Settled): never {
	throw toAppError(result.error, result.response);
}

function emailOf(data: unknown): string | null {
	const user = (data as { data?: { user?: { email?: unknown } } } | undefined)?.data?.user;
	return typeof user?.email === 'string' ? user.email : null;
}

/** What a pending two-factor step offers. A code from the app when it names nothing known. */
function mfaTypesOf(types: readonly string[] | undefined): MfaType[] {
	const known = (types ?? []).filter(
		(type): type is MfaType => type === 'totp' || type === 'recovery_codes' || type === 'webauthn'
	);
	return known.length > 0 ? known : ['totp'];
}

/** Read an allauth session answer: 200 signed in, 401 with flows, 410 no session. */
function stateOf(result: Settled): SessionState {
	const { status } = result.response;
	if (status === 200) {
		const email = emailOf(result.data);
		if (email) return { status: 'signed_in', email };
		fail(result);
	}
	if (status === 401) {
		const { flows } = toAppError(result.error, result.response);
		const mfa = flows?.find((flow) => flow.id === 'mfa_authenticate' && flow.is_pending);
		if (mfa) return { status: 'pending_mfa', types: mfaTypesOf(mfa.types) };
		const pending = flows?.some((flow) => flow.id === 'verify_email' && flow.is_pending);
		return { status: pending ? 'pending_verification' : 'signed_out' };
	}
	if (status === 410) return { status: 'signed_out' };
	return fail(result);
}

/**
 * Put the backend's answer in the store. When it signs an account in (from anything else, or
 * as another account), read that account's state too, without waiting for it.
 */
function applyState(state: SessionState, options: ApiOption, typedEmail?: string): void {
	const newlySignedIn =
		state.status === 'signed_in' && !(session.isSignedIn && session.email === state.email);
	session.apply(state, typedEmail);
	if (newlySignedIn) void loadAccountState(options);
}

/** Ask the backend who is signed in, and update the store. */
export async function refreshSession({ api = appApi }: ApiOption = {}): Promise<SessionState> {
	const state = stateOf(
		await settle(api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams }))
	);
	applyState(state, { api });
	return state;
}

/**
 * Read what the signed-in account's screens need besides the session: its organizer memberships
 * (`GET organizer/organizers`) and whether two-factor is on (`GET account/authenticators`), in
 * parallel. A failed call leaves the safe answer: no memberships, and two-factor unknown. It
 * never throws. An answer for an account that is no longer signed in is dropped.
 */
export function loadAccountState(options: ApiOption = {}): Promise<void> {
	const loading = readAccountState(options);
	accountStateLoading = loading;
	void loading.finally(() => {
		if (accountStateLoading === loading) accountStateLoading = null;
	});
	return loading;
}

/** The signed-in account's two-factor methods: an authenticator app, and how many passkeys. */
type Methods = { totp: boolean; passkeys: number };

/**
 * The signed-in account's two-factor methods, from `GET account/authenticators`, which allauth
 * answers even to a session the OPEN API refuses with `mfa_required`. Null when unknown.
 */
async function readMethods(api: Api): Promise<Methods | null> {
	try {
		const result = await settle(
			api.allauth.GET('/_allauth/{client}/v1/account/authenticators', { params: allauthParams })
		);
		if (!result.response.ok) return null;
		const list = (result.data as { data?: { type?: unknown }[] } | undefined)?.data;
		if (!Array.isArray(list)) return null;
		return {
			totp: list.some((item) => item.type === 'totp'),
			passkeys: list.filter((item) => item.type === 'webauthn').length
		};
	} catch {
		return null;
	}
}

/**
 * Keep the session's two-factor state current: `totp`, `passkeys`, and `mfaEnrolled`, which is on
 * with an authenticator app or a passkey (backend ADR 0056).
 */
export function setMfaMethods(methods: Methods): void {
	session.totp = methods.totp;
	session.passkeys = methods.passkeys;
	session.mfaEnrolled = methods.totp || methods.passkeys > 0;
	// An account with a passkey is not offered one (review C3).
	if (methods.passkeys > 0) session.passkeyOffer = false;
}

/**
 * The signed-in account's organizer memberships, once known: it waits for any read in flight
 * (sign-in starts one without waiting), and runs one when the list is still unknown or the last
 * read failed. Empty when the read fails. Call it after the session is read.
 */
export async function settledMemberships(options: ApiOption = {}): Promise<OrganizerMembership[]> {
	// A read that failed while this call waited for it is not tried again at once, so one visit
	// makes one read. The next visit tries again.
	let waited = false;
	while (accountStateLoading) {
		waited = true;
		await accountStateLoading;
	}
	const retry = session.organizersFailed && !waited;
	if (session.isSignedIn && (session.organizers === null || retry)) await loadAccountState(options);
	return session.organizers ?? [];
}

/** Counts the account state reads started, so only the newest one writes the organizer list. */
let accountReads = 0;

/**
 * A membership as a change of it answered (a rename, your own role, an accepted invite), for the
 * account signed in now. It is newer than any read that is out, so those no longer write the list.
 */
export function takeMembership(membership: OrganizerMembership): void {
	accountReads++;
	const others = (session.organizers ?? []).filter((m) => m.organizer !== membership.organizer);
	session.organizers = [...others, membership].sort((a, b) => (a.organizer < b.organizer ? -1 : 1));
}

/**
 * Keeps the memberships as they are here, whatever a read that is out answers. For a removal that
 * may be your own: the page leaves first, and then reads them again (`loadAccountState`).
 */
export function dropMembershipsRead(): void {
	accountReads++;
}

/** The account state read in flight, so a notice can wait until two-factor is known. */
let accountStateLoading: Promise<void> | null = null;

async function readAccountState({ api = appApi }: ApiOption = {}): Promise<void> {
	const email = session.isSignedIn ? session.email : null;
	if (!email) return;
	const current = () => session.isSignedIn && session.email === email;
	const revision = session.mfaRevision;
	const read = ++accountReads;
	// 'held': the agreements hold refused the read. It says nothing about the memberships.
	const organizers = (async (): Promise<OrganizerMembership[] | null | 'held'> => {
		try {
			const result = await settle(api.open.GET('/api/v1/organizer/organizers'));
			const code = (result.error as { code?: unknown } | undefined)?.code;
			if (result.response.status === 403 && code === AGREEMENTS_REQUIRED) return 'held';
			return result.response.ok && Array.isArray(result.data) ? result.data : null;
		} catch {
			return null;
		}
	})();
	const enrolled = readMethods(api);
	const [memberships, mfa] = await Promise.all([organizers, enrolled]);
	if (!current()) return;
	// Only the newest read writes the list: an older one may have been refused before the session
	// passed two-factor, and would overwrite the real memberships.
	// A failed read leaves no memberships, the safe answer, and marks them to be read again.
	// A read the agreements hold refused keeps the list the app had, so a held organizer keeps
	// the organizer area. The accept reads it again.
	if (read === accountReads) session.organizersHeld = memberships === 'held';
	if (read === accountReads && memberships !== 'held') {
		session.organizers = memberships ?? [];
		session.organizersFailed = memberships === null;
	}
	// A value set while this read waited (turning TOTP on, say) is newer: keep it.
	if (session.mfaRevision !== revision) return;
	if (mfa) setMfaMethods(mfa);
	else session.mfaEnrolled = null;
}

let booting: Promise<void> | null = null;

/**
 * Start up once: set the CSRF cookie, then read the session. Call it before anything that
 * needs the session or an unsafe request. Later calls share the first one. If the backend
 * can't be reached the session stays `unknown` (treated as signed out) and the next call
 * tries again. A later call shares the first one's client too.
 */
export function bootstrap({ api = appApi }: ApiOption = {}): Promise<void> {
	booting ??= (async () => {
		await api.initCsrf();
		try {
			await refreshSession({ api });
		} catch {
			booting = null;
		}
	})();
	return booting;
}

/** Forget that the session was read, and any unclear delete tries. For tests. */
export function resetBootstrap(): void {
	booting = null;
	unclearDeletes.clear();
}

export type Credentials = { email: string; password: string };

/**
 * What sign-up sends, taken from the generated allauth schema: the credentials, the birth month
 * and year (no day, ADR 0017), the gender, the names, an optional city and region, and the two
 * agreements. The backend checks all of it.
 */
export type SignupDetails = AllauthComponents['schemas']['Signup'];

/** What the age check sends: only the birth year and month. */
export type SignupAge = { birth_year: number; birth_month: number };

/** If the backend says we are already signed in (409), take its word for it. */
async function alreadySignedIn(result: Settled, options: ApiOption): Promise<SessionState> {
	if (result.response.status !== 409) fail(result);
	return refreshSession(options);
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
		state = await refreshSession({ api });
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
 * After a sign-in with the password (alone, or with a code or passkey at the two-factor stage),
 * the app may offer to add a passkey. The offer shows only once the account is known to have
 * none (`PasskeyOffer`). A sign-in with a passkey never sets it.
 */
function offerPasskey(state: SessionState): void {
	if (state.status === 'signed_in') session.passkeyOffer = true;
}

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
 * An answer from the two-factor stage, as `authenticateMfa` takes it: 200 signs in, 401 is the
 * session as it now is (the stage is pending still, or it ended), 409 means no login is waiting.
 * A stage that ended sets `mfaTimedOut`. Anything but a sign-in throws.
 */
async function stageAnswer(result: Settled, api: Api): Promise<SessionState> {
	const { status } = result.response;
	if (status !== 200 && status !== 401 && status !== 409) fail(result);
	let state: SessionState;
	if (status === 409) {
		state = await refreshSession({ api });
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

const signOutListeners = new Set<(email: string | null) => void>();

/**
 * Run `listener` when the player signs out on purpose or deletes their account (not when a
 * session expires), before the session ends, with the account's email. Other features use it to
 * delete what they keep on this device. A throwing listener never stops the sign out. Returns a
 * function that removes it.
 */
export function onSignOut(listener: (email: string | null) => void): () => void {
	signOutListeners.add(listener);
	return () => void signOutListeners.delete(listener);
}

let signOutWarningSource: () => string | null = () => null;

/**
 * Say what signing out would delete, so every Sign out button can ask first. `source` returns the
 * warning, or null when there is nothing to warn about. The root layout sets it once (the offline
 * queue's unsent matches). Returns a function that removes it.
 */
export function setSignOutWarning(source: () => string | null): () => void {
	signOutWarningSource = source;
	return () => {
		if (signOutWarningSource === source) signOutWarningSource = () => null;
	};
}

/** The warning to show before signing out, or null to sign out at once. */
export function signOutWarning(): string | null {
	try {
		return signOutWarningSource();
	} catch {
		return null;
	}
}

let unsentMatchesSource: () => number = () => 0;

/**
 * Say how many matches on this device have not reached the backend, so deleting the account can
 * warn that it deletes them too. The root layout sets it once (the offline queue). Returns a
 * function that removes it.
 */
export function setUnsentMatchesSource(source: () => number): () => void {
	unsentMatchesSource = source;
	return () => {
		if (unsentMatchesSource === source) unsentMatchesSource = () => 0;
	};
}

/** How many matches on this device have not been sent. 0 when unknown. */
export function unsentMatches(): number {
	try {
		return unsentMatchesSource();
	} catch {
		return 0;
	}
}

/** Tell every `onSignOut` listener, before the session changes. */
function runSignOutListeners(email: string | null): void {
	for (const listener of signOutListeners) {
		try {
			listener(email);
		} catch {
			// Cleaning up must never keep a player signed in.
		}
	}
}

/** Sign out. The backend answers 401, which is the signed-out session. */
export async function logout({ api = appApi }: ApiOption = {}): Promise<void> {
	runSignOutListeners(session.email);
	try {
		const result = await settle(
			api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams })
		);
		stateOf(result);
	} finally {
		// Even if the call failed, this device should not look signed in.
		session.apply({ status: 'signed_out' });
	}
}

/**
 * Delete the signed-in account (`DELETE /api/v1/accounts/me`). On 204 the backend has ended every
 * session of the account, so this ends it here too (`endDeletedAccount`) before it resolves, and
 * resolves `deleted`. No code that waits on it sees a signed-in session, so a later 401 can't make
 * it look expired. The email is read before the request is sent: a request that raced the delete
 * may get its 401 first and sign this device out, and the cleanup still needs the deleted
 * account's email.
 *
 * Some answers leave it unclear whether the backend deleted the account, so this ends it as
 * `maybe` deleted (with the email read before sending) and resolves `maybe`:
 * - No answer (a `network` error: a timeout or a dropped connection), or a 5xx `server` error
 *   (such as a proxy's 502 or 504), when this device is signed out: the session already expired
 *   or is not signed in, or else allauth says so when asked once (`refreshSession`, which an OPEN
 *   401 watcher never hears). Still signed in, or the check failed too: it throws the error, and
 *   this page remembers that a try for this email had an unclear answer.
 * - A 401 on the DELETE after such a try: the session ended, perhaps because that try deleted
 *   the account. The session watcher may have expired the session first; that is cleared, so
 *   sign in says the account may be gone, not that the player was signed out.
 *
 * Any other 401 is a plain expiry: the session ended on the backend (an idle timeout, or a sign
 * out elsewhere) and the backend deleted nothing. It throws the 401, nothing on this device is
 * deleted (no `onSignOut` listener runs, so the unsent matches stay), and the watcher's expiry
 * stands. The unclear try is forgotten on a 204, on the maybe end, on a 409 (a staff account,
 * which the backend never deletes), when a sign-in with that email succeeds, and once it is older
 * than `UNCLEAR_DELETE_MS`. A 429, a 403 or any other answer keeps it, since the unclear try may
 * still commit.
 *
 * Anything else is an `AppError`, such as 403 `reauthentication_required` (run it through
 * `withReauth`), 403 `mfa_required`, 409 `conflict` for a staff account, or `throttled`.
 */
export async function deleteAccount({ api = appApi }: ApiOption = {}): Promise<AccountDeleted> {
	const email = session.email;
	try {
		const result = await settle(api.open.DELETE('/api/v1/accounts/me'));
		const status = result.response.status;
		if (status === 401 && hadUnclearTry(email)) return endUnclear(email);
		if (status !== 204) fail(result);
	} catch (cause) {
		if (!unclearAnswer(cause)) {
			if (isAppError(cause) && cause.status === 409) forgetUnclear(email);
		} else if (await signedOutNow(api)) return endUnclear(email);
		else if (email !== null) unclearDeletes.set(email, Date.now());
		throw cause;
	}
	forgetUnclear(email);
	endDeletedAccount(email);
	return 'deleted';
}

/**
 * How long an unclear delete try counts: 10 minutes. A slow backend commits or gives up well
 * within that, and the player who just pressed Delete tries again within it. Later, a 401 is far
 * more likely a session that ended than that old try, so it is a plain expiry again.
 */
const UNCLEAR_DELETE_MS = 10 * 60 * 1000;

/**
 * The emails whose delete try in this page had an unclear answer (no answer, or a 5xx while still
 * signed in), with the time of the latest such try. Only then does a 401 on a later try mean the
 * account may be gone.
 */
const unclearDeletes = new Map<string, number>();

/** Did a delete try for this email have an unclear answer, within `UNCLEAR_DELETE_MS`? */
function hadUnclearTry(email: string | null): boolean {
	if (email === null) return false;
	const at = unclearDeletes.get(email);
	if (at === undefined) return false;
	if (Date.now() - at <= UNCLEAR_DELETE_MS) return true;
	unclearDeletes.delete(email);
	return false;
}

/** The next 401 for this email is a plain expiry again. */
function forgetUnclear(email: string | null): void {
	if (email !== null) unclearDeletes.delete(email);
}

/**
 * A sign-in with this email succeeded, so its account exists and no earlier try deleted it. Not
 * called for a session read (`refreshSession`): a read that says `signed_in` can come before a
 * slow try commits. `signedOutNow` runs its own `refreshSession`, which can return `signed_in`
 * that way, and that same call is about to set the memory.
 */
function forgetUnclearOnSignIn(state: SessionState): void {
	if (state.status === 'signed_in') forgetUnclear(state.email);
}

/** End the account as `maybe` deleted after an unclear answer. */
function endUnclear(email: string | null): AccountDeleted {
	forgetUnclear(email);
	endDeletedAccount(email, 'maybe');
	return 'maybe';
}

/** No answer, or a 5xx: the backend may have deleted the account anyway. */
function unclearAnswer(cause: unknown): boolean {
	if (!isAppError(cause)) return false;
	if (cause.kind === 'network') return true;
	return cause.kind === 'server' && cause.status !== null && cause.status >= 500;
}

/**
 * Is nobody signed in on this device? Yes when the session already expired or is not signed in,
 * without asking. Otherwise allauth is asked once. False when it can't tell.
 */
async function signedOutNow(api: Api): Promise<boolean> {
	if (session.expired || !session.isSignedIn) return true;
	try {
		return (await refreshSession({ api })).status === 'signed_out';
	} catch {
		return false;
	}
}

/**
 * The account is gone: delete what this device keeps for it (the `onSignOut` listeners, with
 * `email`, the deleted account's address), then sign out and set `session.accountDeleted` to
 * `state`. `deleteAccount` calls it with the email it read before sending, so callers don't.
 */
export function endDeletedAccount(
	email: string | null = session.email,
	state: AccountDeleted = 'deleted'
): void {
	runSignOutListeners(email);
	session.markDeleted(state);
}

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
 * Set a new password with the key from the emailed link. Resolves when it is changed,
 * which does not sign anyone in. A bad password is an `AppError` with `fields.password`;
 * a bad key has `fields.key`.
 */
export async function resetPassword(
	key: string,
	password: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/password/reset', {
			params: allauthParams,
			body: { key, password }
		})
	);
	// 401 is the success answer: changed, still signed out.
	if (result.response.status !== 401) fail(result);
}

/**
 * Change the signed-in player's password (`POST account/password/change`). Resolves when it is
 * changed: this session stays signed in, and the backend ends the account's other sessions
 * (ADR 0047). A wrong current password is an `AppError` with `fields.current_password`; a new
 * password the rules refuse has `fields.new_password` (and `fieldCodes`, for a breached one).
 * A 401 is this session ended, or a request to reauthenticate (run it through `withReauth`).
 */
export async function changePassword(
	currentPassword: string,
	newPassword: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/account/password/change', {
			params: allauthParams,
			body: { current_password: currentPassword, new_password: newPassword }
		})
	);
	// The schema lists only 400 and 401. The backend answers 200 on success.
	if (result.response.status !== 200) fail(result);
}

/**
 * Notice when the session ends while the app is open (it expired, or the player signed out on
 * another tab or device): the first 401 from the API marks this device signed out, then calls
 * `onExpired` once so the caller can send the player to sign in. A 401 while already signed
 * out changes nothing. Returns a function that stops watching.
 */
export function watchSessionExpiry(
	onExpired: () => void,
	{ api = appApi }: ApiOption = {}
): () => void {
	return api.onUnauthenticated(() => {
		if (!session.isSignedIn) return;
		session.expire();
		onExpired();
	});
}

export type { AppError };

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
		const loading = accountStateLoading ?? Promise.resolve();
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

/**
 * Ask allauth again whether two-factor is on for the signed-in account, and keep
 * `session.mfaEnrolled` current. Resolves to the answer, or null when it is unknown or another
 * account signed in while it asked (then nothing is written). A value set while it asked is
 * newer, so it is kept and returned.
 */
export async function checkMfaEnrolled({ api = appApi }: ApiOption = {}): Promise<boolean | null> {
	if (!session.isSignedIn) return null;
	const email = session.email;
	const revision = session.mfaRevision;
	const fresh = await readMethods(api);
	if (!session.isSignedIn || session.email !== email) return null;
	// A value set while this read waited (turning TOTP on, say) is newer: keep it.
	if (session.mfaRevision !== revision) return session.mfaEnrolled;
	if (fresh === null) return null;
	setMfaMethods(fresh);
	return session.mfaEnrolled;
}
