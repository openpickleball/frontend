# Let organizers settle disputes on their Events' matches (issue #219)

**Status:** done

Risk tier: High. It adds organizer-only controls over other players' matches (permissions, even though the backend enforces them), three new API calls, a new route, a new mode of the record-match form, and stateful dialogs and pages, across about 20 files. Rule 6 applies: every control only hides what the backend would refuse.

Domain skills: superpowers:test-driven-development, invoke. frontend-design and impeccable, not applicable because the change reuses the existing Section, Dialog, RadioGroup, Alert, Button, Empty, MatchList and record-match form with no new visual design. No Svelte, SvelteKit or Tailwind skill is installed; the repo's own rules (`app/AGENTS.md`: Reuse before you build, spacing, headings, sections, content security policy) apply instead. chrome-devtools-mcp:a11y-debugging, invoke for the live drive's keyboard and phone-width checks if the browser tools are available.

## Goal

The organizer of an Event settles disputes on its matches after the players (backend ADR 0034, backend#269). Organizer members get an email when an Event match is disputed (backend#272), and since backend#273 they are the last level before the dispute ends. This gives them a place to act: a list of the disputes they can settle in the organizer area, and on each match a way to confirm it, void it, or correct its score, each with a required reason. This is step S8 of `plans/frontend-v1-2/`.

An organizer member acts for its organizer only while their account has two-factor sign-in (backend ADR 0043). Without it the list leaves the organizer's matches out and settling is refused, so the app points such a member to two-factor setup instead of an empty list.

## API facts this plan relies on

From `app/src/lib/api/schema/open.json`:

- `GET /api/v1/me/matches/organizer-disputes` (`list_organizer_disputes`, `PagedMatchOut`, `limit` 1 to 100, default 20, `offset`): every disputed match of an Event run by a verified organizer the account is a member of, when the account has two-factor, except matches its player plays in (or plays in an earlier or later version of). Anyone else gets an empty page. Newest first.
- `POST /api/v1/matches/{code}/resolve-dispute` (`resolve_match_dispute`), body `DisputeResolutionIn` `{ outcome: 'confirmed' | 'voided', reason: string (1 to 1000) }`, answers `MatchOut`. 409: the match is not disputed. 404: anyone who may not settle it. 403: CSRF, or `mfa_required`. 422: invalid body.
- `POST /api/v1/matches/{code}/dispute-correction` (`correct_disputed_match`), body `DisputeCorrectionIn`: `create_match`'s fields (`format`, `played_on`, `team_a`, `team_b`, `games`, optional `best_of`, `game_target`, `scoring_type`) plus `reason` (1 to 1000). The disputed match is voided and the correction is created confirmed and returned (`MatchOut`). Same 409, 404, 403 and 422 as above. It also needs every Club the match names to consent; without it the answer is 404 too.
- `GET /api/v1/matches/{code}` gives players only. An organizer member who settles a match never plays in it, so the match page and the correction page read such a match from the organizer disputes list, as the match page already does from the holds list (S4 decision "Organizers open a held event match from the holds list").
- `MatchOut.event.organizer` is the Event's organizer code. `session.isMemberOf(code)` compares it with the memberships.

## Acceptance criteria

1. Organizer only. Nothing calls `list_organizer_disputes` unless `session.isOrganizer` is true, and not while `session.mfaEnrolled === false`. A non-member never sees the disputes list or any settle control.
2. `/organizer` gains a "Disputes to settle" section above the Events (a `Section`, with the Events list unchanged below it). It lists the matches from `list_organizer_disputes`, 20 per page with Newer and Older buttons (in-page state, not in the address, since `?page=` belongs to the Events list), using `MatchList` and `MatchRow`, so each row opens `/matches/{code}`. The app does not filter the list. Loading, empty ("No disputes to settle" plus one line that disputes on your Events' matches show here), and error (with Try again) states.
3. A member with `session.mfaEnrolled === false` sees, in that section, one sentence that they need two-factor sign-in to see and settle disputes and a "Set up two-factor" link to `ROUTES.twoFactor`, and the list is not requested.
4. On `/matches/{code}`, when `GET matches/{code}` answers 404 and the viewer is an organizer member (criterion 1), the page looks for the match in the organizer disputes list (paged like `findHold`, at most 10 pages of 100) and shows it from there, after the holds list fallback. When the match is found in the disputes list (whichever read gave the match), the page shows a "Settle this dispute" section. For a match the viewer reads with `GET matches/{code}`, the disputes list is read only when the match is disputed, has an Event, and `session.isMemberOf(match.event.organizer)` (and criterion 1 holds). Settle controls show only when the backend listed the match. The viewer's own team or decision is never checked for this: the backend leaves those matches out.
5. The "Settle this dispute" section takes the place of the "Event organizer" report section (`ReportOrganizer`) on a match the viewer can settle, since a member does not report its own organizer. On every other match with an Event the report section shows as today. The settle section has one sentence that as the event's organizer they can settle the dispute, then two buttons: "Confirm or void" (opens a dialog) and "Correct the score" (links to `/matches/{code}/settle`). The organizer is never named on the match page.
6. The "Confirm or void" dialog has a required choice, "Confirm the score" (the match counts) or "Void the match" (it doesn't count), a required reason (a native `<textarea>`, `maxlength` 1000), and next to the field the note: "The reason is kept in the match's record, which can't be erased. Don't name a player in it." Sending with no choice, or with a blank or spaces-only reason, shows a field error and sends nothing. A 422 shows the backend's message on its field (`reason` or `outcome`), or as a form message.
7. A settled match: on 200 the app keeps the returned match in the cache, shows a toast ("Dispute settled. The match counts." for confirmed, "Dispute settled. The match was voided." for voided), and goes to `/organizer`, because a member who did not play can no longer open the match once it leaves the disputes list.
8. A 409 from either settle call means the match is no longer disputed: the app reads the match again (the match page reloads it; the correction page reads the disputes list again) and says "This match is no longer disputed, so there is nothing to settle." If the reload no longer finds the match, the page shows that sentence with a "Back to disputes" link to `/organizer` instead of the generic not-found text.
9. A 404 from either settle call means the member can't settle it: the app says "You can't settle this dispute. You may no longer be a member of its organizer, or it may need a club's consent." (correction only adds the club part; the resolve message drops it), reads the memberships again (`loadAccountState`, as `features/organizer/services.ts` does), and hides the settle controls on the match page. A 403 `mfa_required` shows the backend's message. A network failure says to check the connection and try again, and keeps what was entered.
10. `/matches/{code}/settle` is members only (its `load` returns 404 for an account with no memberships, as `/organizer` does). It reads the match from the organizer disputes list only. Found: the record-match form in a new `settling` mode, filled from the match, players and format fixed, with a required reason field with the same note as criterion 6, and the submit note: "This voids the disputed match and records the corrected one with a new match code. The corrected match is confirmed and counts." Not found: "This dispute isn't open for you to settle. It may have been settled already." and "Back to disputes". A match with a private player (a null player code): the form isn't offered, the page says the app can't name a private player in a correction and that they can still confirm or void it, with a link back to the match.
11. In `settling` mode the form's team headings read "First team" and "Second team", not "Your team" and "Opponents", the first team's first player shows as a fixed slot with their name (not "Your OPEN code"), and the games columns and score field labels name the first and second team. It sends `correct_disputed_match` with the reason, without the "you must be one of the players" check (the organizer is not a player). It never queues offline and keeps nothing in `sessionStorage`. On 200: toast "Correction saved. The corrected match counts." and go to `/organizer`.
12. Mock handlers for the three operations in `src/lib/mocks/handlers/open.ts` and the store, matching the API facts above: the list leaves out matches the account's player plays in, lists nothing for an account without two-factor or not a member of a verified organizer; resolve and correction answer 404 to anyone who can't settle, 409 for a match that is not disputed, 422 for a blank reason (`minLength` 1); a correction voids the old match and creates a confirmed one. Made-up data only: the existing `EVENT_MATCH` (Larkspur, disputed) is settleable by `MANAGER_EMAIL` (two-factor, Larkspur member); `ORGANIZER_EMAIL` (no two-factor) gets the empty list. No real player data.
13. Tests, including a blank reason, a 409 and a 404 for both settle calls: node tests for the services (paths, bodies, the paging lookup and its cap) and the mock handlers (every answer above); browser component tests for the disputes section (list, empty, error, no two-factor, non-member never calls), the match page settle section (shown only when listed, replaces the report section, hidden for a non-member and a member whose list lacks it), the dialog (validation, each answer, focus back on close) and the settle page (form labels, reason validation, 409, 404, private player); an e2e test (`e2e/organizer-disputes.spec.ts`, importing `test` and `expect` from `./fixtures`) that signs in as the mock manager, opens the dispute from `/organizer`, and confirms it with the keyboard only, at the Pixel 7 width.
14. Works at phone widths (no horizontal scroll at 360px) and with a keyboard: every control reachable, the dialog traps and returns focus, a failed send moves focus to the error.
15. Docs: `features/matches/index.ts` and `features/record-match/index.ts` doc comments describe the new parts; `plans/frontend-v1-2/plan.md` ticks S8 and records the decisions below. No copy says "moderator", "OPEN rating" or names a player, and no em dash.

## Files that change

- `app/src/lib/features/matches/services.ts` (+ `services.test.ts`): `listOrganizerDisputes(offset, { limit, cache, api })` (caches every match), `findOrganizerDispute(code)` (paged lookup like `findHold`, 10 pages of 100, null past the cap), `resolveDispute(code, outcome, reason)` (caches the result). Resolve's 404 reads the memberships again before throwing, as `features/organizer/services.ts` `refreshOn` does.
- `app/src/lib/features/matches/settle.ts` (+ `settle.test.ts`): the settle copy constants and `settleProblem(error, action)` mapping an error to the copy in criteria 8 and 9.
- `app/src/lib/features/matches/components/organizer-disputes.svelte` (+ browser test): the `/organizer` section (criteria 2 and 3), inside `CodeGate` for `MatchList`'s `you`.
- `app/src/lib/features/matches/components/settle-section.svelte` and `settle-dialog.svelte` (+ browser tests): criteria 5 to 9 on the match page. The dialog follows `features/organizer-reports/components/report-organizer.svelte` (Dialog, RadioGroup, FieldSet, FieldError, Spinner, focus handling).
- `app/src/lib/features/matches/components/match-view.svelte` (+ `match-view.svelte.test.ts`): the third fallback in `read`, the `listed` state, the settle section in place of `ReportOrganizer` when listed, the "no longer disputed" not-found text (criterion 8), and the dialog's 409 reload.
- `app/src/lib/features/matches/components/settle-view.svelte` (+ browser test): the `/matches/{code}/settle` page body (criterion 10).
- `app/src/lib/features/matches/index.ts`: export `OrganizerDisputes` and `SettleView`; update the doc comment.
- `app/src/routes/matches/[code]/settle/+page.svelte`, `+page.ts`: the route, members only.
- `app/src/routes/organizer/+page.svelte`: render `OrganizerDisputes` above `OrganizerEvents`.
- `app/src/lib/features/record-match/service.ts` (+ `service.test.ts`): `correctDisputedMatch(code, input, reason, options)`; `checkedBody` takes the player check as optional.
- `app/src/lib/features/record-match/form.svelte.ts` (+ `form.svelte.test.ts`): a `settling` option: `reason` state and its required check (key `reason`, after the games in the summary order), and 404 and 409 failures with the settle copy.
- `app/src/lib/features/record-match/components/record-form.svelte` (+ `record-form.svelte.test.ts`): `settling={{ code, draft }}` prop; the labels in criterion 11, the reason field, the submit note, the failure text for 404 and 409 with "Back to disputes". `player-slot.svelte` only if the fixed first slot needs a name.
- `app/src/lib/features/record-match/index.ts`: export `correctDisputedMatch`; doc comment.
- `app/src/lib/mocks/store.ts`, `app/src/lib/mocks/handlers/open.ts` (+ a new `app/src/lib/mocks/organizer-disputes.test.ts`): criterion 12. `fixtures.ts` only if a fixture is needed (made-up data).
- `app/e2e/organizer-disputes.spec.ts`: criterion 13.
- `plans/frontend-v1-2/plan.md`: tick S8 and add the decisions.

`status-panel.svelte`, `match-row.svelte` and `scoreboard.svelte` (issue #129's scope) are not expected to change. If one does, adopt the #129 component in the same change.

## Order of work

1. Services and their tests (`matches/services.ts`, `record-match/service.ts`).
2. Mock store and handlers and their tests.
3. `settle.ts` copy and error mapping.
4. Settle dialog and section, then `match-view.svelte` (fallback, listed state, 409 reload, not-found text).
5. Record form `settling` mode, then `settle-view.svelte` and the route.
6. `organizer-disputes.svelte` and the `/organizer` page.
7. e2e test, docs, the v1.2 plan.
8. Gate and live drive.

## Risks

- The match page's `read` gains a third parallel read. A non-member must never make it (criterion 1), and the page's stale-read guards (`run`, `result.code`) must cover the new `listed` state, so a late list answer for another code can't show settle controls.
- `RecordForm` assumes `own` is the signed-in player in several places (team A, draft key, labels, the player check). `settling` passes the first team's first player as the form's anchor, so the team logic holds; every place that says "you" must read the settling labels instead, and the player check must not run for it. Existing record and correct modes must not change: their tests stay green untouched.
- After a settle, the member can no longer read the match (it leaves the list and `GET matches/{code}` is players only), so a reload of the match page must not show stale controls. Going to `/organizer` avoids that.
- The paged lookup trusts `count`; the cap keeps a wrong count from looping.
- CSP: no new origin, no inline script or style.

## Proof

- Criterion 1: `services.test.ts` (no call path), `match-view.svelte.test.ts` and `organizer-disputes.svelte.test.ts` assert no request to `/me/matches/organizer-disputes` for a non-member and for `mfaEnrolled === false`.
- Criteria 2, 3: `organizer-disputes.svelte.test.ts`; e2e.
- Criteria 4, 5: `match-view.svelte.test.ts`, `settle-section.svelte.test.ts`.
- Criteria 6 to 9: `settle-dialog.svelte.test.ts`, `settle.test.ts`, `match-view.svelte.test.ts` (409 reload, not-found text).
- Criteria 10, 11: `settle-view.svelte.test.ts`, `record-form.svelte.test.ts`, `form.svelte.test.ts`, `record-match/service.test.ts`.
- Criterion 12: `mocks/organizer-disputes.test.ts`.
- Criterion 14: the e2e test at Pixel 7 with the keyboard; live drive at 360px.
- Live drive (High: changed path plus failure and edge paths), with `PUBLIC_API_MOCK=all pnpm dev` in `app/`: as the mock manager, open `/organizer`, see the dispute, open it, confirm it with a reason and land on `/organizer` with the list now empty; reload the mock, correct the score on `/matches/<code>/settle` and land on `/organizer`; try a blank reason on both; as the mock organizer without two-factor, see the two-factor prompt and no list request; as a player in the match, see the report section and no settle section. Check both themes and 360px width.
- Pages opened from an address wait for the memberships (a defect the live drive found): `match-view-memberships-late.svelte.test.ts` and `settle-view-memberships-late.svelte.test.ts`, frozen. With the rewritten stubs (f431651), at 4a4bf1a (the feature without the fix) both fail because the settle UI never shows: `Cannot find element with locator: getByRole('region', { name: 'Settle this dispute' })` and `... getByRole('heading', { name: 'First team' })`. At the merge base ee77618 the settle-view test fails at import (`Failed to import test file`, no settle view yet) and the match-view test fails with `TypeError: Cannot read properties of undefined (reading 'mockResolvedValue')` (no `findOrganizerDispute` yet). With the fix both pass.
- Measured on `origin/main` (ee77618) for the "phrase absent" checks: `grep -rn "organizer-disputes\|resolve-dispute\|dispute-correction" app/src --include=*.ts --include=*.svelte | grep -v generated` prints nothing, so no code calls the three operations today.

## Decisions

- **The disputes list lives on `/organizer`, above the Events.** The organizer area has one page and one nav entry (Events, #217). A second page would need a second nav entry on a six-tab bar.
- **The match page reads a settleable match from the disputes list.** `GET matches/{code}` gives players only, and a member who plays in a match can't settle it, so a member who settles never gets the match from it. The page falls back to the list on a 404, as it does for holds.
- **The settle section replaces the report section.** A member who can settle is the organizer the report section would report.
- **After settling, go to `/organizer`.** The member can no longer read the match, so staying would show a page that a reload takes away.
- **Correct on its own page, reusing the record-match form.** As the player correction does (S5). The form gains a `settling` mode rather than a second form.
- **A private player blocks the correction only.** The API gives no code for a private player, and a correction must name the same players. Confirm and void still work.
- **`settling` takes the first player's name too (found while building).** The form's `own` is the first team's first player, so `settling={{ code, draft, name }}` carries their name for the fixed slot, and the stand-in for tests is a `settle` prop, since the service takes a reason. The form tells the page about a 409 or a 404 with `onrefused`. `player-slot.svelte` did not change: a `fixed` slot with a name already shows it.
- **The settle copy the form needs lives in `record-match` (found while building).** `features/matches` imports `features/record-match`, so the form's 404, 409, reason and submit texts are defined there and `settle.ts` reuses them, with no import back.
- **The disputes section needs a player code (found while building).** It sits in `CodeGate` for `MatchList`'s `you`, as planned, and so does the match page. A member with no player yet (the mock manager) is asked for the player details once, as on Home. The e2e test fills them in. The correction page needs no player code.
- **The dialog's tests render it through the section (found while building).** `settle-dialog.svelte.test.ts` opens the dialog from `SettleSection`, so it covers the focus coming back to the "Confirm or void" button.
- **Wait for the memberships on a page opened from an address (found in the live drive).** The match page reads again once the account may list organizer disputes, when the first read found nothing or did not list a disputed Event match. The correction page shows its loading state until the memberships are known, and reads again when whether it may list changes.
- **Two frozen tests were rewritten, approved by the orchestrator.** Both stubbed `listOrganizerDisputes`, but `findOrganizerDispute` calls it inside `services.ts`, which a module mock can't replace, so no fix could make them pass. First approval: `match-view-memberships-late.svelte.test.ts` stubs `findOrganizerDispute` to resolve to the match. Second approval: `settle-view-memberships-late.svelte.test.ts` stubs it to answer only when the real `mayListOrganizerDisputes` allows, because that check is inside the stubbed function and a stub that always answers passed without the fix. Assertions unchanged. Revert f431651 to undo both.
