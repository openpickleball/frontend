# Dispute a confirmed match, and lead with Correct the score

Status: done

Issues: frontend#510 and frontend#569, in one PR because both change how Dispute is offered (frontend#581). Branch `issue-510-dispute-confirmed-match`.

Risk: medium. It changes existing behavior on the match page, across components. The project owner approved the design on 2026-12-12.

## Goal

A player can dispute a confirmed match they played in. On a pending match, a player with a wrong score finds Correct the score before Dispute, and Dispute says when to use it.

## What the backend allows

Read in the backend's `apps/matches/workflow.py` and `apps/matches/api.py`. The app only hides controls (hard rule 6).

- `dispute_match` takes a pending, confirmed or disputed match from any player in it. A voided match answers 409. It takes no reason.
- A player disputes a match once. A repeat changes nothing, also after a withdraw, or after the organizer settled the dispute as confirmed. So a confirmed match whose `viewerDecision` was `dispute` or `withdraw` offered no Dispute. The app now reads the API's answer instead (`plans/dispute-answers/`).
- `viewerDecision` is only the player's latest decision. A player who disputed a pending match, withdrew and then confirmed it reads `confirm`, although their one dispute is used. Nothing in `MatchOut` showed that then. Disputing then answers 200 with the match unchanged. The API now says whether the player can dispute or withdraw, and the app follows it (`plans/dispute-answers/`).
- A player can correct a pending or disputed match with no event and no club, unless a partner app sent it (a direct match, backend ADR 0128). `MatchOut` couldn't tell a direct match apart then. It now names the sending app, and the app offers no correction for one (`plans/dispute-answers/`). A confirmed match its players could otherwise correct answers 409 until someone disputes it.
- When every dispute is withdrawn, a match that was confirmed is confirmed again.

## Design

### A confirmed match

- A new section, "Something wrong?", under Details. It shows when the match is confirmed, the viewer played in it, and `viewerDecision` is `confirm` or null. It shows on a held match too. Otherwise there is no section and no empty space.
- It has one or two sentences on what happens next, then a Dispute button (`id="dispute-button"`, outline, not red, since most confirmed matches are fine).
- The text depends on the match, and never promises an outcome:
  - Event: the match stops counting while it is disputed, and for some event matches the event's organizer can settle it. `MatchOut` doesn't say whether the organizer can (see `DISPUTE_ENDS_EVENT`).
  - No event, and the players could correct it once disputed: the match stops counting, and then a player in it may be able to correct the score. It is worded as a possibility, so it stays true for a direct match.
  - No event, but it has a club or a private player: the match stops counting. It says nothing about correcting.
- The status panel does not change for a confirmed match. `panelIsQuiet`, `hasActions`, `panelTone`, the Needs you list and the bell count stay as they are. A confirmed match asks nothing of the player.
- After the dispute, the status panel appears with Withdraw my dispute, and Correct the score where it applies. Focus moves to its heading, as now.
- When the dispute fails, the reason shows in this section next to the button, not in a status panel at the top, and focus returns to the button.
- The section says the match doesn't count while it is disputed, not that it stops counting, since a held match doesn't count already.

### A dispute that was already used

A dispute is recorded only when the answer is a disputed match whose `viewerDecision` is `dispute`. Any other answer means nothing happened. The status alone is not enough: another player may have disputed the match since the page was read. And `viewerDecision` alone is not enough: the organizer may have settled this player's dispute as confirmed. The page keeps the answer, shows no "Match disputed" toast, and says next to the button that the player already disputed this match once and can't dispute it again. Focus returns to the button. On a pending match the reason is in the status panel. If the answer takes the button away, the reason shows in the status panel and its heading takes focus.

### A pending match

| Match | Buttons, in order |
| --- | --- |
| The player can correct it (no event, no club, no private player) | Confirm score, Correct the score, Didn't happen or wrong players |
| Any other match | Confirm score, Dispute |

- "Didn't happen or wrong players" is the same action as Dispute, with the same id and the same dialog component.
- A held match keeps This match really happened after these.
- When a player can't dispute (their team confirmed, or they withdrew a dispute), the buttons are as today.

### The dialog

`DisputeDialog` gets what it needs to word itself. Every version says the match is marked as disputed and doesn't count, that the player can withdraw later, and that a player disputes a match only once.

- Correctable pending match: the title asks whether the match is wrong, and the text says to correct the score instead if only the score is wrong.
- Event match: the event's organizer can settle some disputes.
- Confirmed match with no event that could be corrected: after the dispute, a player in the match may be able to correct the score.
- The action button says "Dispute match" where the dispute is not only about the score (a confirmed match, and a pending one the player can correct), otherwise "Dispute score".

### The wording after a dispute

A player can now dispute a match for more than its score, so no text after a dispute says why it was disputed. The status panel, its info popover, the toasts, the failure text and the notification say that a player disputed the match. Text about the score itself stays, such as "If only the score is wrong, correct the score instead". The notification says what the dispute means, "It doesn't count while the dispute is open", since its title already says the match was disputed.

### The correction page

`correct-view.svelte` says a confirmed match can't be corrected. When the player may dispute it and could correct it afterwards, it adds that they can dispute it first. Event and club matches keep their own reasons.

## Acceptance criteria

1. A player in a confirmed match with no earlier dispute sees "Something wrong?" under Details, and can dispute from it. The match then shows as disputed.
2. The section is missing on a pending, disputed or voided match, for a viewer who did not play, and for a player whose `viewerDecision` is `dispute` or `withdraw`.
3. The section and the dialog name the event's organizer only on an event match, and mention correcting the score only when `canCorrect`'s rule on event, club and private players would allow it. After a dispute of a confirmed match, it is worded as a possibility.
4. A confirmed match that is not on hold still shows no status panel, its tone stays `plain`, and it adds nothing to Needs you.
5. On a pending match the player can correct, the order is Confirm score, Correct the score, Didn't happen or wrong players. On any other pending match it is Confirm score, Dispute.
6. A failed dispute on a confirmed match shows its reason next to the button and puts focus back on it. A successful one moves focus to the status heading. A dispute that comes back not disputed, or disputed with a `viewerDecision` other than `dispute`, shows no success toast and says the player already disputed this match once, on a confirmed and on a pending match. Focus goes back to the button, or to the status heading when the button is gone.
7. At 320px nothing overflows, and every control can be used with the keyboard.

## Files that change

- `app/src/lib/features/matches/status.ts`: one rule for "may dispute this confirmed match", the copy above, and the new button order. Copy lives here, as the rest does.
- `app/src/lib/features/matches/components/`: `status-panel.svelte`, `dispute-dialog.svelte`, `match-view.svelte`, `correct-view.svelte`, and a small new component for the section, built on `Section`.
- Their tests, `app/e2e/matches.spec.ts`, and the mocks if they refuse to dispute a confirmed match.
- `app/AGENTS.md`, only where it becomes wrong, plus one line on the section.

## Order of work

1. Failing tests for the rules in `status.ts`, the section, the dialog, the order of the buttons and the failure path, plus one e2e that disputes a confirmed match. Commit them red.
2. The code.
3. Existing tests that pin the old behavior change only where this plan says the behavior changes. The PR lists each one. `status.test.ts` "offers nothing on a confirmed or voided match" can stay, because the panel still offers nothing.

## Risks

- `dispute-button` is used by `focusAfterDialog`. Only one of the panel and the section may render it at a time.
- `act()` keeps one `error` for the page, and the page shows the status panel when there is one. A failed dispute on a confirmed match must not open the panel too.
- A 409 rereads the match. If it is now voided the section goes, and focus has to land on the status heading.
- A repeat dispute answers 200, not an error, so the page has to read the status and `viewerDecision` in the answer before it says the match is disputed.
- A limit the app can't detect: on an event match, player B disputes, the organizer settles it as confirmed, then player A disputes it. B's `viewerDecision` is still `dispute`, so the panel says B disputed it and offers Withdraw my dispute. The backend refuses that with a 409, and the app shows its existing explanation. `MatchOut` has no field that tells an open dispute from a settled one. A backend field for whether the viewer can dispute or withdraw would fix this and the used dispute. The backend now has both, and the app reads them (`plans/dispute-answers/`).
- A withdrawn dispute doesn't always make the match count again: it may still be on hold. The toast says it counts only when the match is confirmed and not held.

## Not in this PR

- The home page wording that #499 softened ("Disputing a wrong score before your team confirms it", "you're told about each match"). `site/` deploys on merge and the app deploys on a release tag, so restoring it here would make it false until the release. It follows in its own PR once the app is released.
- A player whose teammate already confirmed a pending match still has no Dispute until it is confirmed. Neither issue asks for it.
- `canCorrect` already offers a correction on a pending direct match, which the backend would refuse. The released backend (`v0.1.2`) has no direct matches, and an app needs two moderators' approval to send one, so no match in production is one today. The app can tell them apart once openpickleball/backend#561 adds the sending app to match reads (frontend#548). Done in `plans/dispute-answers/`.

## Proof

Which test covers which criterion (unit tests are under `app/src/lib/features/matches/`):

1. `match-view.svelte.test.ts` "offers Dispute in its own section right after Details..." and "disputes it, then shows the status panel...", and `e2e/matches.spec.ts` "disputes a confirmed match from under Details, then withdraws".
2. `status.test.ts` "canDisputeConfirmed", and `match-view.svelte.test.ts` "has no section on ...".
3. `status.test.ts` "the dispute wording", `dispute-dialog.svelte.test.ts` and `correct-view.svelte.test.ts` "a confirmed match".
4. `status.test.ts` "still asks nothing of the player: quiet, plain, and with no actions".
5. `status.test.ts` "offers Confirm, then Correct, then Dispute..." and `status-panel.svelte.test.ts` "correcting the score". `status-panel-order.svelte.test.ts` keeps the other orders as they were.
6. `match-view.svelte.test.ts` "shows why a dispute failed next to the button...", "drops the section after a 409..." and the three "says the dispute was used..." tests. After `plans/dispute-answers/` the page no longer offers that dispute, which `e2e/matches.spec.ts` "offers no second dispute after she disputed, withdrew and confirmed" shows.
7. `e2e/matches.spec.ts` "fits a 320px phone..." and "tabs through the match in reading order...", and `e2e/match-panel-narrow.spec.ts`.

The wording after a dispute: `dispute-wording.test.ts`. The answers to a used dispute and to a withdraw on a held match: `match-view-dispute-answer.svelte.test.ts`.

The route keeps the match page when the address goes from one match to another. `match-view-next-match.svelte.test.ts` checks that a reason stays with its match, that a late answer puts neither its reason nor its focus on the next match, and that reading the same match again keeps the reason.

`match-view-acted-match.svelte.test.ts` checks that an action stays with the match the player acted on: the reason shows next to its button after going to another match and back, an open dialog closes when the match changes and sends nothing, and the toasts after a vouch, a withdraw and a 409 are never about the next match.

The live drive ran a mock build in Chromium at Pixel 7, 320px and 1280x720, in both themes, with 330 checks passing. It disputed and withdrew an event match and one with no event. It opened a match withdrawn before, one settled after the viewer's dispute, a held one, and pending ones with and without an event. It saw a failed dispute, a used dispute and a 409 for a match voided meanwhile, then Cancel and Escape. It did one dispute and withdraw with the keyboard only, at each size. The screenshots showed the vouch button of a held match running past the status panel's edge at 320px, as it did before this change, so it now wraps.

A second drive at Pixel 7, in both themes, withdrew the only dispute of a held match, which said only "Dispute withdrawn.". It also disputed from a stale confirmed page and a stale pending one, after another player's dispute. Both said the dispute was used, with no success toast and focus on "Disputed".

Three assertions were rewritten after the tests were frozen. Run against the old code (merge base `92929aef`) in a scratch worktree:

- `match-view.svelte.test.ts` "shows why a dispute failed next to the button...": fails, `TimeoutError: locator.click`, waiting for the Dispute button in the region "Something wrong?".
- `e2e/matches.spec.ts` "disputes a confirmed match from under Details, then withdraws": fails, region "Something wrong?" not found.
- `correct-view.svelte.test.ts` "explains a confirmed match and links back to it": passes. It checks the sentence that stays, so it guards against losing it and does not catch the missing dispute advice. "says to dispute it first when the player may" does that.

## Decisions

- 2026-12-12: the project owner chose a quiet section under Details over bringing back the status panel on every confirmed match, so a match that is fine doesn't open with a dispute prompt.
- 2026-12-12: handle a used dispute in the frontend, from the answer to the dispute, because `viewerDecision` can't show a dispute behind a later confirm.
- 2026-12-12: `canCorrect` keeps its rule, and the new copy says a player "may be able to" correct the score after a dispute, so it stays true when direct matches arrive.
- 2026-12-12: the user approved changing three frozen assertions. One passed a regular expression to `toHaveTextContent`, which takes a string. One matched the whole reason on the correction page, which this plan extends. One opened a match with a private player and expected the correction wording.
- 2026-12-12: the user approved neutral wording after a dispute as an addition to this plan, because "You said this score is wrong" is false for a player who pressed Didn't happen or wrong players. The approval covers the assertions that pinned the old strings.
- 2026-12-12: `act()` and the dialogs carry the code of the match the player acted on, instead of a keyed remount per match. A remount would drop `busy`, so the next match's buttons would not wait for the answer that is still out, which a frozen test in `match-view-next-match.svelte.test.ts` checks.
