/**
 * Find players: the name search that the Players page and Record a match share.
 *
 * - `searchPlayers(query, options?)` calls `GET /api/v1/players/search` and answers a
 *   `SearchResult`, never a throw, except for a cancelled request. `MIN_SEARCH_LENGTH` is the
 *   shortest text it sends.
 * - `looksLikeCode(text)`: text that looks like an OPEN Code, whole or part, is not a name.
 * - `parseRetryAfter(value)` reads a 429's `Retry-After`, and `waitText(seconds)` says the wait in
 *   a few plain words ("in a minute", "in 3 hours").
 */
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
