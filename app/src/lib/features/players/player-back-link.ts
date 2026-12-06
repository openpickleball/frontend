/**
 * Where a player page's back link goes. The same shape as the match page's target
 * (`features/matches/back-link.ts`): `href` is always a real address, and `back` is true when a
 * plain click can go back in history instead.
 */
export type PlayerBackTarget = { href: string; label: string; back: boolean };

/** The navigation that opened the page, as `afterNavigate` gives it. */
export type PlayerArrival = {
	type: string;
	from: { route: { id: string | null }; url: URL } | null;
};

/** The resolved addresses of Profile and Players, so this file needs no `$app` import. */
export type PlayerBackPaths = { profile: string; players: string };

// Navigations that add a history entry after the page they came from. `popstate` may come from a
// page after this one, and `enter` has no page before.
const PUSHED = new Set(['link', 'goto', 'form']);

/**
 * Where a player page's back link goes.
 *
 * - From Profile: "Profile".
 * - From Players: "Players", with its search.
 * - From the Rankings view of Players: "Rankings", with the view, format and area in its address.
 * - From a match or another player's profile: "Back", to that page.
 * - Anything else, such as a shared link or a reload: "Players", as a plain link.
 */
export function playerBackTarget(arrival: PlayerArrival, paths: PlayerBackPaths): PlayerBackTarget {
	const fallback: PlayerBackTarget = { href: paths.players, label: 'Players', back: false };
	const { from } = arrival;
	if (!from) return fallback;
	const back = PUSHED.has(arrival.type);
	switch (from.route.id) {
		case '/profile':
			return { href: paths.profile, label: 'Profile', back };
		case '/players': {
			// Rankings is a view of Players, so the label says which view the player came from.
			const label = from.url.searchParams.get('view') === 'rankings' ? 'Rankings' : 'Players';
			return { href: `${paths.players}${from.url.search}`, label, back };
		}
		case '/matches/[code]':
		case '/players/[code]':
		case '/players/[code]/ratings':
			return { href: `${from.url.pathname}${from.url.search}`, label: 'Back', back };
		default:
			return fallback;
	}
}
