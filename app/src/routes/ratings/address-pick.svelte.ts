import { untrack } from 'svelte';
import { replaceState } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { FormatPick, myCode } from '#lib/features/players/index.js';

/** The two pages that share the pick through the address. */
export type FormatPage = '/ratings' | '/ratings/history';

/**
 * The pick for the Ratings tab or the Rating history page, opening on `format`, the one in the
 * address (`?format=`, which the page's `load` reads), else Doubles > Overall (frontend#408). Each
 * pick then replaces the address, with no new history entry, so the link between the two pages, a
 * back link from a match and a reload all keep it. Call it while a route component initialises.
 * It lives with the routes because it needs the router.
 */
export function addressPick(path: FormatPage, format: string | null): FormatPick {
	const pick = new FormatPick({ format, division: () => myCode.division });
	$effect(() => {
		const query = pick.query;
		// Until the player is read, their division is not known, so a division in the address
		// would read as Overall and be dropped.
		if (myCode.code === null) return;
		// The browser's address, not `page.url`, which a shallow replaceState leaves as it was.
		untrack(() => {
			if (location.search === query) return;
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the pick's query is added
			replaceState(`${resolve(path)}${query}`, page.state);
		});
	});
	return pick;
}
