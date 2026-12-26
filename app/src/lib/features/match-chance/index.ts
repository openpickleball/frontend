/**
 * Check your chance: your team's estimated chance to win a match, from `GET me/match-prediction`
 * (frontend#804, backend ADR 0146, `plans/match-chance/`). Yours only, because the backend answers
 * only about a match you play in.
 *
 * - `MatchChance` is the page's form and answer. Give it your own code and name, and the page's
 *   picked format. Players are picked with the record form's slots (`PlayerSlot`, driven by a
 *   `RecordForm` with no draft store, queue or submit). A question is asked only by a press, and
 *   the answer goes, a late one too, once a player or the format changes. The players and the
 *   answer are never in the address, the browser's storage or a log.
 * - `ChanceLink` is the way in on your own Insights. Show it only while `chanceAvailable(own)` is
 *   `on`: the backend can have estimates turned off.
 * - Under a percentage, `MatchChance` lets you try a finished score and see what it would do to your
 *   own rating (`score-change.svelte`, frontend#806, `GET me/rating-simulation`, backend ADR 0160,
 *   `plans/score-rating-change/`). The backend can have that turned off by itself, and then nothing
 *   shows. An answer goes once anything it was asked for changes, and the typed score stays.
 * - `EvenTeams` is Find even teams (frontend#916, `plans/even-teams/`): pick three players, and see
 *   the three ways to split, the most even first. `EvenTeamsLink` is the way in, in `MatchChance`'s
 *   `after`, which shows nothing while estimates are off.
 *
 * The app works out no rating, change or chance: the percentage, the change, the ratings and the
 * reliability levels show as sent. The other team's chance and your new rating aren't shown. Copy says "estimate" and uses no betting
 * words (`copy.ts`, which a test checks).
 *
 * This feature imports find-players, players and record-match, which import each other as they
 * load. None of them may import this one.
 */
export { default as MatchChance } from './match-chance.svelte';
export { default as ChanceLink } from './chance-link.svelte';
export { chanceAvailable } from './services.js';
export { default as EvenTeams } from './even-teams.svelte';
export { default as EvenTeamsLink } from './even-teams-link.svelte';
export { EVEN_FORMAT_HINT, EVEN_NAME, PAGE_NAME } from './copy.js';
