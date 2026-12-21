/**
 * Same teams again: before a player's new match is recorded, ask whether two teams played twice on
 * one day, or one match is being reported twice (frontend#783, backend ADR 0148). The app never says
 * it for the player. It uses only api, domain and ui, so any feature can use it.
 *
 * How a page uses it
 *
 * - Send a player's own new match only with `sendReport(body)`. It resolves to `recorded`, or to
 *   `ask` with the earlier matches, when nothing was recorded. It throws an `AppError` otherwise.
 *   Pass `stillMine`, which says whether the same player is still signed in: it is asked right
 *   before the post, and when they left, nothing is sent and the answer is `stopped`. Do nothing
 *   then. `submitMatch` and `OfflineQueue` pass their own.
 * - On `ask`, show `SameTeamsQuestion` with those matches. It takes props only.
 * - On Yes, add the codes with the domain's `withNamed` and send again. Keep the list for as long as
 *   the match has the same teams and date, so a retry names the same ones.
 * - On No, send nothing and open `earlier[0]`: the one with the same scores, else the newest.
 *
 * `RecordForm` (`features/record-match`) does this for a form and `OfflineQueue`
 * (`features/offline`) for a match sent later, each with no markup, so another page can use either.
 *
 * - `findEarlierReports(lineup)`: the reports players already made for two teams and a day.
 * - `EARLIER_READ`: that read, for the list of background reads in the root layout.
 * - `ownScores(match, own)`: "11-6, 8-11", the points of the player's team first.
 * - For a page that words the question in its own markup (Simple view, frontend#761): `QUESTION`,
 *   `YES`, `NO`, `ANSWERS_NOTE`, `STANDING`, `alreadyThere(count)` and `whoPlayed(match, own)`, the
 *   same words `SameTeamsQuestion` uses.
 */
export { default as SameTeamsQuestion } from './components/same-teams-question.svelte';
export {
	ANSWERS_NOTE,
	NO,
	QUESTION,
	STANDING,
	YES,
	alreadyThere,
	ownScores,
	whoPlayed
} from './copy.js';
export { EARLIER_READ, findEarlierReports, type Lineup } from './earlier.js';
export {
	reportOfBody,
	sendReport,
	type NewReport,
	type SendOptions,
	type SendResult
} from './send.js';
