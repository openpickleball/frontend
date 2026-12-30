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
 *   those, not the codes. `GET me/matches/awaiting-confirmation` lists the matches where no one on
 *   the player's team has confirmed yet: the pending ones, and the players' own reports that an
 *   organizer or an app confirmed (backend#647). A confirmed match can show both teams false (an
 *   organizer confirmed it), so read `status` for whether a match is confirmed.
 * - Dispute takes no body and stores no reason, so the dialog asks for none.
 * - `GET me/matches/disputes` lists the disputed matches the player played in, whoever disputed
 *   them. A player withdraws their own open dispute with `POST matches/{code}/withdraw-dispute`.
 *   The match stays disputed while another player's dispute is open. A withdrawn or settled
 *   dispute still counts as the player's one dispute.
 * - The API says whether the player can dispute (`canDispute`) and whether they have an open
 *   dispute to withdraw (`canWithdrawDispute`). The screens offer Dispute and Withdraw my dispute
 *   only then, and say "You disputed this match" only with an open dispute. They never work either
 *   out from `viewerDecision`, which is only the latest decision. A backend that sends neither gets
 *   neither button. `canDispute` can be true on a match another player disputes, where the page
 *   offers no Dispute. A confirmed match offers it in its own section under Details
 *   (`canDisputeConfirmed`), not in the status panel. The match can change after the page loads, and
 *   the API answers a second dispute with the match unchanged, so the page says `DISPUTE_USED`
 *   unless the answer has an open dispute of theirs. Disputing an organizer's void is separate (next).
 * - A player can dispute an organizer's void of their match, once, within 30 days (backend ADR
 *   0131). `Match.voidDispute` says where that stands, and is null when there is nothing to say: no
 *   such void, a viewer it doesn't concern, or a backend from before it. The match stays voided and
 *   keeps the Voided tag the whole time. The status panel says the state and offers "Dispute this
 *   void" (`disputeVoid`) only with a last day to do it (`canDisputeUntil`), and "Withdraw my
 *   dispute" (`withdrawVoidDispute`) only with an open dispute of theirs. No text says who disputed.
 *   A restored or corrected match is a new match with a new code, and the API doesn't say which, so
 *   the panel links to Matches (`leadsToMatches`). Matches lists the disputed voids in their own
 *   section (`match-list-section.svelte`, `listMyVoidDisputes`) while the Disputed pill is on and not
 *   every pill, since they are not in the Disputed list. It hides when there are none.
 * - A possible duplicate hold keeps a match from counting when another match has the same teams
 *   and date. `MatchOut` has no hold field, only the viewer's one state
 *   (`viewer_state`), and the other match is never named.
 *   `GET me/matches/holds` lists the held matches the account may vouch for, with `vouched` for
 *   its own side: matches with no event it played in, and event matches of an organizer it is a
 *   member of. `GET matches/{code}` gives players only, so the match page falls back to the holds
 *   list on a 404, for an organizer who came from a hold email. `POST matches/{code}/vouch`
 *   can't be undone, and its answer doesn't say whether the hold ended, so the page reads the
 *   holds list again. The cache keeps each known hold (`holdOf`) for the match page's status
 *   panel. A player's tags never read it: they come from `viewer_state`. A member who did not play
 *   has none, so their tag reads the hold (`matchTag`). `OrganizerDisputes` lists those matches
 *   under "Held matches" (`listOrganizerHolds`), since they are not in Needs you.
 * - A player corrects a pending or disputed match with no Event and no Club, that no app sent, on
 *   its own page, `/matches/{code}/correct`, which the route builds from the record-match form (backend#267).
 *   The backend voids the old match and returns the correction, a new match with a new code.
 *   `MatchOut` doesn't link the two. The panel offers "Correct the score" only when
 *   `canCorrect` says so: no Event or Club, no app sent it, and every player has a code. Opened directly for a
 *   match with an Event or a Club, or one an app sent, the correction page says why
 *   (`CORRECT_EVENT_NOTE`, `CORRECT_CLUB_NOTE`, `CORRECT_APP_NOTE`, plus `CORRECT_CLUB_DISPUTE` when the panel offers Dispute). The form still
 *   explains the 404 the backend gives one.
 *   `rememberCorrection(correction, old)` tells the cache, so the old match's page links to the
 *   correction in this visit.
 * - `MatchOut` sends the match's Event (code, name and its organizer's code) and Club (code and
 *   name), each null when there is none (backend#302). The match page names them in Details.
 *   Match rows name the Event only. The organizer is never named. An app can send a match with no
 *   Event (`sentByApp`, backend#561). Details and the rows then say "Sent by" and its name, or "Sent
 *   by an app" when the name is blank (`sentBy`), and never "organized by". On a match with an Event the page adds an
 *   "Event organizer" section from `features/organizer-reports`, which reports the organizer to
 *   OPEN Moderators with the Event's organizer code. It is only for the match's players. A member
 *   whose disputes list has the match gets "Settle this dispute" (see the settle bullet). While the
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
 * - The same section settles the dispute of a void, for a match in the organizer's other list,
 *   `GET me/matches/organizer-void-disputes` (`findMatchToSettle` reads both, and `match.status` says
 *   which it is): "Keep or restore" (`resolveVoidDispute`) and "Record the right result"
 *   (`correctDisputedVoid`). The dispute stays open after a refused restore, so the dialog stays, with
 *   the reason and why: the API's reasons under `match`, a copy recorded since, or a Club's consent
 *   that is missing (a 404 while the list still has the match). `OrganizerDisputes` shows that list
 *   as "Disputed voids to settle", on its own load, only when it has a match or failed.
 * - `status.ts` (`matchStatusCopy`) says how each status and decision reads and which buttons
 *   the status panel offers. Add a new status or action there.
 *
 * How to use it
 *
 * - Pages: `OwnMatches` is `/players/{your code}/matches`: your profile header with `HistoryView`,
 *   both read at the same time. `HistoryView` (pass `page`, from 1, and `states`, the pills that are on)
 *   and `MatchView` (pass the `code` from the address). Each waits for `myCode` and asks for it when needed. `SettleView` (pass the
 *   `code`) is the organizer's correction page, `/matches/{code}/settle`: it needs no `myCode`,
 *   only the memberships, and waits for them. `OrganizerDisputes` is the organizer area's
 *   "Disputes to settle" section, which waits for `myCode` for its rows.
 * - `SimpleMatchView` (pass the `code`) is the match page in Simple view (frontend#760): "Is this
 *   score right?" and its steps for a score the player has to check, kept in the browser's history
 *   with shallow routing (`page.state.simpleCheck`). It renders `MatchView` for every other match.
 *   Its words and the rule for which matches it takes are in `simple-check.ts`.
 * - Home (`routes/+page.svelte`) is the player's own `PlayerProfile`, with `PlayerMatches` given
 *   `cap` and `allHref` for its 5 recent matches and "All matches". Needs you is no longer on Home:
 *   the nav badge reads `needsYou`.
 * - `rememberMatch(match)`: call it after `POST matches/` succeeds, before going to
 *   `/matches/{code}`. It puts the new match in the cache, so the detail page shows it at
 *   once while it reads the current state. Pass the match as `POST matches/` returned it. The
 *   backend records the submitter's team confirmation with the match (Decision Q4).
 * - `matchCache`: matches by code, filled by every list page and every confirm or dispute
 *   response. Every list of the player's own matches, the organizer's two lists,
 *   `resolveDispute` and every call about a void's dispute skip it when another account signed in while their answer was on its way.
 *   `matchCache.get(code)` is reactive. It empties by itself when the signed-in player changes.
 * - `listMatches(player, offset)`, `listMyMatches(states, offset)`, `listMyHolds(offset)`,
 *   `findHold(code)`, `getMatch(code)`, `confirmMatch(code)`, `disputeMatch(code)`,
 *   `withdrawDispute(code)`, `vouchForMatch(code)`, `listOrganizerDisputes(offset)`,
 *   `findOrganizerDispute(code)` and `resolveDispute(code, outcome, reason)` are the services. For a
 *   void's dispute they are `disputeVoid(code)`, `withdrawVoidDispute(code)`,
 *   `listMyVoidDisputes(offset)`, `listOrganizerVoidDisputes(offset)`,
 *   `findOrganizerVoidDispute(code)` and `resolveVoidDispute(code, outcome, reason)`. Both of its
 *   lists read a 404 as empty, for a backend from before them.
 *   `mayListOrganizerDisputes()` says whether to ask for the organizer's lists at all. The services throw an
 *   `AppError` when a call fails.
 * - `needsYou`: the matches that need the player, oldest first: the backend's
 *   `show=needs-you`, read in full by `needsYou.load()`, so a match is in it exactly when its
 *   `viewer_state` (and so its tag) is Needs you. The bell's badge (`needsYou.count`), the
 *   Notifications "Needs you" row and the Needs you pill read it, so they agree. An organizer
 *   member's holds on matches they did not play are not in it (frontend#472). The root layout
 *   loads it once the player's code is known, for the badge.
 * - `filter.ts` has the Matches pills (`STATE_FILTERS`: Needs you, Waiting, On hold, Disputed,
 *   Confirmed and Voided), one row of toggle buttons that wrap, any number on. There is no
 *   "All matches" option: no pill on, or every pill on (`listsEveryMatch`), is every match, read
 *   from the history. Needs you alone is the `needsYou` list, with its count, and any other
 *   choice is the backend's list of those states (`listMyMatches(states)`). The address keeps
 *   them as repeated `?show=`: `statesFromSearch` reads it, `matchesQuery(states, page, format)`
 *   builds it, with `?format=` for the Format pick (`formatFromSearch`, frontend#649), so Home's "See all" opens the Needs you pill and old `?show=needs-you`,
 *   `?show=disputed` and `?show=on-hold` links turn on one pill.
 * - Each match shows one tag (`matchTag`), in its row and at the top of its page, from the
 *   backend's `viewer_state`: "Needs your confirmation" (her team has not confirmed a pending
 *   match, or a report an organizer or an app confirmed) or "Needs your vouch" for `needs-you`,
 *   "Waiting for the other team", "On hold", "Disputed", "Confirmed" and "Voided", and the match's
 *   own status, or its hold's, when the viewer did not play. The status panel on the match page
 *   keeps the full status and hold details. backend#445 makes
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
 *   never `viewerSide`, as a scoreboard with a net: a top line with the format and date
 *   (`matchSubtitle`) and Won or Lost, then the two teams stacked (the profile player's team first,
 *   team A with no player or one in neither team), names in plain text, a dashed net line between
 *   them and one score column per game, then the Event with a map pin or "Sent by" and the app that
 *   sent it (`MatchExtras`), and the rating line (`ratingLine`): "Rating +0.04", or words when
 *   there is no such change. It comes from `ratingChange`, which is the profile player's:
 *   `GET players/{code}/matches` sends the listed player's change, never the viewer's, and Home's
 *   feed reads your own list (`listMyMatches`). An organizer's row has no rating line. The row opens the match page only with `href`: only a match's players
 *   can. A row with `href`, not an organizer's, shows the match's `matchTag`, none when it is
 *   only "Confirmed". Any other row shows the match's status.
 * - A list about no player, such as a club's matches: `NeutralMatchRow`, from a `RowMatch`, which
 *   has no viewer and no status. Team A comes first and nobody is named the winner.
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
	disputeMatch,
	disputeVoid,
	findHold,
	getMatch,
	listMatches,
	listMyHolds,
	listMyMatches,
	listMyVoidDisputes,
	listOrganizerDisputes,
	listPlayerMatches,
	findOrganizerDispute,
	mayListOrganizerDisputes,
	rememberCorrection,
	rememberMatch,
	resolveDispute,
	vouchForMatch,
	withdrawDispute,
	withdrawVoidDispute,
	type DisputeOutcome
} from './services.js';
export {
	CORRECT_APP_NOTE,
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
	FORMAT_FILTERS,
	STATE_FILTERS,
	fetcherFor,
	formatFromSearch,
	formatLabel,
	listsEveryMatch,
	matchesQuery,
	statesFromSearch,
	statesLabel,
	type StateFilter
} from './filter.js';
export { MatchListView, type ListStatus, type PageFetcher } from './list-view.svelte.js';
export { PlayerMatchFeed, type FeedStatus, type PlayerPageFetcher } from './player-feed.svelte.js';
export { NeedsYouView, needsYou } from './needs-you.svelte.js';
export {
	NEEDS_CONFIRMATION_LABEL,
	NEEDS_VOUCH_LABEL,
	ON_HOLD_LABEL,
	STATUS_LABELS,
	formatDate,
	formatDayMonth,
	formatLongDate,
	formatName,
	matchCountLabel,
	matchHeadline,
	matchSubtitle,
	matchTag,
	matchTitle,
	pageFromSearch,
	rangeLabel,
	resultWord,
	rowLabel,
	rowPlayers,
	scoreLine,
	scoringName,
	sentBy,
	sideScores,
	teamNames,
	viewpoint,
	wonTag,
	type MatchTag,
	type RowMatch
} from './format.js';
export { keepScroll } from './keep-scroll.svelte.js';
export { matchesAddress } from './list-address.js';
export { default as AccountError } from './components/account-error.svelte';
export { default as HistoryView } from './components/history-view.svelte';
export { default as OwnMatches } from './components/own-matches.svelte';
export { default as MatchView } from './components/match-view.svelte';
export { default as SimpleMatchView } from './components/simple-match-view.svelte';
export { default as CorrectView } from './components/correct-view.svelte';
export { default as SettleView } from './components/settle-view.svelte';
export { default as OrganizerDisputes } from './components/organizer-disputes.svelte';
export { default as MatchRow } from './components/match-row.svelte';
export { default as MatchList } from './components/match-list.svelte';
export { default as PlayerMatches } from './components/player-matches.svelte';
export { default as PlayerMatchRow, feedRowId } from './components/player-match-row.svelte';
export { default as NeutralMatchRow } from './components/neutral-match-row.svelte';
export { default as MatchTags } from './components/match-tags.svelte';
export { default as StatusPanel } from './components/status-panel.svelte';
export { default as DisputeDialog } from './components/dispute-dialog.svelte';
export { default as WithdrawDialog } from './components/withdraw-dialog.svelte';
export { default as VouchDialog } from './components/vouch-dialog.svelte';
export { default as Scoreboard } from './components/scoreboard.svelte';
export { default as MatchDetails } from './components/match-details.svelte';
export { default as LoadError } from './components/load-error.svelte';
