export type NavIconName =
	| 'home'
	| 'notifications'
	| 'record'
	| 'matches'
	| 'ratings'
	| 'rankings'
	| 'players'
	| 'events'
	| 'profile'
	| 'settings';

export interface NavItem {
	icon: NavIconName;
	/** The label in the bottom tab bar. */
	label: string;
	/** The label in the side nav, where there is room for more words. */
	sideLabel: string;
	href:
		| '/'
		| '/record'
		| '/matches'
		| '/notifications'
		| '/ratings'
		| '/rankings'
		| '/players'
		| '/organizer'
		| '/profile'
		| '/settings';
}

/** Profile: second to last in the side nav and in the Menu sheet below 1024px. */
export const PROFILE_ITEM: NavItem = {
	icon: 'profile',
	label: 'Profile',
	sideLabel: 'Profile',
	href: '/profile'
};

/** Settings: after Profile in the side nav and in the Menu sheet. */
export const SETTINGS_ITEM: NavItem = {
	icon: 'settings',
	label: 'Settings',
	sideLabel: 'Settings',
	href: '/settings'
};

/**
 * The nav's pages. Below 1024px they are split into `TAB_ITEMS` and `menuItems`. The side nav adds
 * Notifications (`sideNavItems`).
 */
export const NAV_ITEMS: readonly NavItem[] = [
	{ icon: 'home', label: 'Home', sideLabel: 'Home', href: '/' },
	{ icon: 'record', label: 'Record', sideLabel: 'Record a match', href: '/record' },
	{ icon: 'matches', label: 'Matches', sideLabel: 'Matches', href: '/matches' },
	{ icon: 'ratings', label: 'Ratings', sideLabel: 'Ratings', href: '/ratings' },
	{ icon: 'rankings', label: 'Rankings', sideLabel: 'Rankings', href: '/rankings' },
	{ icon: 'players', label: 'Players', sideLabel: 'Players', href: '/players' },
	PROFILE_ITEM,
	SETTINGS_ITEM
];

/** The organizer area. Only an organizer member sees it (display only: the backend decides). */
export const ORGANIZER_ITEM: NavItem = {
	icon: 'events',
	label: 'Events',
	sideLabel: 'Events',
	href: '/organizer'
};

/** The side nav's entries: `NAV_ITEMS`, with Events before Profile for an organizer member. */
export function navItems(organizer: boolean): readonly NavItem[] {
	if (!organizer) return NAV_ITEMS;
	const profile = NAV_ITEMS.indexOf(PROFILE_ITEM);
	return [...NAV_ITEMS.slice(0, profile), ORGANIZER_ITEM, ...NAV_ITEMS.slice(profile)];
}

/**
 * Notifications. Below 1024px it is the bell in the top bar, so it is in neither the tab bar
 * nor the Menu sheet. From 1024px it is in the side nav, right after Home (`sideNavItems`).
 */
export const NOTIFICATIONS_ITEM: NavItem = {
	icon: 'notifications',
	label: 'Notifications',
	sideLabel: 'Notifications',
	href: '/notifications'
};

/** The side nav's entries: `navItems`, with Notifications right after Home. */
export function sideNavItems(organizer: boolean): readonly NavItem[] {
	const [home, ...rest] = navItems(organizer);
	return [home, NOTIFICATIONS_ITEM, ...rest];
}

/**
 * The name of the Notifications link: "Notifications, unread" while any notification is unread.
 * The nav shows a dot for it, never a number, so the only count in the nav is Home's "Needs you".
 */
export function notificationsName(unread: boolean): string {
	return unread ? 'Notifications, unread' : 'Notifications';
}

/** The pages the tab bar keeps below 1024px, for every player. The rest go in the Menu sheet. */
const TAB_HREFS: readonly NavItem['href'][] = ['/', '/record', '/matches', '/ratings'];

/** The tab bar's pages: Home, Record, Matches and Ratings. Menu comes after them. */
export const TAB_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((item) =>
	TAB_HREFS.includes(item.href)
);

/**
 * The Menu sheet's pages, in side nav order: Rankings, Players, Events for an organizer member,
 * then Profile and Settings.
 */
export function menuItems(organizer: boolean): readonly NavItem[] {
	return navItems(organizer).filter((item) => !TAB_HREFS.includes(item.href));
}

/**
 * Pages that belong to Settings although their path is not under /settings: the settings pages
 * that stayed under /profile, the signed-in devices page at /account/sessions (the new sign-in
 * email links there), and "Become an organizer" at /organizer/new.
 */
const SETTINGS_PAGES: readonly string[] = [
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
 * True when `pathname` is the item's page or a page under it. Home matches only `/`. Settings
 * also matches its pages that live elsewhere, and Profile and Events do not match them.
 */
export function isCurrent(item: NavItem, pathname: string): boolean {
	if (item.href === '/') return pathname === '/';
	const inSettings = SETTINGS_PAGES.some((page) => under(pathname, page));
	if (item.href === '/settings') return inSettings || under(pathname, item.href);
	if (inSettings) return false;
	return under(pathname, item.href);
}

/**
 * The Home link's name while matches need the player, such as "Home, 2 need you". The link
 * shows its label to the eye and this to screen readers, in place of the label. An `aria-label`
 * would do the same, but then the badge's digits count as visible text that the name must
 * contain. Null for any other item, or when nothing needs the player.
 */
export function needsYouName(item: NavItem, label: string, count: number): string | null {
	if (item.href !== '/' || count <= 0) return null;
	return count === 1 ? `${label}, 1 needs you` : `${label}, ${count} need you`;
}
