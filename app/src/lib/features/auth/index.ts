/**
 * Authentication. The only file other code imports from this feature.
 *
 * For other features and pages:
 * - `session`: the signed-in state, a runes store. `session.status` is `signed_out`,
 *   `pending_verification`, `pending_mfa` (a login waiting for its two-factor code) or
 *   `signed_in` (`unknown` before the first load, or when the
 *   session could not be read: the guard treats that as signed out, and `SessionCheck` on the
 *   sign-in page says so).
 *   `session.isSignedIn` is the quick check and `session.email` is the account's address
 *   when signed in. Reading them in a component or `$derived` stays reactive.
 * - `requireSession(url)`: for a `load` function that needs a signed-in player. Resolves
 *   to the account's email, or redirects to sign in and back to `url` afterwards.
 *   Layout and page loads run in parallel, so call it first in a page load that calls
 *   the API: the layout's own guard may not have redirected yet.
 * - `welcomeVisitor(url)`: the same for a player's profile and a club's page, but a visitor who is plainly signed out
 *   stays: true means to show `ProfileWelcome`, false that a player is signed in.
 * - `SignOutButton`: a sign out button. Settings, the agreements notice and the link pages (Log in
 *   with OPEN) show it, and the account menu opens its warning. One sign out
 *   runs at a time (`sign-out-flow.svelte.ts`): the press decides where it goes, Sign in or, not
 *   confirmed, the sign-out page, and it goes there wherever the player is by then. Pass `from`,
 *   the page, for a page's own sign out. The consent page's own ends on that page with no request,
 *   confirmed or not, and it says which. No page is told how it ended: read `session`.
 * - `leaveWhenSignedOut(from)`: for a page with nothing to show once nobody is signed in, when the
 *   session ends by itself.
 * - `session.signOutUnconfirmed`: the last sign out here was not confirmed. The session may still be
 *   there, so never show a page as signed out then. The guard keeps every page at the sign-out page
 *   (`/account/sign-out`) until a try works, except the consent page with no request, which says it
 *   itself. In memory only: a reload asks the backend again, and no answer on a page that says it
 *   sets it again. Until then the guard also keeps an invite of either kind or the authorize
 *   address for the next sign in (`session.signOutNext`).
 * - `session.signingOut`: a sign out is under way, and every `SignOutButton` shows it. The player
 *   still looks signed in, so start no background read and keep nothing on this device then.
 *   `session.signOutPending` is also true after one that was not confirmed.
 * - `session.deleting`: the account is being deleted. Every sign out is held.
 * - `signingOutFrom(pathname)`: this page's own sign out is under way, not one from elsewhere.
 * - `setPushSource(source)`: the root layout says whether push is on here. A lost sign out turned it
 *   off, and `SignOutUnsure` says so while push is still off.
 * - `SignOutUnsure`: a card's content after a sign out the backend didn't confirm, with a way to
 *   try again. The sign-out page and the ended consent page use it. When the player turns out to be
 *   still signed in, it says that.
 * - `SignedInAs`: "Signed in as ... Not you? Sign out", for pages that must not run for the wrong
 *   account. Pass `player` (`myCode`) to name the player and their code, or leave it out to name
 *   only the address. Its children go between the two lines. Auth never imports the players
 *   feature, which imports auth: that cycle hangs the tests that load both.
 * - `watchSameAccount()`: call it while a component initializes. It captures the account and gives
 *   `current()` (the same account is still signed in here and the component is mounted, for late
 *   answers) and `stillSameAccount()` (asks the backend first, and follows another account).
 * - `onSignOut(listener)`: the root layout calls it once, so the player's code is cleared as soon
 *   as the player signs out on purpose or deletes their account. A sign out waits for the promise
 *   it returns, up to 3 seconds, before the player looks signed out.
 * - `setSignOutWarning(source)`: what a sign out would delete from this device, such as unsent
 *   matches. Every `SignOutButton` asks first when `source` returns a warning.
 * - `setUnsentMatchesSource(source)` and `unsentMatches()`: how many matches on this device are
 *   unsent. The root layout sets the source once, and deleting the account warns with it.
 * - `setForgetDeletedAccount(forget)`: how to delete a deleted account's unsent matches when its
 *   late 204 comes after another account signed in here. The root layout sets it once.
 * - `session.mark()` and `session.isCurrent(mark)`: take a mark when a request is sent, and check
 *   it with the answer. An answer for an account that left since, also the same player signed in
 *   again, must not end or change the session here (frontend#609). `session.expire(mark)` does
 *   nothing for such an answer, and `withReauth` and the session watcher use the same marks.
 * - `deleteAccount()`: delete the signed-in account. Run it through `withReauth`. On 204 it calls
 *   `endDeletedAccount()`, which runs the `onSignOut` listeners, signs out and sets
 *   `session.accountDeleted` to `deleted`, so sign-in can say the account was deleted. It does
 *   the same with `maybe` when the answer is unclear: no answer or a 5xx, and this device is
 *   signed out (allauth is asked once), or a 401 after an earlier try for the same email had no
 *   answer or a 5xx. That earlier try counts for 10 minutes, until a sign-in with that email, or
 *   until a 204 or a 409. Any other 401 is a plain expiry: it throws, deletes nothing on this
 *   device (the unsent matches stay), and sign-in says the player was signed out. While a sign out
 *   is under way or not confirmed, an unclear answer or that second 401 throws too.
 * - `DeleteAccountDialog`: the "Delete your account" confirm dialog. It asks for the word
 *   `delete`, runs `deleteAccount()` through `withReauth`, then goes to sign in, unless
 *   another account signed in here meanwhile. Profile renders its row as the `trigger`, and Profile
 *   details renders the "delete your account" words in its lines as inline link triggers.
 * - `ProviderCallback`, `ConnectedAccounts` and `PasswordSection`: sign-in with a provider (frontend#765),
 *   for the page a provider sends the player back to and for Password and security. The
 *   accounts, like the provider buttons, show only while the backend offers a known provider
 *   (`providers.ts`). `session.passwordless` is an account with no password.
 * - `goAfterSignIn(searchParams)`: go to `next`, or home, once signed in. The sign-in and
 *   sign-up pages call it. `next` at the backend's authorize address (Log in with OPEN) is loaded
 *   from the server.
 * - `loadPage(address)`: leave the app for an address its router can't open, in place of this page.
 * - `authorizeNext(next)`: `next` when it is the authorize address, otherwise null.
 *   `inviteNext(next)`: the same for an organizer's or a club's invite.
 *   `keepAuthorizeNext(path, search)` carries either to an account page, the sign-out page too.
 *   `keepNext(path, search)` carries a player's profile or a club's page too, built again from its code. Only for the
 *   links between Sign in and Create account.
 *   `holdsLinkAddress(url)`: the address holds a link request, the authorize address or an
 *   invite of either kind, so leaving the page must replace its history entry.
 * - `loginUrl(next)`: the sign-in page, which goes on to `next`.
 * - `isBarePath(pathname)`: the pages with no nav.
 * - `watchAccountBeforeChanges(onOther)`: the root layout calls it once. Every change then asks the
 *   backend first who is signed in, and is not sent for another account, which signed in in another
 *   tab. So a new change needs no check of its own for that.
 * - `watchSessionExpiry(onExpired)`: the root layout calls it once. The first 401 from the API
 *   marks the session signed out (so the layout clears the player's code and cached matches)
 *   and calls `onExpired`, which re-runs the guard to send the player to sign in.
 *
 * - `withReauth(call)`: run a call that may need a recent reauthentication (the password or a
 *   two-factor code). It asks the player with `ReauthPrompt`, which the root layout mounts once,
 *   then sends the call again. On Cancel, or when the account left meanwhile, it throws
 *   `ReauthCancelled`, which callers ignore.
 *   `requestReauth(methods)` opens the same prompt directly.
 *
 * - `checkMfaEnrolled()`: ask the backend again whether two-factor is on, and keep
 *   `session.mfaEnrolled` current. The code gate calls it when the value is unknown. Two-factor is
 *   on with an authenticator app or a passkey (backend ADR 0056); `session.totp` and
 *   `session.passkeys` say which, and `twoFactorStatus(session)` names them for the settings row.
 *   `passkeyCount(session.passkeys)` says how many passkeys there are, for the Passkeys row.
 * - `watchMfaRequired(notify)`: the root layout calls it once, and explains every 403
 *   `mfa_required` in one toast.
 * - `watchAgreementsRequired(onAccepted)`: the root layout calls it once. Every 403
 *   `agreements_required` (backend ADR 0082) reads which agreements changed, once per hold, into
 *   `agreements`, and `AgreementsNotice` (above every page but the sign-out page, the account pages
 *   too) asks the player to accept them. After the accept it calls `onAccepted`, so the layout runs
 *   the loads again and sends queued matches. Call `agreements.reset()` when the account changes.
 *   Nothing is stored.
 *   `agreements.revision` moves when a hold that refused a read ends: the layout mounts the page
 *   again under it, so screens that load their own data load it again.
 * - `failedOnHold(kind)`: did a screen's failure come from the hold? It then shows
 *   `AGREEMENTS_REQUIRED_MESSAGE`, never a server or connection problem.
 * - `session.isMemberOf(code)`: is the account a member of that organizer? Display only.
 * - `session.clubs`, `session.isAdminOfClub(code)` and `session.canOrganize`: the clubs the account is
 *   an admin of, and whether it has Organize (an organizer member or a club admin). Display only.
 * - `organizerMemberships(url)`: for a `load` that depends on the memberships. Like
 *   `requireSession`, then waits until the memberships are known. Empty for a non-member.
 * - `settledClubs()`: the same for the clubs, after `requireSession`. Unknown clubs (null) are read,
 *   and a failed read is tried again. Nothing that needs only the memberships waits for the clubs.
 * - `noMembership()` and `noClub()`: what a `load` throws for an account without the role. A list that
 *   could not be read is no reason for not found: `noClub` says so with `CLUBS_UNREAD`.
 * - `loadAccountState()`: read the memberships and two-factor state again, such as after the
 *   backend refused an organizer action. It starts a read of the clubs, and does not wait for it.
 * - `loadClubs()`: read only the clubs again. Await it, not `loadAccountState`, to see fresh ones.
 * - `takeMembership(membership)`: put a membership that a change answered with into the list.
 * - `dropMembershipsRead()`: a memberships read that is out no longer changes the list, for a
 *   removal that may be your own.
 * - `takeClub(club)` and `dropClubsRead()`: the same two for the clubs. `noteTakenDown(club,
 *   takenDown)`: whether OPEN took it down, as the club's own page read it. Nothing else of the club.
 * - `refreshSession()`: ask the backend who is signed in now, and update `session`. Another tab
 *   can sign out or change the account. It says `signed_out` for an answer that a sign out here made
 *   worthless too, so before a change that must not reach another account use `stillSameAccount()`.
 * - `OrganizerMfaPrompt`: tells an organizer member without two-factor that organizer actions
 *   need it. Display only.
 * - `ChangePasswordForm` (through `PasswordSection`): the change password form on Password and security
 *   (`/profile/security`). It runs `changePassword(current, next)` through `withReauth`. On
 *   success this session stays signed in, and the backend ends the account's other sessions.
 * - `LocationField`: sign-up's City field with suggestions. Profile details and the search by
 *   place on Players reuse it.
 * - `SignedInSessions`: the signed-in devices page (`/account/sessions`, which the new sign-in
 *   email links to): the account's sessions, this one marked, and a sign out for the others.
 *
 * The routes use the rest: the forms and the layout guard.
 */
import { error, redirect } from '@sveltejs/kit';
import { loginUrl, redirectFor, saysUnconfirmed, signOutNext } from './guard.js';
import { AGREEMENTS_REQUIRED_MESSAGE, type ApiOption } from '#lib/api/index.js';
import { session, type OrganizerMembership } from './session.svelte.js';
import { bootstrap, settledMemberships } from './services.js';

export {
	session,
	type AccountDeleted,
	type AccountMark,
	type ClubProfile,
	type MfaType,
	type OrganizerMembership,
	type SessionStatus
} from './session.svelte.js';
export {
	checkMfaEnrolled,
	dropClubsRead,
	dropMembershipsRead,
	appOpened,
	loadAccountState,
	loadClubs,
	refreshSession,
	settledClubs,
	takeClub,
	takeMembership,
	watchAccountBeforeChanges,
	watchMfaRequired,
	watchSessionExpiry,
	noteTakenDown,
	onSignOut,
	setSignOutWarning,
	cancelEmailChange,
	changePassword,
	deleteAccount,
	fetchPendingEmail,
	requestEmailChange,
	resendEmailChange,
	endDeletedAccount,
	setForgetDeletedAccount,
	setUnsentMatchesSource,
	unsentMatches
} from './services.js';
/** What a screen the hold refused says, for the routes, which may not import the API. */
export { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
export {
	agreements,
	failedOnHold,
	watchAgreementsRequired,
	type AgreementName,
	type AgreementsStatus
} from './agreements.svelte.js';
export {
	authorizeNext,
	holdsLinkAddress,
	inviteNext,
	isAccountPath,
	isBarePath,
	keepAuthorizeNext,
	keepNext,
	loginUrl
} from './guard.js';
export { loadPage } from './page-load.js';
export { twoFactorStatus } from './two-factor-status.js';
export { passkeyCount } from './passkey-count.js';
export { goAfterSignIn } from './navigation.js';
export { leaveWhenSignedOut, setPushSource, signingOutFrom } from './sign-out-flow.svelte.js';
export { passkeysSupported } from './webauthn.js';
export { passkeyStepDue } from './passkey-step.js';
export { default as SignOutButton } from './components/sign-out-button.svelte';
export { default as SignOutUnsure } from './components/sign-out-unsure.svelte';
export { default as SignedInAs } from './components/signed-in-as.svelte';
export { stillSignedInAs, watchSameAccount, type SameAccount } from './same-account.js';
export { default as AgreementsNotice } from './components/agreements-notice.svelte';
export { default as DeleteAccountDialog } from './components/delete-account-dialog.svelte';
export { default as LoginForm } from './components/login-form.svelte';
export { default as ProfileWelcome } from './components/profile-welcome.svelte';
export { default as ProviderCallback } from './components/provider-callback.svelte';
export { default as SignupForm } from './components/signup-form.svelte';
export { default as VerifyEmail } from './components/verify-email.svelte';
export { default as ResetRequestForm } from './components/reset-request-form.svelte';
export { default as ResetForm } from './components/reset-form.svelte';
export { default as SessionCheck } from './components/session-check.svelte';
export { default as ReauthPrompt } from './components/reauth-prompt-late.svelte';
export { default as TwoFactorSettings } from './components/two-factor-settings.svelte';
/** The passkey step after a sign in, loaded only for a player who gets it (frontend#863). */
export const loadPasskeyOffer = () => import('./components/passkey-offer.svelte');
export { default as OrganizerMfaPrompt } from './components/organizer-mfa-prompt.svelte';
export { default as SignedInSessions } from './components/signed-in-sessions.svelte';
export { default as ConnectedAccounts } from './components/connected-accounts.svelte';
export { default as PasswordSection } from './components/password-section.svelte';
export { default as LocationField } from './components/location-field.svelte';
export {
	REAUTH_FAILED_CODE,
	ReauthCancelled,
	reauthPrompt,
	requestReauth,
	withReauth
} from './reauth.svelte.js';

/**
 * Read the session once (and set up CSRF), then redirect if this visit isn't allowed:
 * a signed-out player on a signed-in page (including the data export link) goes to sign in,
 * and a signed-in player on the sign-in, sign-up or reset-request page goes home, or to the
 * continue page on the way to linking. After a sign out the backend did not confirm, every page goes
 * to the sign-out page, except the consent page with no request, which says it itself. Called by the
 * root layout's `load`.
 */
export async function enforceGuard(url: Pick<URL, 'pathname' | 'search'>): Promise<void> {
	await bootstrap();
	// After a reload with no answer. Nobody knows that the last sign out worked, so it isn't confirmed.
	if (session.status === 'unknown' && saysUnconfirmed(url)) session.markSignOutUnconfirmed();
	if (session.signOutUnconfirmed) session.signOutNext = signOutNext(url) ?? session.signOutNext;
	const to = redirectFor(url, session.isSignedIn, {
		unconfirmed: session.signOutUnconfirmed,
		read: session.status !== 'unknown',
		next: session.signOutNext
	});
	if (to) redirect(307, to);
}

/**
 * Make sure a player is signed in. Resolves to their email. Otherwise it redirects to
 * the sign-in page with `next` set to this page, so they come back after signing in.
 */
export async function requireSession(
	url: Pick<URL, 'pathname' | 'search'>,
	options: ApiOption = {}
): Promise<string> {
	await bootstrap(options);
	if (!session.isSignedIn || !session.email) {
		redirect(307, loginUrl(url.pathname + url.search));
	}
	return session.email;
}

/**
 * For a player's profile (frontend#897) and a club's page (frontend#993), which visitors open from a link. True when the visitor is
 * plainly signed out: the page shows its welcome. False when a player is signed in. Anyone else goes to
 * Sign in as with `requireSession`, because it has something to tell them: the session couldn't be read
 * or has just ended, a sign in or sign up waits for its next step, or the account was deleted. So does
 * a player who signed out here in this visit, who is no first-time visitor.
 */
export async function welcomeVisitor(
	url: Pick<URL, 'pathname' | 'search'>,
	options: ApiOption = {}
): Promise<boolean> {
	await bootstrap(options);
	const plainlySignedOut =
		session.status === 'signed_out' &&
		!session.expired &&
		!session.mfaTimedOut &&
		!session.signOutUnconfirmed &&
		!session.signedOutHere &&
		session.accountDeleted === null;
	if (plainlySignedOut) return true;
	await requireSession(url, options);
	return false;
}

/**
 * For a members-only page that found no memberships. While the agreements hold kept them from
 * being read, a 403 whose message points to the notice: the error page shows it, and the accept
 * runs the load again. Otherwise the same 404 as an unknown address.
 */
export function noMembership(): never {
	if (session.organizers === null && session.organizersHeld) {
		error(403, AGREEMENTS_REQUIRED_MESSAGE);
	}
	error(404, 'Not Found');
}

/** What the error page says when a club's admin page can't tell whether the account is its admin. */
export const CLUBS_UNREAD = "We couldn't load your clubs. Wait a moment and try again.";

/**
 * As `noMembership`, for a club's admin page whose club is not among the account's. When the last
 * read of the clubs failed, the club may only be missing from what the app has: a 503 with `CLUBS_UNREAD`.
 */
export function noClub(): never {
	if (session.clubs === null && session.clubsHeld) error(403, AGREEMENTS_REQUIRED_MESSAGE);
	if (session.clubsFailed) error(503, CLUBS_UNREAD);
	error(404, 'Not Found');
}

/**
 * For a page only organizer members have: `requireSession`, then the account's memberships once
 * they are known (it waits for the read sign-in started). Empty for a non-member and when the
 * read failed. Display only: the backend decides what a member may do.
 */
export async function organizerMemberships(
	url: Pick<URL, 'pathname' | 'search'>,
	options: ApiOption = {}
): Promise<OrganizerMembership[]> {
	await requireSession(url, options);
	return settledMemberships(options);
}
