/**
 * Matches: the player's match history, one match's detail, confirm, dispute and withdraw a
 * dispute, vouch for a held match, and settle a dispute as the Event's organizer.
 *
 * What the screens can and cannot know
 *
 * - `GET players/{code}/matches` returns every status for the owner, with no status filter
 *   (backend#192). `GET matches/{code}` returns one match, in any status, to its players only.
 *   Everyone else gets the same 404 as an unknown code, so a 404 means "not yours or not there".
 * - Every `MatchOut` says which side the signed-in player is on, their latest decision and which
 *   teams have confirmed (`viewerSide`, `viewerDecision`, `confirmedBySide`). The screens read
 *   those, not the codes. `GET me/matches/awaiting-confirmation` lists the pending matches where
 *   no one on the player's team has confirmed yet. A confirmed match can show both teams false
 *   (an organizer confirmed it), so read `status` for whether a match is confirmed.
 * - Dispute takes no body and stores no reason, so the dialog asks for none.
 * - `GET me/matches/disputes` lists the disputed matches the player played in, whoever disputed
 *   them. A player withdraws their own open dispute with `POST matches/{code}/withdraw-dispute`.
 *   The match stays disputed while another player's dispute is open. A withdrawn dispute still
 *   counts as the player's one dispute, so the page offers no Dispute after it.
 * - A possible duplicate hold keeps a match from counting when another match has the same teams
 *   and date with other scores. `MatchOut` has no hold field, only the viewer's one state
 *   (`viewer_state`), and the other match is never named.
 *   `GET me/matches/holds` lists the held matches the account may vouch for, with `vouched` for
 *   its own side: matches with no event it played in, and event matches of an organizer it is a
 *   member of. `GET matches/{code}` gives players only, so the match page falls back to the holds
 *   list on a 404, for an organizer who came from a hold email. `POST matches/{code}/vouch`
 *   can't be undone, and its answer doesn't say whether the hold ended, so the page reads the
 *   holds list again. The cache keeps each known hold (`holdOf`) for the match page's status
 *   panel. The tags never read it: they come from `viewer_state`.
 * - A player corrects a pending or disputed match with no Event and no Club on its own page,
 *   `/matches/{code}/correct`, which the route builds from the record-match form (backend#267).
 *   The backend voids the old match and returns the correction, a new match with a new code.
 *   `MatchOut` doesn't link the two. The panel offers "Correct the score" only when
 *   `canCorrect` says so: no Event or Club, and every player has a code. Opened directly for a
 *   match with an Event or a Club, the correction page says why (`CORRECT_EVENT_NOTE`,
 *   `CORRECT_CLUB_NOTE`, plus `CORRECT_CLUB_DISPUTE` when the panel offers Dispute). The form still
 *   explains the 404 the backend gives one.
 *   `rememberCorrection(correction, old)` tells the cache, so the old match's page links to the
 *   correction in this visit.
 * - `MatchOut` sends the match's Event (code, name and its organizer's code) and Club (code and
 *   name), each null when there is none (backend#302). The match page names them in Details.
 *   Match rows don't. The organizer is never named. On a match with an Event the page adds an
 *   "Event organizer" section from `features/organizer-reports`, which reports the organizer to
 *   OPEN Moderators with the Event's organizer code, except for a member whose disputes list has
 *   the match: it gets "Settle this dispute" instead (see the settle bullet). While the
 *   memberships are unknown, no viewer gets the report section, and while a member's disputes
 *   read is out, that member gets neither section. Who settles a dispute depends on the Event
 *   (backend ADR 0034), so the Disputed popover picks `DISPUTE_ENDS` or `DISPUTE_ENDS_EVENT`. A
 *   dispute on a Club-only match is settled by its players. The vouch text needs no such pick:
 *   the holds list only gives a hold to a viewer who may vouch, and nobody vouches for a held
 *   Club-only match.
 * - The organizer of an Event settles its matches' disputes after the players (backend ADR 0034,
 *   backend#273). `GET me/matches/organizer-disputes` lists the disputed matches a member may
 *   settle: a member of a verified organizer, with two-factor, who plays in neither the match nor
 *   another version of it. `mayListOrganizerDisputes()` says whether to ask at all (a member,
 *   and two-factor not known to be off), so a non-member never asks. `OrganizerDisputes` is the
 *   organizer area's "Disputes to settle" section, and points a member without two-factor to
 *   setting it up. The match page falls back to the list on a 404, after the holds list
 *   (`findOrganizerDispute`, at most 10 pages of 100), and reads it for a disputed Event match of
 *   an organizer the viewer is a member of. Only a match the list has gets the "Settle this
 *   dispute" section, in place of the "Event organizer" report section: "Confirm or void"
 *   (`resolveDispute(code, outcome, reason)`) and "Correct the score", `/matches/{code}/settle`
 *   (`SettleView`, the record-match form's `settling` mode). Each needs a reason, kept in the
 *   match's record for good. A settled match leaves the list, so the page goes to `/organizer`.
 *   A 409 reads the match again, and a 404 reads the memberships again and hides the controls.
 *   `settle.ts` has the copy and `settleProblem`.
 * - `status.ts` (`matchStatusCopy`) says how each status and decision reads and which buttons
 *   the status panel offers. Add a new status or action there.
 *
 * How to use it
 *
 * - Pages: `HomeView`, `HistoryView` (pass `page`, from 1, and `states`, the pills that are on)
 *   and `MatchView` (pass the `code` from the address). Each waits for `myCode` and asks for it when needed. `SettleView` (pass the
 *   `code`) is the organizer's correction page, `/matches/{code}/settle`: it needs no `myCode`,
 *   only the memberships, and waits for them. `OrganizerDisputes` is the organizer area's
 *   "Disputes to settle" section, which waits for `myCode` for its rows.
 * - `HomeView` shows the code, the rating tiles, the record per format (`RecordStrip` from
 *   `features/players`), then Needs you. It shows no match count: "See all N in Matches" and the
 *   nav lead to Matches. It takes the `ratings` and `stats` loaders as optional props, for tests.
 * - `rememberMatch(match)`: call it after `POST matches/` succeeds, before going to
 *   `/matches/{code}`. It puts the new match in the cache, so the detail page shows it at
 *   once while it reads the current state. Pass the match as `POST matches/` returned it. The
 *   backend records the submitter's team confirmation with the match (Decision Q4).
 * - `matchCache`: matches by code, filled by every list page and every confirm or dispute
 *   response. Every list of the player's own matches, the organizer disputes list and
 *   `resolveDispute` skip it when another account signed in while their answer was on its way.
 *   `matchCache.get(code)` is reactive. It empties by itself when the signed-in player changes.
 * - `listMatches(player, offset)`, `countMatches(player)`, `listAwaitingConfirmation(offset)`,
 *   `listMyMatches(states, offset)`, `listMyDisputes(offset)`, `listMyHolds(offset)`,
 *   `findHold(code)`, `getMatch(code)`, `confirmMatch(code)`, `disputeMatch(code)`,
 *   `withdrawDispute(code)`, `vouchForMatch(code)`, `listOrganizerDisputes(offset)`,
 *   `findOrganizerDispute(code)` and `resolveDispute(code, outcome, reason)` are the services, with
 *   `mayListOrganizerDisputes()` to say whether to ask for the disputes list at all. They throw an
 *   `AppError` when a call fails.
 * - `needsYou`: the matches that need the player (to confirm, or held and not vouched for by
 *   their side), oldest first. Home, the nav badge (`needsYou.count`) and the Needs you filter
 *   read it. The backend's `show=needs-you` exists, but the app keeps its own merged list so the
 *   badge, Home and the Needs you pill agree: `needsYou.load()` reads the awaiting-confirmation and holds
 *   lists in full and merges them. Switching all three to the backend's list together is
 *   frontend#387. The root layout loads it once the player's code is known, for the badge.
 * - `filter.ts` has the Matches pills (`STATE_FILTERS`: Needs you, Waiting, On hold, Disputed,
 *   Confirmed and Voided), one row of toggle buttons that wrap, any number on. There is no
 *   "All matches" option: no pill on, or every pill on (`listsEveryMatch`), is every match, read
 *   from the history. Needs you alone is the app's `needsYou` list, with its count, and any other
 *   choice is the backend's list of those states (`listMyMatches(states)`). The address keeps
 *   them as repeated `?show=`: `statesFromSearch` reads it, `matchesQuery(states, page)` builds
 *   it, so Home's "See all" opens the Needs you pill and old `?show=needs-you`,
 *   `?show=disputed` and `?show=on-hold` links turn on one pill.
 * - Each match shows one tag (`matchTag`), in its row and at the top of its page, from the
 *   backend's `viewer_state`: "Needs your confirmation" (pending, her team has not confirmed) or
 *   "Needs your vouch" for `needs-you`, "Waiting for the other team", "On hold", "Disputed",
 *   "Confirmed" and "Voided", and the match's own status when the viewer did not play. The
 *   status panel on the match page keeps the full status and hold details. backend#445 makes
 *   `show` filter on the same one state, so each pill lists exactly the matches with its tag.
 *   Until it merges, the live backend tests each state on its own, so a held confirmed match is
 *   listed under both On hold and Confirmed there. The mocks already follow backend#445.
 * - `format.ts` helpers (`scoreLine`, `teamNames`, `formatDate`, ...) are exported for other
 *   screens that show a match.
 * - Another player's matches, on their profile (`/players/{code}`). `listPlayerMatches(code,
 *   offset)` reads `GET players/{code}/matches` with the code as typed and returns `null` on its
 *   404, which the backend sends alike for an unknown code and an inactive account, so the page
 *   never says which. No setting hides the matches (backend ADR 0097). Other players are sent
 *   confirmed matches only, the player every status. It skips the cache. `PlayerMatchFeed` holds
 *   the list: `load(code)` reads the first page and never rejects, `more()` adds the next page
 *   below (dropping a match already shown) and keeps its own failure, and late answers are
 *   dropped. The profile route joins it with the rating history (`RatingHistorySeries`) in one
 *   `section` with `combineSections`, so the profile waits for the first page.
 *   `PlayerMatches` is the "Matches" section: the rows in `MatchList` with its `row` snippet,
 *   "No matches yet.", `LoadError` with `own={false}`, and Show more, which moves focus to the
 *   first new row. `PlayerMatchRow` reads each match from the profile player's side (`sideOf`),
 *   never `viewerSide`: Won or Lost, the score, the points +/- (`pointsDifference`), partner and
 *   opponents linked to their profiles, and the club or else the event. It is not a link: only
 *   a match's players can open its page.
 * - "What moved it" on the Ratings tab. `WhatMovedIt` takes the players feature's
 *   `RatingHistoryView` page and `onpage`, and draws `RatingHistory` with its `row` snippet: each
 *   live update with a match is one link to `/matches/{code}`, with the rating format, the day
 *   played, the score from the player's side (`viewpoint`), the change as sent (`formatDelta`)
 *   and the rating after it with its reliability. Its name is one sentence per row. `MovedMatches`
 *   reads each listed match with `getMatch` (not put in the match cache), at most 5 a page. It
 *   keeps the matches it has read, so a page loaded again or Older then Newer reads none again,
 *   and drops what an earlier page still waits for. While a match loads, and when it fails or 404s, the row shows
 *   the day the change was recorded and still links. A recount or a removal stays the plain row.
 *   The Ratings route passes it into `RatingsPage` as the `moved` snippet.
 */
export {
	MatchCache,
	matchCache,
	ownerKey,
	type HoldState,
	type MatchAction
} from './cache.svelte.js';
export {
	PAGE_SIZE,
	confirmMatch,
	countMatches,
	disputeMatch,
	findHold,
	getMatch,
	listAwaitingConfirmation,
	listMatches,
	listMyDisputes,
	listMyHolds,
	listOrganizerDisputes,
	listPlayerMatches,
	findOrganizerDispute,
	mayListOrganizerDisputes,
	rememberCorrection,
	rememberMatch,
	resolveDispute,
	vouchForMatch,
	withdrawDispute,
	type DisputeOutcome
} from './services.js';
export {
	CORRECT_CLUB_DISPUTE,
	CORRECT_CLUB_NOTE,
	CORRECT_EVENT_NOTE,
	CORRECT_NOTE,
	VOIDED_CORRECTED,
	canCorrect,
	DISPUTE_ENDS,
	DISPUTE_ENDS_EVENT,
	HOLD_COUNTS,
	HOLD_ENDS,
	HOLD_WHY,
	VOUCH_MEANS,
	VOUCH_MEANS_ORGANIZER,
	hasActions,
	matchStatusCopy,
	statusInfo,
	type MatchStatusCopy,
	type PanelAction,
	type StatusInfo
} from './status.js';
export {
	STATE_FILTERS,
	fetcherFor,
	listsEveryMatch,
	matchesQuery,
	statesFromSearch,
	statesLabel,
	type StateFilter
} from './filter.js';
export { backLink } from './back-link.svelte.js';
export { MatchListView, type ListStatus, type PageFetcher } from './list-view.svelte.js';
export { PlayerMatchFeed, type FeedStatus, type PlayerPageFetcher } from './player-feed.svelte.js';
export {
	NeedsYouView,
	needsYou,
	needsYouActions,
	type NeedsYouAction
} from './needs-you.svelte.js';
export {
	NEEDS_CONFIRMATION_LABEL,
	NEEDS_VOUCH_LABEL,
	ON_HOLD_LABEL,
	STATUS_LABELS,
	formatDate,
	formatLongDate,
	formatName,
	matchCountLabel,
	matchHeadline,
	matchTag,
	matchTitle,
	pageFromSearch,
	rangeLabel,
	resultWord,
	rowLabel,
	rowPlayers,
	scoreLine,
	scoringName,
	sideScores,
	teamNames,
	viewpoint,
	wonTag,
	type MatchTag
} from './format.js';
export { default as HomeView } from './components/home-view.svelte';
export { default as HistoryView } from './components/history-view.svelte';
export { default as MatchView } from './components/match-view.svelte';
export { default as CorrectView } from './components/correct-view.svelte';
export { default as SettleView } from './components/settle-view.svelte';
export { default as OrganizerDisputes } from './components/organizer-disputes.svelte';
export { default as MatchRow } from './components/match-row.svelte';
export { default as MatchList } from './components/match-list.svelte';
export { default as PlayerMatches } from './components/player-matches.svelte';
export { default as WhatMovedIt } from './components/what-moved-it.svelte';
export { MovedMatches, type MovedMatch, type MovedMatchFetch } from './moved-matches.svelte.js';
export { default as PlayerMatchRow } from './components/player-match-row.svelte';
export { default as MatchTags } from './components/match-tags.svelte';
export { default as StatusPanel } from './components/status-panel.svelte';
export { default as DisputeDialog } from './components/dispute-dialog.svelte';
export { default as WithdrawDialog } from './components/withdraw-dialog.svelte';
export { default as VouchDialog } from './components/vouch-dialog.svelte';
export { default as Scoreboard } from './components/scoreboard.svelte';
