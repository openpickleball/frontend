/**
 * The auth calls, to allauth headless (`/_allauth/browser/v1`). Each one keeps the
 * session store current and throws an `AppError` when it fails.
 *
 * How this backend behaves (checked against its source), and what that means here:
 * - Verifying an email does NOT sign the player in. `POST email/verify` answers 401.
 * - A password reset with a key does NOT sign the player in either. It also answers 401, or 200
 *   when another account is signed in in this browser, whose session goes on.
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
 *
 * The code is split by concern, and this file only re-exports it, so a caller keeps one import:
 * `session-read` (the session), `account-state` (memberships and two-factor state), `bootstrap`,
 * `sign-in`, `mfa-login`, `passkey-calls`, `reauthenticate`, `sign-out`, `delete-account`,
 * `email-change`, `password`, `account-check` and `session-watch`. Modules import each other directly, never this file.
 */
import type { AppError } from '#lib/api/index.js';

export { refreshSession } from './session-read.js';
export {
	appOpened,
	loadAccountState,
	loadClubs,
	noteTakenDown,
	setMfaMethods,
	settledClubs,
	settledMemberships,
	takeClub,
	takeMembership,
	dropClubsRead,
	dropMembershipsRead,
	checkMfaEnrolled,
	readAuthenticators,
	takeAuthenticatorsRead
} from './account-state.js';
export { bootstrap, resetBootstrap } from './bootstrap.js';
export {
	login,
	signup,
	checkSignupAge,
	checkSignupPassword,
	type Credentials,
	type SignupDetails,
	type SignupAge
} from './sign-in.js';
export { authenticateMfa, cancelMfa } from './mfa-login.js';
export {
	passkeyOptionsOf,
	loginWithPasskey,
	authenticateWithPasskey,
	reauthenticateWithPasskey,
	type WebAuthnCredential
} from './passkey-calls.js';
export { reauthenticate, reauthenticateMfa } from './reauthenticate.js';
export { onSignOut, setSignOutWarning, signOutWarning, logout } from './sign-out.js';
export {
	setForgetDeletedAccount,
	setUnsentMatchesSource,
	unsentMatches,
	deleteAccount,
	endDeletedAccount
} from './delete-account.js';
export {
	verifyEmail,
	fetchPendingEmail,
	requestEmailChange,
	resendEmailChange,
	cancelEmailChange
} from './email-change.js';
export { requestPasswordReset, checkResetKey, resetPassword, changePassword } from './password.js';
export { watchAccountBeforeChanges } from './account-check.js';
export { watchSessionExpiry, watchMfaRequired } from './session-watch.js';

export type { AppError };
