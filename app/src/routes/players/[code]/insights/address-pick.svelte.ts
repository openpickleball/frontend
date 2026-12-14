import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { FormatPick, parseFormat, previewQuery } from '#lib/features/players/index.js';

/**
 * The pick for an Insights page, Singles or Doubles, on the format in the address
 * (`?format=`, which the page's `load` reads), else Doubles (frontend#408). The address is the
 * source of truth: each pick replaces it with a real navigation, with no new history entry, and
 * the pick follows it after any navigation (a link, Back, Forward), so a reload, the profile's
 * link and the back link from a match keep it. Call it while a route
 * component initialises, with a getter for the page's resolved path and one for the address's
 * format. `preview` says whether the address asks for the preview (`?preview=1`), which a pick
 * keeps. It lives with the route because it needs the router.
 */
export function addressPick(
	path: () => string,
	format: () => string | null,
	preview: () => boolean = () => false
): FormatPick {
	const pick = new FormatPick({ format: untrack(format), breakdown: false });

	// The pick follows the address. A pick on the page changes the address to match, so this
	// only moves the pick when a navigation brings another format.
	$effect(() => {
		const wanted = parseFormat(format()) ?? 'doubles';
		untrack(() => pick.pick(wanted));
	});

	// A pick still on its way counts, so a quick second pick is never skipped.
	let pending: string | null = null;
	$effect(() => {
		const query = previewQuery(pick.query, preview());
		const target = path();
		untrack(() => {
			if (query === (pending ?? page.url.search)) return;
			pending = query;
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved by the page, then the pick's query is added
			void goto(`${target}${query}`, { replace: true, reset: false }).finally(() => {
				if (pending === query) pending = null;
			});
		});
	});
	return pick;
}
