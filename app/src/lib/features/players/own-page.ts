/** The player's own pages by title, and what each says failed to load. */
const WHAT: Record<string, string> = {
	Home: 'Your profile',
	Matches: 'Your matches',
	Insights: 'Your insights',
	'Rating history': 'Your rating history',
	Partners: 'Your partners',
	'Season recap': 'Your season recap',
	'Month recap': 'Your month recap',
	'Event recap': 'Your event recap'
};

/**
 * What the player's own page calls itself while it loads or when it fails, since the name is not
 * here yet: its title, and the start of "Your matches didn't load.". Never "Player" or "This player".
 */
export function ownPage(pageName = 'Home'): { title: string; what: string } {
	return { title: pageName, what: WHAT[pageName] ?? 'This page' };
}
