# Let players dispute an organizer's void, and organizers settle it

Status: done

Issue: frontend#603. Branch `issue-603-dispute-organizer-void`.

Risk: high. It changes the match page, Matches, the organizer area, the settle form and the notifications, with several actions whose answers can race. The backend decides who may dispute and settle (hard rule 6).

Needs a backend release: `v0.1.3` has none of backend#586. Release the backend before the app. With an older backend the app offers nothing new, and nothing crashes.

## Goal

A player can dispute an organizer's void of their match, and withdraw. A member of the event's organizer can keep the void, restore the match, or record the right result.

## What the backend says

Read from the backend's `main` (ADR 0131, `apps/matches/api.py`, `schemas.py`, `workflow.py`). The committed schema already equals it, so no sync is needed.

- `MatchOut.void_dispute` is null unless the event's organizer voided the match itself and the viewer played in it or can settle the dispute. Fields: `open`, `ends_on` (only while open), `can_dispute_until` (the last day this viewer can dispute, null when they can't), `my_dispute` (`none`, `open`, `withdrawn`, `closed`), `outcome` (`upheld`, `restored`, `corrected`, `expired`, or null). Dates are UTC days.
- `can_dispute_until` can be set while another player's dispute is open: several players may join one case.
- It never says who disputed. The match stays `voided`, and its `viewer_state` too, the whole time.
- A repeated dispute, also after a withdrawal, answers 200 with the match unchanged.
- Nothing links a voided match to the new one. `MatchOut` has no such field. A correction can also leave a player out.
- `GET matches/{code}` gives players only, so a member reads a match to settle from `organizer-void-disputes`. A member who played can't settle.
- `resolve` with `restored`: 422 with fields under `match`, 409 `duplicate_match`, 404 without a club's consent. The dispute stays open after each. 404 also means "you may not settle it", and 409 `conflict` means no dispute is open.

## Acceptance criteria

1. On a voided match with `can_dispute_until`, a player sees "Dispute this void" and the last day to do it. A dialog asks first, says the match stays voided meanwhile and that a void is disputed only once, and asks for no reason. This also holds while another player's dispute is open.
2. With `my_dispute` `open`, the player can withdraw. The dialog first says they can't dispute this void again.
3. The match page says the state: waiting for the organizer until `ends_on`, or how the dispute ended, for each of the four outcomes. No `void_dispute` reads as a voided match does today.
4. For `restored` and `corrected`, the page leads to the player's matches, where the new match is, and says it has a new code. For `corrected` it doesn't promise that this player is in it.
5. Matches with the Disputed pill on (and not every pill) also lists the matches whose void is disputed (`list_my_void_disputes`), in their own section. A match the player withdrew from stays there while another player's dispute is open.
6. The organizer area lists the disputed voids the member may settle (`list_organizer_void_disputes`) next to "Disputes to settle". Each opens the match page, also for a member who did not play.
7. There the member can keep the void or restore the match, each with a required reason, with the note not to name a player.
8. The member can record the right result with the record form, with a required reason and the same note (`correct_disputed_void`).
9. A refused restore says why and keeps the dialog and the reason: a 422 under `match.` shows the API's reasons and offers the correction, a 409 `duplicate_match` says the result was recorded again, and a 404 while the dispute is still listed says a club's consent is missing. A 409 `conflict`, or a 404 once it is not listed, closes the dialog as settling does today.
10. `match_void_disputed` has its own words in the list and in push, true for a member and for a player, and opens the match.
11. No text says or suggests who disputed, beyond "you", or that the match counts during the dispute. No text calls anything an OPEN rating.
12. With a backend that has no `void_dispute` and no void dispute lists, every page works as today.
13. A late answer never changes another match's page or another account's cache, as today.
14. The mocks answer the six operations and `void_dispute` by the backend's rules.

## Files that change

All under `app/src/lib/` unless said.

- `domain/models.ts`, `mappers.ts`: `Match.voidDispute: VoidDispute | null` with `open`, `endsOn`, `canDisputeUntil`, `mine`, `outcome`. A missing field reads as null.
- `features/matches/services.ts`: `disputeVoid`, `withdrawVoidDispute`, `listMyVoidDisputes`, `listOrganizerVoidDisputes`, `findOrganizerVoidDispute`, `resolveVoidDispute`. Same account and cache rules as their neighbors. The two lists read a 404 as an empty page (criterion 12): the API never answers them with 404.
- `features/matches/cache.svelte.ts`: `MatchAction` gets `dispute-void` and `withdraw-void`. `action-problem.ts`: their words.
- `features/matches/status.ts`: the voided cases and panel actions.
- `features/matches/components/`: `status-panel.svelte`, `match-view.svelte`, `settle-section.svelte`, `settle-dialog.svelte`, `settle-view.svelte`, `organizer-disputes.svelte`, `history-view.svelte`, `withdraw-dialog.svelte` (words by match; the dispute dialog takes its words from `status.ts`), one new paged list (`paged-match-list.svelte`, on the existing `MatchListView`) shared by the organizer's disputes, the organizer's disputed voids and the player's disputed voids, and the section around the last two (`disputed-voids.svelte`), which hides when empty.
- `features/matches/settle.ts`: words and refusals for a void. `find-to-settle.ts`: the match from either of the organizer's lists, for the match page and the correction page.
- `features/record-match/service.ts`: `correctDisputedVoid`. `form.svelte.ts`, `components/record-form.svelte`: the settling mode says "keep the void" and not "void the match" for a voided match, under Players and under the save button.
- `features/notifications/copy.ts`, `wording.ts`: the new kind, in the list that checks every kind.
- `mocks/store.ts`, `handlers/open.ts`, and the validation helper for the two bodies.
- Test builders, tests next to each file, `app/e2e/`.
- Comments that describe the old state (`features/matches/index.ts`), `app/AGENTS.md`, and `plans/organizer-event-matches/plan.md` where it says the app says nothing about void disputes.

## Design

### The match page, for a player

The status panel keeps the title "Voided" and says one or two sentences by `voidDispute`, checked in this order:

| State | Text | Action |
| --- | --- | --- |
| `outcome` `upheld` | The void was disputed, and the event's organizer kept it. | none |
| `restored` | The void was disputed, and the event's organizer restored the match. It's recorded again as a new match, with a new code. | link "Go to your matches" |
| `corrected` | The void was disputed, and the event's organizer recorded the right result as a new match, with a new code. If you're in it, it's in your matches. | the same link |
| `expired` | The void was disputed, but the organizer didn't settle it in time, so the match stays voided. | none |
| open, mine open | You disputed this void. The event's organizer can settle it until {ends_on}. The match stays voided and doesn't count meanwhile. | Withdraw my dispute |
| open, mine withdrawn | You withdrew your dispute, but another player still disputes this void. The organizer can settle it until {ends_on}. | none |
| open, otherwise | A player disputed this void. The organizer can settle it until {ends_on}. The match stays voided meanwhile. With a date to dispute: You can dispute it too until {date}. | Dispute this void, with a date |
| not open, with a date | The event's organizer voided this match, so it doesn't count. If that's wrong, you can dispute the void until {date}. | Dispute this void |
| not open, mine withdrawn | You withdrew your dispute, so you can't dispute this void again. The match stays voided. | none |
| anything else | as today | none |

- If nobody settles a dispute by `ends_on`, the void stands. An info popover next to the title says so while it is open.
- A non-player member sees "A player disputed this void..." and the settle section.
- Dates are formatted as the app formats other day-only dates. Never through a local time zone.
- The panel's edge: `disputed` while a void dispute is open, else `plain`. "Dispute this void" alone is no "needs your action", as a confirmed match's Dispute is not. It is not in Needs you or the bell count.
- The buttons have their own ids. A dispute went through when the answer's `mine` is `open`, else the page says the void can be disputed only once. `changed()` and `refresh()` compare `voidDispute` too. A conflict reads the match again and says why.
- `matchTag` stays "Voided".

### Matches

With the Disputed pill on and not every pill, a section "Disputed voids" under the matches, on every page of the list. It shows only when it has a match or failed to load. One line says the matches stay voided while the organizer settles. Its own paging is in-page state, as in the organizer area. Without the pill, those matches are in the list as Voided.

### The organizer area

A section "Disputed voids to settle" right after "Disputes to settle", with the same shared list, only when it has a match or failed to load. Without two-factor it asks nothing, and the first section already says why.

### Settling

- `read()` in `match-view` falls back to `findOrganizerVoidDispute` after `findOrganizerDispute` on a 404. `listed` is then true, and the status the match had in that read picks the words (`ofVoid`). Not the cached status: settling changes it before the page leaves. The existing reread when the memberships arrive covers it.
- The settle section and dialog take that kind. For a void: "Keep the void" (It stays voided and doesn't count.) and "Restore the match" (It's recorded again as a new match with a new code.), button "Keep or restore", and "Record the right result" to `/matches/{code}/settle`.
- `SettleView` finds the match in either list, and sends to `correctDisputedVoid` for a voided one. Its private player note offers keeping the void or restoring.
- A 404 on `restored` reads the list again to tell a missing consent from a lost right (criterion 9). If that read fails, say both reasons, as the correction's 404 does.
- The restored match may be put on hold as a near copy, so a toast says it was recorded again, not that it counts.
- After a settle the page goes to `/organizer`. The old match leaves the cache. The new one is cached under its own code only.

### Mocks

- `MockMatch` gets the time the organizer voided it (only `voidEventMatch` on a match that was not disputed) and its void dispute rows (player, time opened, outcome). One helper builds `void_dispute` for a viewer as `_void_dispute_out` does. 30 days to dispute, 30 days to settle.
- `maySettle` already has the organizer rule. Settling a void counts as a settled dispute (`settledDispute`).
- Restoring makes a new confirmed match with the same content, refuses a date outside the Event (422 under `match`), an exact copy (409) and a missing club consent (404). A dispute queues `match_void_disputed` for the players who have not disputed and the members who may settle, when it opens the case. Only for accounts the mocks have.
- Fixtures: no change. There is no voided Event match to mark, and a new one would change the counts other tests assert. Tests void the counted Event match, through the organizer's void or in the mock state. `maySettle` ignores an organizer's trial, as before, and only the void's rule checks it.

## Order of work

1. Domain and mapper, test builders.
2. Mocks, tests first.
3. Player: services, status, match page, then Matches.
4. Organizer: services, lists, dialog, then the correction.
5. Notifications.
6. e2e, comments, docs.

## Risks

- `match-view.svelte` holds many race rules. Add cases, keep its order, and reuse `act()`.
- The settle dialog's 404 and 409 close it today. A refused restore must not.
- Two lists in the organizer area now load side by side. One failing must not hide the other.
- The mocks could agree with the app and not with the backend. Follow the backend's functions.

## Not in this change

- A direct link to the new match: the API has none. A follow-up backend issue can add it.
- A settle link on the Event's own match page.
- Anything under `site/`. The Privacy Policy already covers void disputes and their notices.

## Proof

- 1, 2, 3, 4, 11: `status.test.ts` for every row of the table, `status-panel` and `match-view` component tests with each action, its refusal and a repeat that changed nothing.
- 5, 6: `history-view` and organizer list component tests (some, none, failed, more than a page), `services.test.ts`.
- 7, 8, 9: settle dialog and `settle-view` component tests for each refusal, `service.test.ts`, record form tests for the words.
- 10: `wording.test.ts`, `push.test.ts`.
- 12: `mappers-older-backend.test.ts`, and a 404 on each list.
- 13: tests where the account or the match changes before the answer, next to the existing ones.
- 14: mock tests for each rule.
- e2e, with axe and no sideways scroll at 320px: a player disputes and withdraws. A member restores, keeps, and corrects.
- By hand, mocks on, at 320px and from `lg`, both themes, with a keyboard: each state of the panel, both dialogs, a refused restore, loading, empty and failed lists.
- Measured on `main` at a58c9ef6: 5881 unit tests pass. No test asserts that two inputs behave alike or that a phrase is absent from today's output.

## Decisions

- The app leads to Matches for a restored or corrected match, since the API doesn't say which match replaced the old one.
- The void sections hide when empty. Most players and members never have one, and a second empty box says nothing. When the list did not load, the section has its title and the error, without the line about "these matches".
- The notice reads "The void of a match was disputed. The event's organizer can settle it. The match stays voided meanwhile." It goes to players and to members, so it says nothing that is true for one of them only.
- After a settle, a toast says what was recorded, never that the match counts, since the new match can be put on hold as a near copy.
- The line under the chosen option of the settle dialog had a contrast of about 2 to 1, also for an ordinary dispute. It is fixed here, with its own test (`e2e/settle-choice-contrast.spec.ts`), because the two new options would have had it too.
- A refused action belongs to the account that sent it, for every action on the match page, not only the two about a void. When another account signed in before the refusal came, `act()` in `match-view` stops there, with no new read. When it signed in during the read that follows, `refresh()` drops what it finds. A successful answer of the older actions is not checked yet (frontend#609).
