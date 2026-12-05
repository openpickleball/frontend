/**
 * Rankings: the page at `ROUTES.rankings` (frontend#449).
 *
 * - `fetchRankings(format, area, offset?)` reads `GET /api/v1/rankings` and answers a
 *   `RankingPage`. The backend ranks, orders and leaves out players who left rankings. The app
 *   shows its list as it is and never works out a rank.
 * - `RankingsView` holds the ranking on screen, a page at a time, and drops stale answers.
 * - `areaChoices(region, city)` picks the Area control: a segmented control while the names fit a
 *   320px phone, a select when they are long, none without a region. `areaFor` makes the query.
 * - `RankingsPage` is the page body. Every ranking is a demonstration ranking while the rating
 *   engine is a demonstration package, and the page says so.
 */
export { AREA_BUDGET, areaChoices, areaFor, type AreaChoices, type AreaValue } from './area.js';
export {
	DEPTH,
	PAGE_SIZE,
	fetchRankings,
	formatAsOf,
	toRankingPage,
	type RankingArea,
	type RankingEntry,
	type RankingPage
} from './rankings.js';
export { RankingsView, type RankingsStatus } from './rankings-view.svelte.js';
export { default as RankingsPage } from './rankings-page.svelte';
