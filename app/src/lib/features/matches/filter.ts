import type { MatchFormat } from '#lib/domain/index.js';
import type { PageFetcher } from './list-view.svelte.js';
import { needsYou } from './needs-you.svelte.js';
import { listMyMatches } from './services.js';

/**
 * The filter pills on Matches, one row, in the order they show. Any number can be on.
 *
 * - No pill on, or every pill on, lists every match the player is in, newest first: every match
 *   has exactly one `viewer_state`, so the six pills together are every match.
 * - Needs you alone is the app-wide `needsYou` list, the backend's `show=needs-you`, oldest first.
 *   It is the same list and count as the bell's badge and the Notifications "Needs you" row.
 * - Any other choice is the backend's list (`GET me/matches`, backend#407), with `show` once per
 *   pill, newest first. A match in any of them is listed once.
 *
 * The values are the schema's `MyMatchState`, and a test pins them to it.
 */
export const STATE_FILTERS = [
	{ value: 'needs-you', label: 'Needs you' },
	{ value: 'waiting', label: 'Waiting' },
	{ value: 'on-hold', label: 'On hold' },
	{ value: 'disputed', label: 'Disputed' },
	{ value: 'confirmed', label: 'Confirmed' },
	{ value: 'voided', label: 'Voided' }
] as const;

export type StateFilter = (typeof STATE_FILTERS)[number]['value'];

/**
 * The Format pick on Matches (frontend#649), above Status: All, Doubles or Singles. All is no
 * pick, so the address has no `format` and the API gets none. Doubles then Singles, as everywhere.
 */
export const FORMAT_FILTERS = [
	{ value: 'all', label: 'All' },
	{ value: 'doubles', label: 'Doubles' },
	{ value: 'singles', label: 'Singles' }
] as const;

/** The format in `?format=`, or null for All. An unknown value is All, so a stale link still opens. */
export function formatFromSearch(search: URLSearchParams): MatchFormat | null {
	const raw = search.get('format');
	return raw === 'doubles' || raw === 'singles' ? raw : null;
}

/** The format as a word for titles: "Doubles", "Singles", or nothing for All. */
export function formatLabel(format: MatchFormat | null): string {
	return FORMAT_FILTERS.find(({ value }) => value === format)?.label ?? '';
}

/** True when the pills that are on list every match: none, or all of them. */
export function listsEveryMatch(states: readonly StateFilter[]): boolean {
	return states.length === 0 || STATE_FILTERS.every(({ value }) => states.includes(value));
}

/**
 * The pills that are on, from every `show` in the address, in pill order and each once. An
 * unknown value is ignored, so old `?show=needs-you`, `?show=disputed` and `?show=on-hold` links
 * turn on their own pill.
 */
export function statesFromSearch(search: URLSearchParams): StateFilter[] {
	const raw = search.getAll('show');
	return STATE_FILTERS.map(({ value }) => value).filter((value) => raw.includes(value));
}

/** The pills that are on, as words: "Disputed", "Disputed or On hold", "Waiting, Disputed or Voided". */
export function statesLabel(states: readonly StateFilter[]): string {
	const labels = STATE_FILTERS.filter(({ value }) => states.includes(value)).map(
		({ label }) => label
	);
	if (labels.length <= 1) return labels[0] ?? '';
	return `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}`;
}

/**
 * The query string for the pills, the format and a page of Matches, such as
 * `?format=doubles&show=disputed&show=on-hold&page=2`. The defaults (no pill, All formats, page 1)
 * are left out, so the plain address stays `/matches`.
 */
export function matchesQuery(
	states: readonly StateFilter[] = [],
	page = 1,
	format: MatchFormat | null = null
): string {
	const search = new URLSearchParams();
	if (format) search.set('format', format);
	for (const { value } of STATE_FILTERS) if (states.includes(value)) search.append('show', value);
	if (page > 1) search.set('page', String(page));
	const query = search.toString();
	return query ? `?${query}` : '';
}

/**
 * The empty state when pills are on. Every match (`listsEveryMatch`) has its own. One pill names
 * its state, several say so together.
 */
export function emptyTitle(
	states: readonly StateFilter[],
	format: MatchFormat | null = null
): string {
	if (format) {
		const word = formatLabel(format);
		if (listsEveryMatch(states)) return `No ${word} matches yet`;
		return `No ${word} matches with ${states.length > 1 ? 'these statuses' : 'this status'}`;
	}
	if (states.length > 1) return 'No matches with these statuses';
	switch (states[0]) {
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
		default:
			return 'No matches yet';
	}
}

/**
 * Fetches one page of Matches for the pills that are on, read at each fetch, so one list follows
 * the pills and format, and a newer choice wins over an older answer.
 */
export function fetcherFor(
	states: () => readonly StateFilter[],
	format: () => MatchFormat | null = () => null
): PageFetcher {
	return async (_player, offset, options) => {
		const chosen = states();
		const picked = format();
		// No format pick adds nothing to the options.
		const withFormat = picked ? { ...options, format: picked } : options;
		// Every match too comes from `GET me/matches` (with no `show`), which carries each match's
		// rating change. The history is always the signed-in player's own.
		if (listsEveryMatch(chosen)) return listMyMatches([], offset, withFormat);
		// The app-wide list holds every format, so a format pick reads the backend's list instead.
		if (picked === null && chosen.length === 1 && chosen[0] === 'needs-you') {
			// The app-wide list, on the app-wide cache, so the count here is the badge's count.
			const all = await needsYou.read();
			return { items: all.slice(offset, offset + options.limit), count: all.length };
		}
		return listMyMatches(chosen, offset, withFormat);
	};
}
