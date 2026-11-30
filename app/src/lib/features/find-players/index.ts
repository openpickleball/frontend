/**
 * Find players: the name search that the Players page and Record a match share.
 *
 * - `searchPlayers(query, options?)` calls `GET /api/v1/players/search` and answers a
 *   `SearchResult`, never a throw, except for a cancelled request. `MIN_SEARCH_LENGTH` is the
 *   shortest text it sends.
 * - `looksLikeCode(text)`: text that looks like an OPEN Code, whole or part, is not a name.
 * - `parseRetryAfter(value)` reads a 429's `Retry-After`, and `waitText(seconds)` says the wait in
 *   a few plain words ("in a minute", "in 3 hours").
 * - `lookupPlayer(code, options?)` finds the player with a whole OPEN code through
 *   `fetchPlayerProfile`, and answers a `SearchResult` the same way: one player, or none on a 404.
 * - `PlayerSearch` is the search as the player types, built with runes: it waits for a pause,
 *   keeps only the newest answer and waits out a 429. `messages` sets its wording, and `code`
 *   looks up a whole OPEN code (and hints at part of one) instead of searching it as a name.
 *
 * Keep the order of the exports below. Players imports record-match, which extends
 * `PlayerSearch` as it loads, and this feature imports players (`lookup.ts`, the page). So the
 * search and the engine are exported first, and nothing above them may import players.
 * `load-order.test.ts` checks it.
 */
export {
	PlayerSearch,
	SEARCH_DELAY,
	nameMatches,
	type CodeSearch,
	type PlayerSearchOptions,
	type SearchMessages,
	type SearchStatus
} from './player-search.svelte.js';
export {
	MIN_SEARCH_LENGTH,
	SEARCH_LIMIT,
	looksLikeCode,
	parseRetryAfter,
	searchPlayers,
	waitText,
	type PlayerHit,
	type SearchFailure,
	type SearchFn,
	type SearchOptions,
	type SearchResult
} from './search.js';
export { lookupPlayer } from './lookup.js';
