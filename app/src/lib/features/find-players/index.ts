/**
 * Find players: the Players page, and the name search it shares with Record a match.
 *
 * - `searchPlayers(query, options?)` calls `GET /api/v1/players/search` and answers a
 *   `SearchResult`, never a throw, except for a cancelled request. `MIN_SEARCH_LENGTH` is the
 *   shortest text it sends.
 * - `looksLikeCode(text)`: text that looks like an OPEN code, whole or part, is not a name.
 * - `parseRetryAfter(value)` reads a 429's `Retry-After`.
 * - `lookupPlayer(code, options?)` finds the player with a whole OPEN code through
 *   `fetchPlayerProfile`, and answers a `SearchResult` the same way: one player, or none on a 404.
 * - `PlayerSearch` is the search as the player types, built with runes: it waits for a pause,
 *   keeps only the newest answer and waits out a 429. `messages` sets its wording, and `code`
 *   looks up a whole OPEN code (and hints at part of one) instead of searching it as a name.
 *
 * - `PlayersSearch` is the search part of the Players page at `ROUTES.players` (the page owns the
 *   h1): the search field, a polite status line (how many were found, or why nobody is shown) and
 *   the players as links to their profiles, each with initials and the display name. Bind `query`
 *   to keep the text, as the route's snapshot does for Back.
 * - `SimpleFindPlayer` is the same page in Simple view (frontend#762): one field and a Search
 *   button, a search only on the press, the address's `?q=` as its text (`query`, with `onsearch`
 *   to change it), and one large link per player with the Doubles rating where it was sent.
 * - `loadPlayersByPlace` loads the search by place of the same page (frontend#1000), for `Late`: a
 *   city or a whole region, a name if the player likes, and a search only on a press. Bind `name`
 *   to carry it to the other search. It is not in the first download, and it imports the sign-up
 *   form's city field, so exporting it here would close an import cycle.
 * - `InviteFriend` and `SimpleInvite` are the invite for a friend who isn't on OPEN yet
 *   (frontend#899), for a page to show while `PlayerSearch.nameNotFound` is true, under its
 *   message and `INVITE_HELP`. A press shares a fixed message and the player's own profile link,
 *   or copies them. Neither knows the name that was searched.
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
	type PlayerHit,
	type SearchFailure,
	type SearchFn,
	type SearchOptions,
	type SearchResult
} from './search.js';
export { lookupPlayer } from './lookup.js';
export { INVITE_HELP } from './invite.svelte.js';
export { default as InviteFriend } from './invite-friend.svelte';
export { default as SimpleInvite } from './simple-invite.svelte';
export { default as PlayersSearch } from './players-search.svelte';
export { default as SimpleFindPlayer } from './simple-find-player.svelte';
/** The search by place, whose code loads when it is first opened. */
export const loadPlayersByPlace = () => import('./players-by-place.svelte');
