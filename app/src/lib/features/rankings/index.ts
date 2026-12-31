/**
 * Rankings: the established ratings in Singles or Doubles, best first, from `GET rankings`
 * (`list_rankings`, backend#436), everywhere or in the player's own region or city.
 *
 * - `RankingsPage` is the rankings part of Players (`/players`, under its search box): a Filter popover with the Format picker (Singles | Doubles, opening
 *   on Doubles) and the Area picker, then the list with its demonstration notice, Show more and the
 *   depth line, and a link to the privacy settings where players choose whether they appear. It
 *   takes the format and area to show and reports each pick with `onpick`, so the route keeps them
 *   in the address.
 * - The Area picker (`area.ts`, adapted from PR #451) offers Everywhere, the player's own region
 *   and their own city in it, from their details as the backend holds them (`ownPlace`): a
 *   select in the Filter popover, and none without a region. The place is sent back unchanged: the app never types, guesses or edits one,
 *   and asks no place search. An area with too few players comes back `area_too_small`, and the
 *   page offers the way back to everywhere.
 * - `RankingFeed` holds one ranking: `load(format, area)` reads the first page, `more()` appends
 *   the next at the number of entries read so far, and late answers for an older pick are
 *   dropped. Rows are shown as sent: the app sorts, ranks, filters and dedupes nothing, and never
 *   finds the viewer's place in the list. The backend decides who appears.
 * - Back and Forward show the rows the player left, however many Show more had loaded, with no new
 *   read (`kept-lists.ts` in players, frontend#861). The rows are in memory only, and the root
 *   layout drops them on a sign out and for another account.
 * - A club's page (`features/clubs`, frontend#993) shows the club's own ranking with a feed for each
 *   format, read with `listClubRankings`. `refresh()` is for it: the first page again after a change,
 *   with the rows as they are until then.
 * - `rankingAddress` and `parseRankingAddress` write and read the pick in the address
 *   (`?format=singles&area=city`, empty for Doubles everywhere). On Players the address also holds the search text (`?q=`). It keeps the choice,
 *   never the place, and a choice the player's place does not allow reads as everywhere.
 * - Every rank and rating is a demonstration figure, and nothing calls one an OPEN ranking or an
 *   OPEN rating.
 */
export {
	AREA_CHOICES,
	areaControl,
	areaFor,
	areaName,
	usableArea,
	type AreaChoice,
	type AreaControl
} from './area.js';
export { RankingFeed, type KeptRanking, type RankingFetcher } from './ranking-feed.svelte.js';
export {
	EVERYWHERE,
	RANKING_DEPTH,
	RANKING_FORMATS,
	parseRankingAddress,
	rankingAddress,
	type RankingArea,
	type RankingFormat,
	type RankingPage
} from './rankings.js';
export { listClubRankings, listRankings } from './services.js';
export { default as RankingsPage } from './rankings-page.svelte';
