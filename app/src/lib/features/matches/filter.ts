import type { PageFetcher } from './list-view.svelte.js';
import { needsYou } from './needs-you.svelte.js';
import { listMatches, listMyMatches } from './services.js';

/**
 * The filters on Matches, in the order the pills show them. Each one shows a whole list, not
 * just what one page of the history holds.
 *
 * - `all` is every match the player is in, newest first.
 * - `needs-you` is the app's `needsYou` list: the matches to confirm and the held matches the
 *   player's side has not vouched for, oldest first. It is the same list as Home's "Needs you"
 *   and the nav badge, so it reads the awaiting-confirmation and holds lists in full and pages
 *   through the merged list here. The backend's `show=needs-you` counts a few holds differently,
 *   so it is not used yet.
 * - The rest are the backend's list of one state (`GET me/matches?show=`, backend#407), newest
 *   first. A match can be in more than one: a held confirmed match is in On hold and Confirmed.
 *
 * Besides `all`, the values are the schema's `MyMatchState`, in its order, and a test pins them
 * to it. The old links `?show=disputed` and `?show=on-hold` open their own pills.
 */
export const MATCH_FILTERS = [
	{ value: 'all', label: 'All' },
	{ value: 'needs-you', label: 'Needs you' },
	{ value: 'waiting', label: 'Waiting' },
	{ value: 'disputed', label: 'Disputed' },
	{ value: 'on-hold', label: 'On hold' },
	{ value: 'confirmed', label: 'Confirmed' },
	{ value: 'voided', label: 'Voided' }
] as const;

export type MatchFilter = (typeof MATCH_FILTERS)[number]['value'];

/** The filter in `?show=`. A missing or unknown value is `all`. */
export function filterFromSearch(search: URLSearchParams): MatchFilter {
	const raw = search.get('show');
	return MATCH_FILTERS.find((filter) => filter.value === raw)?.value ?? 'all';
}

/** How the filter reads on its pill and in the page title. */
export function filterLabel(filter: MatchFilter): string {
	return MATCH_FILTERS.find((option) => option.value === filter)!.label;
}

/**
 * The query string for a filter and page of Matches, such as `?show=needs-you&page=2`. The
 * defaults (`all`, page 1) are left out, so the plain address stays `/matches`.
 */
export function matchesQuery(filter: MatchFilter, page = 1): string {
	const search = new URLSearchParams();
	if (filter !== 'all') search.set('show', filter);
	if (page > 1) search.set('page', String(page));
	const query = search.toString();
	return query ? `?${query}` : '';
}

/** The empty state of a filter other than `all`, which has its own. */
export function emptyTitle(filter: Exclude<MatchFilter, 'all'>): string {
	switch (filter) {
		case 'needs-you':
			return 'Nothing to confirm or vouch for';
		case 'waiting':
			return 'No matches waiting on the other team';
		case 'disputed':
			return 'No disputed matches';
		case 'on-hold':
			return 'No matches on hold';
		case 'confirmed':
			return 'No confirmed matches';
		case 'voided':
			return 'No voided matches';
	}
}

/** Fetches one page of the list a filter shows. */
export function fetcherFor(filter: MatchFilter): PageFetcher {
	switch (filter) {
		case 'needs-you':
			// The app-wide list, on the app-wide cache, so the count here is the badge's count.
			return async (_player, offset, { limit }) => {
				await needsYou.load();
				if (needsYou.status === 'error') throw needsYou.error;
				const all = needsYou.matches;
				return { items: all.slice(offset, offset + limit), count: all.length };
			};
		case 'all':
			return (player, offset, options) => listMatches(player, offset, options);
		case 'waiting':
		case 'disputed':
		case 'on-hold':
		case 'confirmed':
		case 'voided':
			return (_player, offset, options) => listMyMatches([filter], offset, options);
	}
}
