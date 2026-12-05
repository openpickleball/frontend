import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { FormatPick, myCode, parseFormat } from '#lib/features/players/index.js';

/** The two pages that share the pick through the address. */
export type FormatPage = '/ratings' | '/ratings/history';

/**
 * The pick for the Ratings tab or the Rating history page, on the format in the address
 * (`?format=`, which the page's `load` reads), else Doubles > Overall (frontend#408). The address
 * is the source of truth: each pick replaces it with a real navigation, with no new history
 * entry, and the pick follows it after any navigation (a nav link, Back, Forward). So the link
 * between the two pages, a back link from a match, browser Back and a reload all keep it. Call it
 * while a route component initialises, with a getter for the address's format. It lives with the
 * routes because it needs the router.
 */
export function addressPick(path: FormatPage, format: () => string | null): FormatPick {
	const pick = new FormatPick({ format: untrack(format), division: () => myCode.division });

	// The pick follows the address. A pick on the page changes the address to match, so this
	// only moves the pick when a navigation brings another format.
	$effect(() => {
		const wanted = parseFormat(format()) ?? 'doubles';
		untrack(() => pick.pick(wanted));
	});

	// A pick still on its way counts, so a quick second pick is never skipped.
	let pending: string | null = null;
	$effect(() => {
		const query = pick.query;
		// Until the player is read, their division is not known, so a division in the address
		// would read as Overall and be dropped.
		if (myCode.code === null) return;
		untrack(() => {
			if (query === (pending ?? page.url.search)) return;
			pending = query;
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the pick's query is added
			void goto(`${resolve(path)}${query}`, { replace: true, reset: false }).finally(() => {
				if (pending === query) pending = null;
			});
		});
	});
	return pick;
}
