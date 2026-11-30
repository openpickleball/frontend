export type NavIconName =
	'home' | 'record' | 'matches' | 'ratings' | 'players' | 'events' | 'profile';

export interface NavItem {
	icon: NavIconName;
	/** The label in the bottom tab bar. */
	label: string;
	/** The label in the side nav, where there is room for more words. */
	sideLabel: string;
	href: '/' | '/record' | '/matches' | '/ratings' | '/players' | '/organizer' | '/profile';
}

/** Profile: last in the side nav, and last in the Menu sheet below 1024px. */
export const PROFILE_ITEM: NavItem = {
	icon: 'profile',
	label: 'Profile',
	sideLabel: 'Profile',
	href: '/profile'
};

/** The side nav's entries. Below 1024px they are split into `TAB_ITEMS` and `menuItems`. */
export const NAV_ITEMS: readonly NavItem[] = [
	{ icon: 'home', label: 'Home', sideLabel: 'Home', href: '/' },
	{ icon: 'record', label: 'Record', sideLabel: 'Record a match', href: '/record' },
	{ icon: 'matches', label: 'Matches', sideLabel: 'Matches', href: '/matches' },
	{ icon: 'ratings', label: 'Ratings', sideLabel: 'Ratings', href: '/ratings' },
	{ icon: 'players', label: 'Players', sideLabel: 'Players', href: '/players' },
	PROFILE_ITEM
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

/** The pages the tab bar keeps below 1024px, for every player. The rest go in the Menu sheet. */
const TAB_HREFS: readonly NavItem['href'][] = ['/', '/record', '/matches', '/ratings'];

/** The tab bar's pages: Home, Record, Matches and Ratings. Menu comes after them. */
export const TAB_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((item) =>
	TAB_HREFS.includes(item.href)
);

/**
 * The Menu sheet's pages, in side nav order: Players, Events for an organizer member, then
 * Profile.
 */
export function menuItems(organizer: boolean): readonly NavItem[] {
	return navItems(organizer).filter((item) => !TAB_HREFS.includes(item.href));
}

/**
 * Settings pages under Profile whose path is elsewhere: the signed-in devices page is at
 * /account/sessions because the new sign-in email links there.
 */
const PROFILE_PAGES: readonly string[] = ['/account/sessions'];

const under = (pathname: string, base: string) =>
	pathname === base || pathname.startsWith(`${base}/`);

/**
 * True when `pathname` is the item's page or a page under it. Home matches only `/`, and
 * Profile also matches its settings pages that live elsewhere.
 */
export function isCurrent(item: NavItem, pathname: string): boolean {
	if (item.href === '/') return pathname === '/';
	if (item.href === '/profile' && PROFILE_PAGES.some((page) => under(pathname, page))) return true;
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
