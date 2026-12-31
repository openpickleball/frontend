/**
 * Which pages need a signed-in player, and where to send everyone else. Pure functions,
 * so they are easy to test. The layout load applies them.
 */

import { ROUTES, parseClubCode, parsePlayerCode, type Result } from '#lib/domain/index.js';

export const LOGIN_PATH = ROUTES.login;

/** The club pages. There is no page at this address itself: Organize lists a player's clubs. */
const CLUBS_PATH = '/clubs';
/** What comes before a club's code. */
const CLUB_PATH = `${CLUBS_PATH}/`;

const GUARDED_BASES: readonly string[] = [
	ROUTES.record,
	ROUTES.matches,
	ROUTES.ratings,
	ROUTES.profile,
	ROUTES.settings,
	ROUTES.communityStats,
	ROUTES.community,
	ROUTES.simpleViewOn,
	ROUTES.help,
	ROUTES.organizer,
	CLUBS_PATH,
	// The data export link from the email. It is under /account/ because that is the path the
	// backend sends, but only a signed-in player can download with it.
	ROUTES.dataExport,
	// The signed-in devices page. It is under /account/ because the new sign-in email links there.
	ROUTES.sessions,
	ROUTES.linkConsent,
	ROUTES.linkContinue
];

function under(pathname: string, base: string): boolean {
	return pathname === base || pathname.startsWith(`${base}/`);
}

/** Is this one of these addresses with a key after it? Each base ends with a slash. */
function holdsKey(pathname: string, bases: readonly string[]): boolean {
	return bases.some((base) => pathname.startsWith(base) && pathname.length > base.length);
}

const INVITE_PATHS = [ROUTES.organizerInvite, ROUTES.clubInvite].map((path) =>
	path.replace('[key]', '')
);

/** The other addresses the backend emails with a single-use key: verify, reset and data export. */
const ACCOUNT_KEY_PATHS = [
	ROUTES.verifyEmail.replace('[key]', ''),
	ROUTES.passwordResetKey.replace('[key]', ''),
	`${ROUTES.dataExport}/`
];

/**
 * The address of an invite, an organizer's or a club's, from its email. It holds the invite's key, a
 * secret.
 */
function isInvitePath(pathname: string): boolean {
	return holdsKey(pathname, INVITE_PATHS);
}

/**
 * The account pages (sign in, sign up, sign out, verify, reset, and the data export link). They have no
 * nav. Most are for signed-out players; the data export link is the one that needs a session.
 * The signed-in devices page is under /account/ too, but it is a settings page with the nav, so
 * it is not one of them.
 */
export function isAccountPath(pathname: string): boolean {
	return under(pathname, ROUTES.account) && !under(pathname, ROUTES.sessions);
}

/**
 * Pages with no nav: the account pages, and the pages a player passes through: the two that link
 * their account to a platform (Log in with OPEN), and an organizer's or a club's
 * invite.
 */
export function isBarePath(pathname: string): boolean {
	return (
		isAccountPath(pathname) ||
		under(pathname, ROUTES.linkConsent) ||
		under(pathname, ROUTES.linkContinue) ||
		isInvitePath(pathname)
	);
}

/**
 * The account pages a signed-in player has no use for. The verify and reset-key pages are
 * left out: the backend allows changing an email, so a signed-in player can get a verify link.
 */
const SIGNED_OUT_ONLY: readonly string[] = [ROUTES.login, ROUTES.signup, ROUTES.passwordReset];

export function isSignedOutOnlyPath(pathname: string): boolean {
	return SIGNED_OUT_ONLY.includes(pathname.replace(/\/+$/, ''));
}

/**
 * A club's own page, `/clubs/{code}`, whatever the code: its load welcomes a signed-out visitor
 * (frontend#993). Only Create a club has one part after `/clubs/` too. The part is decoded as SvelteKit
 * does it before it picks the page, so no other spelling of that address gets through.
 */
function isClubPage(pathname: string): boolean {
	if (!pathname.startsWith(CLUB_PATH)) return false;
	const part = pathname.slice(CLUB_PATH.length).replace(/\/$/, '');
	if (part === '' || part.includes('/')) return false;
	try {
		return CLUB_PATH + decodeURI(part) !== ROUTES.clubNew;
	} catch {
		return false;
	}
}

/**
 * Does this page need a signed-in player? Home, record, matches, ratings, profile, settings, how community stats work, Community, Simple view, organizer, the
 * clubs but a club's own page, the data export link, the signed-in devices page and the link pages do.
 */
export function isGuardedPath(pathname: string): boolean {
	return (
		pathname === ROUTES.home ||
		(GUARDED_BASES.some((base) => under(pathname, base)) && !isClubPage(pathname))
	);
}

/** The backend's own page where Log in with OPEN starts (its ADR 0115). Not a page of the app. */
const AUTHORIZE_PATH = '/oauth/authorize/';

const NEXT_MAX_LENGTH = 2048;
/**
 * An authorize address can be longer than any page of the app: its `state` alone takes up to 6000
 * characters once encoded. This is the longest request line the backend answers (its ADR 0091).
 */
const AUTHORIZE_MAX_LENGTH = 8190;

/**
 * `next` from a query string, only if it is safe to send the player there: a path on this
 * site. Anything else (another site, `//host`, `/\host`, a scheme, control characters, an
 * account page that would just bounce back) returns null. The data export link and the signed-in
 * devices page are allowed: they need a signed-in player and do not bounce back.
 */
export function safeNext(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const max = raw.startsWith(`${AUTHORIZE_PATH}?`) ? AUTHORIZE_MAX_LENGTH : NEXT_MAX_LENGTH;
	if (raw.length > max) return null;
	// Only a path that starts with exactly one slash. No backslashes or control characters,
	// which some browsers treat as a slash or strip.
	// eslint-disable-next-line no-control-regex
	if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(raw)) {
		return null;
	}
	let parsed: URL;
	try {
		parsed = new URL(raw, 'http://open.invalid');
	} catch {
		return null;
	}
	if (parsed.origin !== 'http://open.invalid') return null;
	// URL parsing resolves dot segments, so `/..//host` becomes `//host`, which a browser reads
	// as another site. Check the path after parsing, not only the raw string.
	if (/^\/[/\\]/.test(parsed.pathname)) return null;
	// Checked on the parsed path, so `/account/export/../login` is the sign-in page and refused.
	if (isAccountPath(parsed.pathname) && !under(parsed.pathname, ROUTES.dataExport)) return null;
	// Parsing can make it longer ("é" becomes "%C3%A9"). Without this check, `safeNext` could refuse
	// its own answer.
	const safe = parsed.pathname + parsed.search + parsed.hash;
	return safe.length > max ? null : safe;
}

/**
 * `next`, only if it is the backend's authorize address: that exact path on this site, with any
 * query. Null for everything else. The server has to answer it, so load it with `loadPage`.
 */
export function authorizeNext(raw: string | null | undefined): string | null {
	const safe = safeNext(raw);
	return safe !== null && safe.split(/[?#]/, 1)[0] === AUTHORIZE_PATH ? safe : null;
}

/** `next`, only if it is an organizer's or a club's invite. Null for everything else. */
export function inviteNext(raw: string | null | undefined): string | null {
	const safe = safeNext(raw);
	return safe !== null && isInvitePath(safe.split(/[?#]/, 1)[0]) ? safe : null;
}

/**
 * A link from one account page to another, with `next` kept when it is the authorize address or an
 * invite, so a player who signs up first still gets back to it. Any other `next` is
 * left off.
 */
export function keepAuthorizeNext(path: string, search: Pick<URLSearchParams, 'get'>): string {
	return withNext(path, keptNext(search));
}

/**
 * `next`, only if it is `base` and a code that reads as one. The address is built again from the code,
 * so nothing else in `next` is carried: no query, no hash and no other spelling. One slash at the end is
 * the same page: SvelteKit opens it, but a load's redirect to Sign in still has it. Null for everything
 * else, the pages under it included.
 */
function pageNext(
	raw: string | null | undefined,
	base: string,
	parse: (code: string) => Result<string, unknown>
): string | null {
	const path = safeNext(raw)?.split(/[?#]/, 1)[0];
	if (!path?.startsWith(base)) return null;
	const code = parse(path.slice(base.length).replace(/\/$/, ''));
	return code.ok ? base + code.value : null;
}

/** `next`, only if it is a player's profile, `/players/{code}`. */
export const profileNext = (raw: string | null | undefined): string | null =>
	pageNext(raw, ROUTES.player.replace('[code]', ''), parsePlayerCode);

/** `next`, only if it is a club's page, `/clubs/{code}`. */
export const clubNext = (raw: string | null | undefined): string | null =>
	pageNext(raw, CLUB_PATH, parseClubCode);

/** The kinds of page that players share, and that welcome a signed-out visitor. */
export type SharedPage = 'player' | 'club';

/** Which kind of shared page `next` leads to, or null. */
export function sharedPage(raw: string | null | undefined): SharedPage | null {
	if (profileNext(raw)) return 'player';
	return clubNext(raw) ? 'club' : null;
}

/**
 * The links between Sign in and Create account: `keepAuthorizeNext`, and a player's profile
 * (frontend#896) or a club's page (frontend#993) too, so a new player reaches the page whose link they
 * opened. Only these links carry one. A sign out never does. `shared: false` leaves it out.
 */
export function keepNext(
	path: string,
	search: Pick<URLSearchParams, 'get'>,
	{ shared = true }: { shared?: boolean } = {}
): string {
	const next = search.get('next');
	return withNext(
		path,
		keptNext(search) ?? (shared ? (profileNext(next) ?? clubNext(next)) : null)
	);
}

function keptNext(search: Pick<URLSearchParams, 'get'>): string | null {
	const raw = search.get('next');
	return authorizeNext(raw) ?? inviteNext(raw);
}

function withNext(path: string, next: string | null): string {
	return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/**
 * Does `next` lead to linking an account (the authorize address or one of the two link pages), or to
 * an invite? An address with one must not stay in the history, where the next player on
 * this device finds it.
 */
export function leadsToLink(raw: string | null | undefined): boolean {
	const path = safeNext(raw)?.split(/[?#]/, 1)[0];
	return (
		path !== undefined &&
		(path === AUTHORIZE_PATH ||
			under(path, ROUTES.linkConsent) ||
			under(path, ROUTES.linkContinue) ||
			isInvitePath(path))
	);
}

/**
 * Does this address hold a link request, the authorize address or an invite, itself or
 * in `next`? Leaving such a page replaces its history entry.
 */
export function holdsLinkAddress(url: Pick<URL, 'pathname' | 'search'>): boolean {
	const search = new URLSearchParams(url.search);
	return (
		(under(url.pathname, ROUTES.linkConsent) && search.has('request')) ||
		isInvitePath(url.pathname) ||
		leadsToLink(search.get('next'))
	);
}

/**
 * Does this address hold the key of a verify, reset or data export link, itself or in `next`? Such
 * an address is kept out of the Referer, but unlike those in `holdsLinkAddress` its history entry
 * stays.
 */
export function holdsAccountKey(url: Pick<URL, 'pathname' | 'search'>): boolean {
	const next = safeNext(new URLSearchParams(url.search).get('next'));
	return (
		holdsKey(url.pathname, ACCOUNT_KEY_PATHS) ||
		(next !== null && holdsKey(next.split(/[?#]/, 1)[0], ACCOUNT_KEY_PATHS))
	);
}

/** The sign-in page, remembering where the player was going. */
export function loginUrl(next: string): string {
	const safe = safeNext(next);
	return safe && safe !== '/' ? `${LOGIN_PATH}?next=${encodeURIComponent(safe)}` : LOGIN_PATH;
}

/**
 * The consent page without a link request. There is nothing to protect or to come back to: a
 * request belongs to the account that opened it, so the next player has to start again.
 */
function isConsentWithoutRequest(url: Pick<URL, 'pathname' | 'search'>): boolean {
	return url.pathname === ROUTES.linkConsent && !new URLSearchParams(url.search).has('request');
}

/** The two pages that say themselves that a sign out is not confirmed. */
export function saysUnconfirmed(url: Pick<URL, 'pathname' | 'search'>): boolean {
	return isSignOutPath(url.pathname) || isConsentWithoutRequest(url);
}

function isSignOutPath(pathname: string): boolean {
	return pathname.replace(/\/+$/, '') === ROUTES.signOut;
}

/**
 * Where the next sign in goes on to after a sign out on `url`: an invite, as the page
 * itself or in `next`, or the authorize address in `next`. Null for anything else: a link request
 * belongs to the account that opened it, so it is dropped.
 */
export function signOutNext(url: Pick<URL, 'pathname' | 'search'>): string | null {
	return isInvitePath(url.pathname)
		? inviteNext(url.pathname)
		: keptNext(new URLSearchParams(url.search));
}

/**
 * Where a sign out pressed on `url` goes once it ends: Sign in when the backend confirmed it, and the
 * sign-out page when not. `own` is the page's own sign out: the consent page without a request then
 * says both itself. A sign out that only happens to be on a page, such as the terms notice's, takes
 * nothing but an invite along to Sign in.
 */
export function afterSignOut(
	url: Pick<URL, 'pathname' | 'search'>,
	own: boolean
): {
	confirmed: string;
	unconfirmed: string;
} {
	if (own && isConsentWithoutRequest(url)) {
		return { confirmed: ROUTES.linkConsent, unconfirmed: ROUTES.linkConsent };
	}
	const next = signOutNext(url);
	return {
		confirmed: withNext(LOGIN_PATH, own || isInvitePath(url.pathname) ? next : null),
		unconfirmed: withNext(ROUTES.signOut, next)
	};
}

/** What the guard needs to know about the last sign out here. */
export type SignOutState = {
	/** The backend did not confirm it (`session.signOutUnconfirmed`). */
	unconfirmed: boolean;
	/** The session was read. False when the backend gave no answer (`unknown`). */
	read: boolean;
	/** Unconfirmed: where the next sign in goes on to (`session.signOutNext`). */
	next?: string | null;
};

/**
 * Where a visit should go instead, or null to show the page.
 * - A sign out the backend did not confirm: the sign-out page, whatever the page, so nothing looks
 *   signed out. Only that page and the consent page with no request stay: both say it themselves.
 *   The sign-out page's address always names where the next sign in goes on to.
 * - Nobody signed in on the sign-out page: the sign-in page. A player who is still signed in stays,
 *   and so does one whose session could not be read: the page says which it is.
 * - Signed out on a signed-in page: the sign-in page, with `next`.
 * - Signed out on the consent page with no request in the address: stay. "Not you? Sign out"
 *   there ends on it, and it only says to start again.
 * - Signed in on the sign-in, sign-up or reset-request page: home. With `next` at the authorize
 *   address, the continue page: the backend sends a signed-in player to sign in when they have
 *   something to do first, and going straight back could go round forever. With `next` at an
 *   invite, the invite.
 */
export function redirectFor(
	url: Pick<URL, 'pathname' | 'search'>,
	signedIn: boolean,
	signOut: SignOutState = { unconfirmed: false, read: true }
): string | null {
	const onSignOut = isSignOutPath(url.pathname);
	if (signOut.unconfirmed) {
		const own = signOutNext(url);
		const next = own ?? signOut.next ?? null;
		if (isConsentWithoutRequest(url) || (onSignOut && own === next)) return null;
		return withNext(ROUTES.signOut, next);
	}
	if (onSignOut) {
		if (signedIn || !signOut.read) return null;
		return keepAuthorizeNext(LOGIN_PATH, new URLSearchParams(url.search));
	}
	if (signedIn) {
		if (!isSignedOutOnlyPath(url.pathname)) return null;
		const search = new URLSearchParams(url.search);
		return authorizeNext(search.get('next'))
			? keepAuthorizeNext(ROUTES.linkContinue, search)
			: (inviteNext(search.get('next')) ?? ROUTES.home);
	}
	if (isGuardedPath(url.pathname) && !isConsentWithoutRequest(url)) {
		return loginUrl(url.pathname + url.search);
	}
	return null;
}
