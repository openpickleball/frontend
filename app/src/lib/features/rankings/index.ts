/**
 * Rankings: the established ratings in Singles or Doubles, best first, from `GET rankings`
 * (`list_rankings`, backend#436), everywhere or in the player's own region or city.
 *
 * - `RankingsPage` is the Rankings view of Players (`/players?view=rankings`): the Format picker (Singles | Doubles, opening
 *   on Doubles), the Area picker, then the list with its demonstration notice, Show more and the
 *   depth line, and a link to the privacy settings where players choose whether they appear. It
 *   takes the format and area to show and reports each pick with `onpick`, so the route keeps them
 *   in the address.
 * - The Area picker (`area.ts`, adapted from PR #451) offers Everywhere, the player's own region
 *   and their own city in it, from their details as the backend holds them (`ownPlace`): a
 *   segmented control while the names fit a 320px phone (`AREA_BUDGET`), else a select, and none
 *   without a region. The place is sent back unchanged: the app never types, guesses or edits one,
 *   and asks no place search. An area with too few players comes back `area_too_small`, and the
 *   page offers the way back to everywhere.
 * - `RankingFeed` holds one ranking: `load(format, area)` reads the first page, `more()` appends
 *   the next at the number of entries read so far, and late answers for an older pick are
 *   dropped. Rows are shown as sent: the app sorts, ranks, filters and dedupes nothing, and never
 *   finds the viewer's place in the list. The backend decides who appears.
 * - `rankingAddress` and `parseRankingAddress` write and read the pick in the address
 *   (`?format=singles&area=city`, empty for Doubles everywhere). `playersAddress` and `parsePlayersView` add the view: `/players?view=rankings&format=singles`. The address keeps the choice,
 *   never the place, and a choice the player's place does not allow reads as everywhere.
 * - Every rank and rating is a demonstration figure, and nothing calls one an OPEN ranking or an
 *   OPEN rating.
 */
export {
	AREA_BUDGET,
	AREA_CHOICES,
	areaControl,
	areaFor,
	areaName,
	usableArea,
	type AreaChoice,
	type AreaControl
} from './area.js';
export { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
export {
	EVERYWHERE,
	RANKING_DEPTH,
	RANKING_FORMATS,
	parsePlayersView,
	parseRankingAddress,
	playersAddress,
	rankingAddress,
	type PlayersView,
	type RankingArea,
	type RankingFormat
} from './rankings.js';
export { listRankings } from './services.js';
export { default as RankingsPage } from './rankings-page.svelte';
