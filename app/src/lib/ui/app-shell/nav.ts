export type NavIconName = 'home' | 'record' | 'players' | 'organize';

export interface NavItem {
	icon: NavIconName;
	/** The label in the bottom tab bar. */
	label: string;
	/** The label in the side nav, where there is room for more words. */
	sideLabel: string;
	href: '/' | '/record' | '/players' | '/organizer';
}

/**
 * Settings is a row of the account menu (side nav foot, and the phone's Account tab), not an item
 * of the nav. It only has `isCurrent`.
 */
export const SETTINGS_ITEM = { href: '/settings' } as const;

/**
 * The nav's pages, in the side nav and in the tab bar below 1024px (the same entries). Matches,
 * Ratings, Profile and Notifications have no item: Home holds the profile and the ratings, and
 * the bell opens Notifications. Rankings is a view of Players, so it has none. Settings, Send
 * feedback and Sign out are in the account menu.
 */
export const NAV_ITEMS: readonly NavItem[] = [
	{ icon: 'home', label: 'Home', sideLabel: 'Home', href: '/' },
	{ icon: 'record', label: 'Record', sideLabel: 'Record a match', href: '/record' },
	{ icon: 'players', label: 'Players', sideLabel: 'Players', href: '/players' }
];

/**
 * Organize: the Events of an organizer member and the clubs of a club admin. Only they see it
 * (display only: the backend decides).
 */
export const ORGANIZE_ITEM: NavItem = {
	icon: 'organize',
	label: 'Organize',
	sideLabel: 'Organize',
	href: '/organizer'
};

/** The side nav's and the tab bar's entries: `NAV_ITEMS`, with Organize last for who has it. */
export function navItems(organize: boolean): readonly NavItem[] {
	return organize ? [...NAV_ITEMS, ORGANIZE_ITEM] : NAV_ITEMS;
}

/** The page the bell opens. It is not a nav item: the bell is in the top bar and on the side nav's logo row. */
export const NOTIFICATIONS_HREF = '/notifications';

/**
 * The name of the bell link. It says the Needs you count, and "unread" while any notification is
 * unread. The bell shows the count, or a dot when only notifications are unread, so the count
 * is the only number in the nav.
 */
export function bellName(needsYou: number, unread: boolean): string {
	const parts = ['Notifications'];
	if (needsYou > 0) parts.push(needsYou === 1 ? '1 needs you' : `${needsYou} need you`);
	if (unread) parts.push('unread');
	return parts.join(', ');
}

/**
 * Pages that belong to Settings although their path is not under /settings: the settings pages
 * that stayed under /profile (Profile details among them, which Settings > Account opens), the
 * signed-in devices page at /account/sessions (the new sign-in email links there), "Become an
 * organizer" at /organizer/new, and "Create a club" at /clubs/new.
 */
const SETTINGS_PAGES: readonly string[] = [
	'/profile/details',
	'/profile/security',
	'/profile/two-factor',
	'/profile/passkeys',
	'/profile/privacy',
	'/profile/connected-apps',
	'/profile/data',
	'/community-stats',
	'/account/sessions',
	'/organizer/new',
	'/clubs/new'
];

const under = (pathname: string, base: string) =>
	pathname === base || pathname.startsWith(`${base}/`);

/**
 * True on the player's own Insights page, `/players/{code}/insights` (and its Rating history,
 * Partners, Check your chance, Find even teams and Season, Month and Event recap pages) and their own match list, `/players/{code}/matches`, which belong to Home. Another player's page is under Players, and so is the
 * preview of your own (`?preview=1`): the caller leaves `ownCode` out there. The code is compared
 * without case, so a typed lower-case address matches too.
 */
function ownInsightsPage(pathname: string, ownCode: string | null): boolean {
	if (ownCode === null) return false;
	const match =
		/^\/players\/([^/]+)\/(?:insights(?:\/(?:history|partners|chance(?:\/teams)?|recap(?:\/(?:month|events\/[^/]+))?))?|matches)\/?$/.exec(
			pathname
		);
	if (!match) return false;
	try {
		return decodeURIComponent(match[1]).toUpperCase() === ownCode.toUpperCase();
	} catch {
		return false;
	}
}

/** Pages that belong to Home: the old profile address, and Community, which your own Insights links to. */
const HOME_PAGES: readonly string[] = ['/profile/ratings', '/insights/community'];

/** A club's own page, for every player, which belongs to Home. "Create a club" is a Settings page. */
const CLUB_PAGE = /^\/clubs\/(?!new\/?$)[^/]+\/?$/;

/** The pages of a club that only its admins open, which belong to Organize. */
const CLUB_ADMIN_PAGE = /^\/clubs\/[^/]+\/(?:manage|admins|organizers)\/?$/;

/**
 * True when `pathname` is the item's page or a page under it. Home is `/` and the old profile
 * addresses, which redirect to it. Notifications (the bell's page) marks no nav item, only the bell.
 * Home also marks the player's own Insights page (pass `ownCode`), and Players the Insights page of
 * any other player, and the preview of your own, where the caller passes no `ownCode`.
 * Settings also matches its pages that live elsewhere, and Organize the admin pages of a club.
 * Matches, Ratings and Rating history have no item, so they mark none. A club's own page marks Home.
 */
export function isCurrent(
	item: { href: string },
	pathname: string,
	ownCode: string | null = null
): boolean {
	const ownRatings = ownInsightsPage(pathname, ownCode);
	const inSettings = SETTINGS_PAGES.some((page) => under(pathname, page));
	if (item.href === '/') {
		return (
			pathname === '/' ||
			pathname === '/profile' ||
			ownRatings ||
			CLUB_PAGE.test(pathname) ||
			HOME_PAGES.some((page) => under(pathname, page))
		);
	}
	if (item.href === '/settings') return inSettings || under(pathname, item.href);
	if (inSettings) return false;
	if (item.href === '/players' && ownRatings) return false;
	if (item.href === ORGANIZE_ITEM.href && CLUB_ADMIN_PAGE.test(pathname)) return true;
	return under(pathname, item.href);
}

/**
 * True on every page the account menu reaches (Settings and the pages under it). The account
 * button and the Account tab look current there.
 */
export function accountCurrent(pathname: string): boolean {
	return isCurrent(SETTINGS_ITEM, pathname);
}

/** The signed-in player, for the account menu and the Account tab. Display only. */
export interface AccountInfo {
	/** The display name. */
	name: string;
	/**
	 * The first name, for the side nav button where room is short. Empty when the backend holds
	 * none, and the button then shows `name`.
	 */
	firstName?: string;
	/**
	 * Up to two letters: the avatar when the player has no picture, and while the picture loads or
	 * when it fails to load.
	 */
	initials: string;
	/** The player's own picture, the small size from the API. Left out when there is none. */
	picture?: string;
	/** Starts the sign out. It asks first when it would delete unsent matches. */
	signOut: () => void;
	/** A sign out or a deletion of the account is out: Sign out can't be pressed for now. */
	signOutHeld?: boolean;
}

/**
 * For a dialog opened from the account menu or sheet, which unmount when they close: send focus
 * back to the account button (side nav) or the Account tab (phone), whichever is on screen.
 * Pass it as the dialog's `onCloseAutoFocus`.
 */
export function focusAccountTrigger(event: Event): void {
	const triggers = document.querySelectorAll<HTMLElement>('[data-account-trigger]');
	const visible = [...triggers].find((el) => el.getClientRects().length > 0);
	if (!visible) return;
	event.preventDefault();
	visible.focus();
}
