export type NavIconName = 'home' | 'record' | 'players' | 'events' | 'settings';

export interface NavItem {
	icon: NavIconName;
	/** The label in the bottom tab bar. */
	label: string;
	/** The label in the side nav, where there is room for more words. */
	sideLabel: string;
	href: '/' | '/record' | '/players' | '/organizer' | '/settings';
}

/** Settings: the last item of the side nav and of the Menu sheet. */
export const SETTINGS_ITEM: NavItem = {
	icon: 'settings',
	label: 'Settings',
	sideLabel: 'Settings',
	href: '/settings'
};

/**
 * The nav's pages. Below 1024px they are split into `TAB_ITEMS` and `menuItems`. Matches,
 * Ratings, Profile and Notifications have no item: Home holds the profile and the ratings, and
 * the bell opens Notifications. Rankings is a view of Players, so it has none.
 */
export const NAV_ITEMS: readonly NavItem[] = [
	{ icon: 'home', label: 'Home', sideLabel: 'Home', href: '/' },
	{ icon: 'record', label: 'Record', sideLabel: 'Record a match', href: '/record' },
	{ icon: 'players', label: 'Players', sideLabel: 'Players', href: '/players' },
	SETTINGS_ITEM
];

/** The organizer area. Only an organizer member sees it (display only: the backend decides). */
export const ORGANIZER_ITEM: NavItem = {
	icon: 'events',
	label: 'Events',
	sideLabel: 'Events',
	href: '/organizer'
};

/** The side nav's entries: `NAV_ITEMS`, with Events before Settings for an organizer member. */
export function navItems(organizer: boolean): readonly NavItem[] {
	if (!organizer) return NAV_ITEMS;
	const settings = NAV_ITEMS.indexOf(SETTINGS_ITEM);
	return [...NAV_ITEMS.slice(0, settings), ORGANIZER_ITEM, ...NAV_ITEMS.slice(settings)];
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

/** The pages the tab bar keeps below 1024px, for every player. The rest go in the Menu sheet. */
const TAB_HREFS: readonly NavItem['href'][] = ['/', '/players'];

/** The tab bar's pages: Home and Players. Menu comes after them. */
export const TAB_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((item) =>
	TAB_HREFS.includes(item.href)
);

/** The Menu sheet's pages, in side nav order: Record a match, Events for an organizer member, Settings. */
export function menuItems(organizer: boolean): readonly NavItem[] {
	return navItems(organizer).filter((item) => !TAB_HREFS.includes(item.href));
}

/**
 * Pages that belong to Settings although their path is not under /settings: the settings pages
 * that stayed under /profile (Profile details too, which Settings > Account opens), the signed-in devices page at /account/sessions (the new sign-in
 * email links there), and "Become an organizer" at /organizer/new.
 */
const SETTINGS_PAGES: readonly string[] = [
	'/profile/details',
	'/profile/security',
	'/profile/two-factor',
	'/profile/privacy',
	'/profile/data',
	'/account/sessions',
	'/organizer/new'
];

const under = (pathname: string, base: string) =>
	pathname === base || pathname.startsWith(`${base}/`);

/**
 * True on the player's own Insights page, `/players/{code}/insights` (and its Every change and
 * Partners pages), which belongs to Home. Another player's page is under Players. The code is compared without case, so a typed
 * lower-case address matches too.
 */
function ownInsightsPage(pathname: string, ownCode: string | null): boolean {
	if (ownCode === null) return false;
	const match = /^\/players\/([^/]+)\/insights(?:\/(?:history|partners))?\/?$/.exec(pathname);
	if (!match) return false;
	try {
		return decodeURIComponent(match[1]).toUpperCase() === ownCode.toUpperCase();
	} catch {
		return false;
	}
}

/** Pages that belong to Home: the bell's Notifications page and the old profile address. */
const HOME_PAGES: readonly string[] = ['/notifications', '/profile/ratings'];

/**
 * True when `pathname` is the item's page or a page under it. Home is `/`, Notifications (the
 * bell's page) and the old profile addresses, which redirect to it.
 * Home also marks the player's own Insights page (pass `ownCode`), and Players the
 * Insights page of any other player.
 * Settings also matches its pages that live elsewhere. Matches, Ratings and Rating history have no
 * item, so they mark none.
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
			HOME_PAGES.some((page) => under(pathname, page))
		);
	}
	if (item.href === '/settings') return inSettings || under(pathname, item.href);
	if (inSettings) return false;
	if (item.href === '/players' && ownRatings) return false;
	return under(pathname, item.href);
}
