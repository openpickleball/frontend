# Organizers see, correct, void and add an event's matches (issue #573)

**Status:** done

Risk tier: High. It lets one person change other players' matches and ratings (the backend enforces who), it sends players notices, and it adds three routes and a new mode of the record form.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the pages reuse Section, MatchRow's look, Scoreboard, Dialog and the record form).

## Goal

An organizer who uploads or records results can find each match of their event, fix a wrong one, remove one that should not count, and add one that is missing.

## What is true today

Read from the API snapshot and the backend at `v0.1.3` (ADR 0126 and ADR 0130). The snapshot was since regenerated from backend `23439392`, which is not released. The calls below are the same there, apart from what it adds about disputing a void.

- `GET organizer/events/{code}/matches`: every match of the event in any status, newest first, with `results_file`. Works during the organizer's trial. Needs two-factor. Anyone else gets 404. There is no read of a single match, and `GET matches/{code}` answers players only.
- `POST organizer/events/{code}/matches`: adds a match, which counts at once. 201 for a new match, 200 when it repeats a pending one, which it then confirms. That pending match can be one the players reported themselves. It keeps no event (`event` is null), so it is not in the event's list, and correct and void answer 404 for it.
- `POST organizer/matches/{code}/correction`: voids the match and returns the corrected one, with a new code. It counts at once, or stays pending when the match was pending. The players may change. A `reason` is required.
- `POST organizer/matches/{code}/void`: voids the match, with a required `reason`.
- The three changes need a recent two-factor step (403 `reauthentication_required`). Refusals: 404 (not allowed, and a match with a dispute, open or settled, that the member played in), 409 `organizer_trial`, 409 `change_window_closed` (more than 30 days after the event's end date, UTC), 409 `conflict` (already voided), 409 `duplicate_match`, 422.
- Players with an active account are told of an added match, and of a corrected one that is confirmed, as of any recorded match. A correction of a pending match stays pending, and neither the players who stay in it nor a player it adds get a notice. A void, and being left out of any correction, is told with `match_voided`.
- A results file can be read only by the member who uploaded it.
- The record form always puts the signed-in player, or the first team's first player when settling a dispute, in a slot that can't change.

## Acceptance criteria

1. The event page has a Matches section after the upload form: 20 at a time, newest first, in any status, with Newer and Older, and loading, empty, past the end and error states. Each row shows both teams, the score, the date and the status, and the whole row opens the match's organizer page. No member sees "Won", "Lost" or "you" wording, whether they played or not.
2. `/organizer/events/{code}/matches/{match}` shows the score board, the status, the details, and the results file's code when there is one, as text. Back goes to the event.
3. On that page, "Correct this match" and "Void this match" show for a match that is not voided. They are replaced by one sentence that says why when the organizer is in its trial, or when the 30 days are over. Before that, the page says until which date matches can be changed. For a disputed match the member played in (`my_team` is set), which the backend always answers with 404, they are replaced by "You played in this match and it is disputed, so another member of your organizer has to change it." A dispute that was settled does not show in the API, so there a sentence replaces them after the first 404, and it claims no more than the app knows.
4. Voiding asks for a reason in a dialog that says the match stops counting and its players are told. Afterwards the page shows the match as voided, with a toast.
5. Correcting opens the record form with the match filled in. The format, players, date, scoring and games can all change, and a reason is required. Saving goes to the corrected match's page, with a toast that says it was saved, and that it still waits for confirmation when it is pending. The form says that a player left out is told the match no longer counts for them.
6. A match with a private player opens the form with that slot empty, and says why.
7. "Add a match" on the event page opens the record form with every slot empty, no "you", and the date within the event's dates. Saving goes to the new match's page, with the toast "Match added." When it confirmed a pending match of the event instead, the toast says so. When it confirmed one the players had reported themselves (`event` is null), it goes back to the event page, with the toast "The players had already reported this match. It is now confirmed. It isn't in this event's list, so you can't correct or void it here." When it confirmed a pending match of another event, it also goes back, with the toast "This match was already recorded for another event. It is now confirmed. It isn't in this event's list, so you can't correct or void it here." During the trial and after the 30 days, the match page's sentences take the place of "Add a match", on the event page and on `/matches/new`. Before the event's first day, where the member is, it is "You can add matches from the day the event starts." No toast says a match counts, since the backend can hold it as a possible repeat.
8. Every change asks for a two-factor step when the backend wants one, never the password for an account with two-factor, keeps what was entered on Cancel, and sends once more after it.
9. Every refusal above has its own plain message, stays next to what was entered, and takes focus. A 409 `conflict` or a 404 reads the match again. None of them offers a button that would fail the same way.
10. Nothing is queued offline, and nothing is kept in browser storage. A lost connection says to check the event's matches before trying again, since the change may have been saved.
11. An answer for an account that has left changes nothing for the next one.
12. Non-members, signed-out visitors and members without two-factor get what they get on the event page today. No organizer request goes out for them.
13. Players get words for `match_voided`: "A match was voided" and "An organizer removed it or corrected it, so it no longer counts." It opens the match.
14. Recording a match, correcting one as a player and settling a dispute work and read exactly as before.
15. When the member played in the match, their own copy of it and the bell's count follow the change at once. A match they did not play in is never kept with their own.
16. The Privacy Policy says who sees an event's matches and what they can do, and lists the notice of a void (version 19).
17. Everything works at 320px, with the keyboard alone, in both themes, with no WCAG 2.1 AA violation.

## Design

**Routes**, each guarded as `/organizer/events/[code]` is:

| Route | Page | Back |
| --- | --- | --- |
| `/organizer/events/[code]/matches/new` | Add a match | The event |
| `/organizer/events/[code]/matches/[match]` | The match, for its organizer | The event |
| `/organizer/events/[code]/matches/[match]/correct` | Correct this match | The match |

Events stays current in the nav on all three.

**Finding a match.** The pages page through the list, 100 at a time, as `findOrganizerDispute` does, at most 10 pages. After a change they show what the answer returned.

**The record form.** A new mode, `organizer`, beside `correcting` and `settling`. The first slot is a normal slot, so `own` is null and every place that reads `own` takes the first slot's code instead. Teams are called "First team" and "Second team", as when settling. The other three modes don't change, which their existing tests prove.

**The disputed match.** Correct and void also settle a dispute, and the page says so. To keep the score as it is, the page links to the match page, where "Settle this dispute" is.

**Dates.** The last day to change a match is the event's end date plus 30 days. The app works it out only to show it and to hide the controls. The backend decides.

**Service functions** live in `features/organizer/services.ts` and run through `forThisAccount` and `withReauth`, as the results upload does. The two-factor step offers a code or a passkey.

**The mock** gets the four operations, with the backend's checks in the backend's order.

## Order of work

1. Mock and service functions, with their tests.
2. The list on the event page, and the match page.
3. Void.
4. The form's `organizer` mode, then correct, then add.
5. The notification words, the docs in `app/AGENTS.md` (the new pages and their back links), and `e2e/`.

Each step: failing tests, committed red, then the code.

## Risks

- **The record form is the app's most used form.** The new mode must not change the others.
- **A change made twice.** A lost answer may hide a saved change. The backend refuses a repeated add (`duplicate_match`) and a second void (`conflict`), and the messages say to look first.
- **Release order.** This is merged, which publishes version 19 of the Privacy Policy. Then the backend's `PRIVACY_POLICY_VERSION` moves to 19 (on 2026-12-12 its `main` had 17) and the backend is released, with players' disputes of a void. The app is released after that. The app needs backend `v0.1.3` at least, as the win-by change already does.
- **The list is the only read.** An event with more than 1,000 matches has some that no link can open directly. The list itself still reaches them.

## Not in this change

- Players disputing an organizer's void, which is on the backend's `main` and not released yet (backend#586). The API snapshot has it: for 30 days a player can dispute a void that did not settle a dispute, and the organizer can then restore or correct the match. The app says nothing about it yet, and `match_void_disputed` has no words.
- Win-by and cap for a results file.
- Filtering or searching an event's matches.

## Decisions

- 2026-12-12: the project owner chose a page for each match over controls in the list, and that a correction may change the players.
- 2026-12-12: the project owner approved this plan, as one pull request, with the words for `match_voided`.
- 2026-12-12: the project owner approved three additions, found while reading the backend before the code: where a confirmed player report goes (criterion 7), the sentence for a disputed match the member played in and for a 404 on a match whose dispute was settled (criterion 3), and what takes the place of "Add a match" in the trial, after the 30 days and before the event starts (criterion 7).
- A match recorded during the trial is still refused with `organizer_trial` after the trial ends, and the API doesn't show which matches those are. The message for that code covers both cases.
- 2026-12-12: the project owner approved changing one line of a committed test, in `event-match-page.svelte.test.ts`. It checked the first team's row with `toHaveTextContent('Tamsin Vale')`, which in Vitest 5 compares the whole text. The row also holds the partner, the result and the points, so no right page could pass. It is now `toMatchTextContent(/^Tamsin Vale/)`.
- The Matches section is passed into `EventPage` by its route, instead of being part of it. The Event page's existing component tests count the organizer requests that page makes, and they stay as they are.
- The backend also answers "Add a match" with 200 when the member sends again an add that confirmed a pending match, for example after a lost connection. Sending again an add that made a new match is refused as a duplicate. The toast for a 200 on a match of the event is "This match was already recorded. It is now confirmed.", which is true for both.
- A refusal that would repeat is remembered in memory, so the match page shows its sentence after the form or the dialog is closed. It is dropped when the memberships are read again, on a reload, and when the account leaves. It also covers a correction that was refused only because it added the member to a disputed match. The member can then reload the page and correct it without that.
- A game row of the record form wraps its Remove button where it does not fit. With two games or more the row was 38px wider than a 320px screen, on the player's correction page too. Wider screens look the same.

From the review of the finished change:

- 2026-12-12: the project owner approved changing three committed tests, each with the words or rule it checks:
  - `event-match-void.svelte.test.ts`: the dialog says "The match stops counting, and its players are told." and a voided match says "This match was voided. It doesn't count." A void is not final: the backend's `main` lets players dispute one (ADR 0131), and it is released before this change.
  - `event-match-correct.svelte.test.ts`: "This match has a private player, so the app can't fill in their place. Enter their OPEN code if you have it, or go back and void the match instead." A player without a code has an inactive account. It is not a privacy setting, so the old words gave advice that can't work.
  - `change-window.test.ts`: adding opens on the event's first day where the member is. It used to open when that day began at UTC+14, and the form then refused every date.
- 2026-12-12: the project owner decided that a new version of the Privacy Policy is part of this pull request. It was to be version 18. It became version 19, because frontend#340 (web push) published its own version 18 first.
- After a change, the service functions update `matchCache` and read `needsYou` again, so it also happens when the member has left the page. After a 409 `conflict` or a 404 they forget the match and read the list again, since the match may still wait for the member. A correction that leaves the member out reads the list again too, because voiding the old match can end the hold on another of theirs. The answer does not say if they played in the old match, so a correction between other players costs one extra read. A void or an add that the member did not play in costs none.
- What `EventLookup` found counts only for the account and address it was found for. Both forms are keyed the same way, so neither survives a change of account or event.
- A read of the bell's list that a newer one replaced ends with the newer one, so the Needs you filter on Matches never shows the old list. After a change of account it ends when its own request does, without waiting for the next account's list, and gives nothing of it. It puts its matches in the match cache only if nothing replaced it, so a match that was just voided or corrected can't come back as one that needs the player.
- An add refused with `organizer_trial` reads the memberships again, once for each add that was sent. A correction or a void does not, because that code can also mean that only this match was recorded during the trial, and reading the memberships drops every remembered refusal.
- The match page takes the kept answer as soon as it opens. It used to wait for the event, so leaving the page early left the answer for a later visit.
- The backend gives a corrected match no results file, whatever recorded the original (ADR 0013), so the page shows none either.
- The upload page warns that a row is recorded again when its match was voided or corrected, and the mock now does the same.

## Proof

**The changed test line** (step 2). With the right page, 12 of 12 tests pass. With the page reading from the member's own side, only "reads the same for a member who played" fails:

```
Expected element to match text content:
  /^Tamsin Vale/
Received:
  Bea MarloweKit Ashdown 7114
Tests  1 failed | 11 passed (12)
```

Against the code as committed, without step 2, in a separate worktree with its own install, the file does not load because the page is not there yet. An existing test of the Event page passes in the same worktree (7 of 7), once Vite's dependency cache is warm: its first run there failed on a reload.

```
Failed to resolve import "../event-match-copy.js" from ".../components/event-match-page.svelte.test.ts". Does the file exist?
Test Files  1 failed (1)
```

**Tests first.** Each step's tests were committed failing before its code: missing handlers and functions (step 1), missing modules, routes and sections (steps 2 to 4), and the old words for `match_voided` and a game row 38px too wide at 320px (step 5). Four of the six new browser tests passed when first committed, because steps 2 to 4 had already built what they cover.

**The three changed tests** (review), on the production code of `109c5c71`. Only the changed assertions fail:

```
change-window.test.ts > addBlocked > opens on the first day where the member is, behind UTC, ...
  (the same in UTC and ahead of UTC)
AssertionError: expected null to be 'You can add matches from the day the ...'

event-match-correct.svelte.test.ts > opens with an empty slot for a private player, and says why
Cannot find element with locator: getByText('This match has a private player, so the app can\'t fill in their place. ...')

event-match-void.svelte.test.ts > says what it does, and asks for a reason that is kept
Cannot find element with locator: getByRole('dialog', { name: 'Void this match?' }).getByText('The match stops counting, and its players are told.')

event-match-void.svelte.test.ts > shows the match voided, keeps its results file, says so and moves focus
129:5  getByText("This match was voided. It doesn't count.") did not become visible
```

**The other review fixes**: 21 more tests failed before the code, for the matches in the cache and the bell (6), the memberships after a trial refusal (1), `needsYou.refresh` (2), the mock and the upload note (3), the two forms (5), the refusal on the correction page (2), the other event's toast (1) and the kept answer (1).

**The second review round**: 4 tests failed before the code. Two waited for a replaced read of the bell's list, one got the next account's list, and one missed a match that a correction had let go.

**The late read** (after the rebase onto #612 and #614): 6 tests failed before the code, for a voided and a corrected match, with the old read landing before the new one, after it, and before a new one that fails. Each found the old copy back in the match cache.

**The gate**, on the final code after the second rebase: format, lint and type checks are clean, 5495 unit and component tests in 600 files pass, both builds and `check:build` pass, all 497 browser tests pass on the first run, and the 5 tests of the installed app (`pnpm e2e:pwa`) pass. `pnpm build` in `site/` passes.

**By hand**, against the mocks, in Chromium at Pixel 7, 320px and 1280x720. The points up to "After the rebase" were before the first rebase:

- The four pages and the void dialog fit, with no WCAG 2.1 AA violation from axe, at all three sizes in both themes.
- Adding and correcting work with the keyboard alone at 1280x720. A browser test voids with the keyboard alone.
- Correcting a pending, a confirmed and a disputed match, with a changed player, format and score, and with a private player.
- A match the member played in, disputed and with a settled dispute. The trial. The last day and the day after it, also with the form left open past the end.
- Adding a new match, one that repeats a players' report, a pending match of the event, and a confirmed match. A date outside the event.
- The two-factor step cancelled, refused and confirmed. A connection lost after the change was saved. A match voided by someone else while the form was open.
- An answer held back while the member signs out and another signs in: no toast and no page change for the next one.
- Recording a match, correcting one as a player and settling a dispute still work.
- After the rebase: adding, correcting and voiding, each with the two-factor step cancelled and then confirmed, once with a code and once with a passkey (a virtual one). The password is never offered. A two-factor request that arrives after another member signed in opens no prompt and sends nothing.

- After the review, with the two-factor prompt in most of them: a void, a correction with and without the member, and a match someone else voided first, each with the bell's count before and after. A private player at 320px. Adding on the first day in Los Angeles and in Auckland. The add page moved to a closed event. A remembered refusal on the correction page. A refused add in the trial, which reads the memberships once. A match of another event. Another account taking over in place, on the dev server.
- After the second review round: the Needs you filter with the old read and the new one held back, which keeps loading until the new one lands. A correction that leaves the member out while another of their matches changed on the server, after which the bell drops both.
- After the second rebase: a void and a correction of a match the member played in, with the two-factor prompt. The bell went from 4 to 3 after the void, and stayed at 4 after the correction.
- The Privacy Policy in both themes, at 1280px and at 320px with reduced motion.

Nothing was run against a real backend.
