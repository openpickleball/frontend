/**
 * Rankings: the established ratings in Singles or Doubles, best first, everywhere or in a region
 * or a city in it, from `GET rankings` (`list_rankings`, backend#436).
 *
 * - `RankingsPage` is the page at `ROUTES.rankings`: the Format picker (Singles | Doubles, opening
 *   on Doubles), the area form (Region and City as text, and Show everywhere once an area is
 *   set), then the list with its demonstration notice, Show more and the depth line, and a link
 *   to the privacy settings where players choose whether they appear. It takes the pick to open
 *   on and reports each pick with `onpick`, so the route keeps it in the address.
 * - `RankingFeed` holds one ranking: `load(format, area)` reads the first page, `more()` appends
 *   the next at the number of entries read so far, and late answers for an older pick are
 *   dropped. Rows are shown as sent: the app sorts, ranks, filters and dedupes nothing, and never
 *   finds the viewer's place. The backend decides who appears.
 * - `rankingAddress` and `parseRankingAddress` write and read the pick in the address
 *   (`?format=singles&region=...&city=...`, empty for Doubles everywhere).
 * - Every rank and rating is a demonstration figure, and nothing calls one an OPEN ranking or an
 *   OPEN rating.
 */
export { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
export {
	EVERYWHERE,
	RANKING_DEPTH,
	RANKING_FORMATS,
	parseRankingAddress,
	rankingAddress,
	type RankingArea,
	type RankingFormat
} from './rankings.js';
export { listRankings } from './services.js';
export { default as RankingsPage } from './rankings-page.svelte';
