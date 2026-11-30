import type { PageFetcher } from './list-view.svelte.js';
import { needsYou } from './needs-you.svelte.js';
import { listMatches, listMyMatches } from './services.js';

/**
 * The two lists on Matches, in the order the Show switch gives them.
 *
 * - `all` is every match the player is in, newest first. The status chips (`STATE_FILTERS`)
 *   narrow it.
 * - `needs-you` is the app's `needsYou` list: the matches to confirm and the held matches the
 *   player's side has not vouched for, oldest first. It is the same list as Home's "Needs you"
 *   and the nav badge, so it reads the awaiting-confirmation and holds lists in full and pages
 *   through the merged list here. The backend's `show=needs-you` counts a few holds differently,
 *   so it is not used yet (frontend#387). That is why Needs you is a list of its own, not a chip.
 */
export const MATCH_FILTERS = [
	{ value: 'all', label: 'All matches' },
	{ value: 'needs-you', label: 'Needs you' }
] as const;

export type MatchFilter = (typeof MATCH_FILTERS)[number]['value'];

/**
 * The status chips under All matches, in the order they show. Any number can be on, and a match
 * in any of them is listed: the backend's list (`GET me/matches`, backend#407) with `show` once
 * per chip. No chip on lists every match. A match can be in more than one state: a held confirmed
 * match is in On hold and Confirmed, and is listed once.
 *
 * With `needs-you`, the values are the schema's `MyMatchState`, in its order, and a test pins
 * them to it.
 */
export const STATE_FILTERS = [
	{ value: 'waiting', label: 'Waiting' },
	{ value: 'disputed', label: 'Disputed' },
	{ value: 'on-hold', label: 'On hold' },
	{ value: 'confirmed', label: 'Confirmed' },
	{ value: 'voided', label: 'Voided' }
] as const;

export type StateFilter = (typeof STATE_FILTERS)[number]['value'];

/** The list in `?show=`: `needs-you` when any `show` says so, else `all`. */
export function filterFromSearch(search: URLSearchParams): MatchFilter {
	return search.getAll('show').includes('needs-you') ? 'needs-you' : 'all';
}

/**
 * The chips that are on, from every `show` in the address, in chip order and each once. An
 * unknown value is ignored, and Needs you has no chips. So the old `?show=disputed` and
 * `?show=on-hold` links turn on their own chip.
 */
export function statesFromSearch(search: URLSearchParams): StateFilter[] {
	if (filterFromSearch(search) === 'needs-you') return [];
	const raw = search.getAll('show');
	return STATE_FILTERS.map(({ value }) => value).filter((value) => raw.includes(value));
}

/** How the list reads on its option of the Show switch. */
export function filterLabel(filter: MatchFilter): string {
	return MATCH_FILTERS.find((option) => option.value === filter)!.label;
}

/** The chips that are on, as words: "Disputed", "Disputed or On hold", "Waiting, Disputed or Voided". */
export function statesLabel(states: readonly StateFilter[]): string {
	const labels = STATE_FILTERS.filter(({ value }) => states.includes(value)).map(
		({ label }) => label
	);
	if (labels.length <= 1) return labels[0] ?? '';
	return `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}`;
}

/**
 * The query string for a list, its chips and a page of Matches, such as
 * `?show=disputed&show=on-hold&page=2`. The defaults (All matches, no chip, page 1) are left
 * out, so the plain address stays `/matches`. Needs you has no chips.
 */
export function matchesQuery(
	filter: MatchFilter,
	page = 1,
	states: readonly StateFilter[] = []
): string {
	const search = new URLSearchParams();
	if (filter === 'needs-you') search.append('show', filter);
	else {
		for (const { value } of STATE_FILTERS) if (states.includes(value)) search.append('show', value);
	}
	if (page > 1) search.set('page', String(page));
	const query = search.toString();
	return query ? `?${query}` : '';
}

/**
 * The empty state of Needs you, or of All matches with chips on. All matches with no chip has its
 * own. One chip names its state, several say so together.
 */
export function emptyTitle(filter: 'needs-you' | readonly StateFilter[]): string {
	if (filter === 'needs-you') return 'Nothing to confirm or vouch for';
	if (filter.length > 1) return 'No matches with these statuses';
	switch (filter[0]) {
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
		default:
			return 'No matches yet';
	}
}

/**
 * Fetches one page of a list. For `all`, `states` gives the chips that are on, read at each
 * fetch, so one list follows the chips: the history with none, the backend's state list with any.
 */
export function fetcherFor(
	filter: MatchFilter,
	states: () => readonly StateFilter[] = () => []
): PageFetcher {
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
			return (player, offset, options) => {
				const chosen = states();
				return chosen.length === 0
					? listMatches(player, offset, options)
					: listMyMatches(chosen, offset, options);
			};
	}
}
