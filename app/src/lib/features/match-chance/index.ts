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
 *
 * The app works out no rating and no chance: the percentage, the ratings and the reliability levels
 * show as sent, and the other team's chance isn't shown. Copy says "estimate" and uses no betting
 * words (`copy.ts`, which a test checks).
 *
 * This feature imports find-players, players and record-match, which import each other as they
 * load. None of them may import this one.
 */
export { default as MatchChance } from './match-chance.svelte';
export { default as ChanceLink } from './chance-link.svelte';
export { chanceAvailable } from './services.js';
export { PAGE_NAME } from './copy.js';
