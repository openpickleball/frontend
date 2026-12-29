/**
 * Record a match, or correct one: the form and the service behind it.
 *
 * For pages:
 * - `RecordMatchForm`: the whole form. Give it the player's own code (`myCode.code`, which comes
 *   from the backend) and an `onrecorded` callback. The form does not load the player's own
 *   code itself, so the page wires it. It does use find-players, for the name search and for the
 *   name behind a typed code (`lookupPlayer`, see `code-names.ts`), and find-players reads
 *   profiles from players. So read `lookupPlayer` only when called, never as a module loads.
 *   It validates inline, maps the server's 422 errors onto its fields, and shows the duplicate
 *   notices itself. With no connection it keeps the match on the device instead
 *   (`queueMatch`, `features/offline`, frontend#33) and calls `onqueued`. When players already
 *   reported a match of these teams on that day, it asks whether this is another one
 *   (`features/same-teams`, frontend#783), and calls `onsame` with that match when the player says it
 *   is the same. Without its markup, use `RecordForm`: `question`, `answerAgain(...)` for Yes and
 *   `sameMatchCode` for No. A correction never asks. A correction is never
 *   queued: it shows the offline notice. Pass `fixing` to start from a queued match the backend
 *   refused, with its field errors shown. It keeps what the player entered in `sessionStorage` (per own code) until the match is recorded, so a reload or a
 *   stray tap does not lose it. See `draft.ts`.
 * - Pass `correcting={{ code, draft }}` to correct a pending or disputed match instead
 *   (backend#267). `correctionDraft(match, own)` gives the starting values, or null when the
 *   match can't be corrected from the app (the player is not in it, or a player is hidden). The
 *   players and format stay fixed, nothing is kept in `sessionStorage`, and the backend's 404 and
 *   409 read as a correction's: a 404 is, in practice, a match played at an event, which only its
 *   organizer can change. `onrecorded` gets the correction, a new match with a new code.
 * - Pass `settling={{ code, draft, name }}` to settle a dispute as the Event's organizer by
 *   correcting the match (`correctDisputedMatch`). `own` is then the first team's first player
 *   and `name` theirs, since the organizer plays in neither team. It is a correction (players and
 *   format fixed, nothing kept, never queued), the teams read "First team" and "Second team", it
 *   asks for a reason, and there is no player check. Its 404 and 409 read as a settle's
 *   (`SETTLE_NOT_FOUND_MESSAGE`, `SETTLE_CONFLICT_MESSAGE`), with "Back to disputes", and go to
 *   `onrefused`. `onrecorded` gets the correction, confirmed. Add `voided: true` for a match whose
 *   void is disputed: it sends `correctDisputedVoid`, and its words keep the void.
 * - Pass `organizer` (`OrganizerForm`) for an Event's organizer adding or correcting one of its
 *   matches, with no `own`: the first player is a slot like the others, so every player and the
 *   format can change, and nothing says "you". It starts from `organizerDraft(match)`, where a
 *   hidden player's slot is empty, or `blankOrganizerDraft(date)`. The page sends the match and
 *   words what went wrong. Nothing is kept or queued, and once sending again would fail the same
 *   way the button goes.
 * - `correctDisputedMatch(code, draft, reason, options?)`: the organizer's correction. The
 *   backend voids the disputed match. Resolves to `{ match }` (`SubmitResult`), the correction,
 *   confirmed. `options` takes the API client, as for the other services. A 404 reads the
 *   memberships again first.
 * - `correctDisputedVoid(code, draft, reason, options?)`: the same for a match the organizer voided
 *   and a player disputes. The match stays voided, and the correction is a new match.
 * - `submitMatch(draft, myCode, { separateFrom })`: create the match. The backend records the
 *   submitter's team confirmation with it (Q4). Resolves to `{ match }`, the domain `Match` as the
 *   create call returned it, ready to put in a match cache, or to `{ ask }`, the earlier matches to
 *   ask the player about, when nothing was created, or to `{ stopped }` when the player signed out
 *   or the account changed first. Rejects with an `AppError`.
 * - `correctMatch(code, draft, myCode)`: correct the match. The backend voids it and resolves to
 *   the correction, pending with `myCode`'s team confirmation.
 * - `matchBody(draft)`: the body a match is sent with, checked against the score rules, with no
 *   player check. For the organizer's changes of an Event's matches.
 * - `duplicateMatchCode(error)`: the earlier match a 409 points at, if the backend named it.
 *
 * For a page with its own markup, such as Simple view's record form (frontend#761), which drives
 * `RecordForm` the way `RecordMatchForm` does: the draft store (`createDraftStore`, `isBlank`,
 * `parseDraft`), the slot search's words and wait (`RECORD_SEARCH_MESSAGES`, `SEARCH_DELAY`),
 * `TOO_OLD_MESSAGE`, `DUPLICATE_MESSAGE`, and the `QueueFn` and `Slot` types. `PlayerSlot` is one
 * place for a player, found by name or OPEN code, for a form of another feature (`features/match-chance`).
 *
 * `WinByAndCap` is the "Win by and score cap" row, for another form that asks for the two (the
 * results upload, frontend#956), with a `note` on what they apply to there. `capOf` reads the
 * cap's text, and the domain's `scoreCapProblem` checks it.
 *
 * `GameRows` is the rows of game scores with Add and Remove, over a `RecordForm`. It shows the
 * errors it is given, so a form that uses only the games (`features/match-chance`) leaves the
 * others out.
 *
 * `MATCH_THANKS` is the thanks for a match that was sent, and `withThanks(text)` a toast's words
 * with it (frontend#912). `readContribution(code)` is the line that can follow it, about how many of
 * OPEN's matches that player has played in, or null (frontend#913), and `contributionToast(line)` the options of the
 * toast that says it.
 */
export { default as RecordMatchForm } from './components/record-form.svelte';
export { default as PlayerSlot } from './components/player-slot.svelte';
export { default as GameRows } from './components/game-rows.svelte';
export { default as WinByAndCap } from './components/win-by-and-cap.svelte';
export { capOf } from './score-cap.js';
export {
	correctDisputedMatch,
	correctDisputedVoid,
	correctMatch,
	matchBody,
	queueMatch,
	submitMatch,
	duplicateMatchCode
} from './service.js';
export type { SubmitAnswer, SubmitFn, SubmitOptions, SubmitResult } from './service.js';
export {
	DUPLICATE_MESSAGE,
	REASON_MISSING_MESSAGE,
	RecordForm,
	SETTLE_CONFLICT_MESSAGE,
	SETTLE_VOID_CONFLICT_MESSAGE,
	SETTLE_DUPLICATE_MESSAGE,
	SETTLE_NOT_FOUND_MESSAGE,
	SETTLE_REASON_MAX_LENGTH,
	SETTLE_REASON_NOTE,
	SETTLE_SUBMIT_NOTE,
	TOO_OLD_MESSAGE,
	type ChangeRefusal,
	type QueueFn,
	type Slot
} from './form.svelte.js';
export { RECORD_SEARCH_MESSAGES, SEARCH_DELAY } from './player-search.svelte.js';
export type { OrganizerForm } from './organizer-form.js';
export {
	blankOrganizerDraft,
	clearAllDrafts,
	correctionDraft,
	createDraftStore,
	hasKeptDraft,
	isBlank,
	organizerDraft,
	parseDraft,
	type Draft,
	type DraftStore,
	type OrganizerDraft
} from './draft.js';
export { MATCH_THANKS, withThanks } from './thanks.js';
export { contributionToast, readContribution } from './contribution.js';
