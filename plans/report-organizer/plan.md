# Report an Event's organizer to OPEN Moderators (issue #220)

**Status:** done

Risk tier: Medium. It adds a new dialog with a form and five answers to handle (stateful UI a unit test can't fully cover) and a new API call, across about 10 files. It changes no existing behavior and nothing security sensitive: the backend decides who may report and keeps the reporter's name from the organizer.

Domain skills: superpowers:test-driven-development, invoke. frontend-design and impeccable, not applicable because the change reuses the existing Section, Dialog, RadioGroup, Alert and Button components with no new visual design. No Svelte, SvelteKit or Tailwind skill is installed; the repo's own rules (`app/AGENTS.md`: Reuse before you build, spacing, headings, sections) apply instead.

## Goal

A dispute on an Event match goes to the Event's organizer, who may be the party at fault. A player can report that organizer to OPEN Moderators, who decide whether it stays verified (backend#271, `POST /api/v1/organizers/{code}/reports`, `report_organizer`). This is step S9 of `plans/frontend-v1-2/`.

## Acceptance criteria

1. The match page of a match with an Event (`match.event` not null) shows a section titled "Event organizer" after Details, with one sentence and an outline button "Report this organizer". A match with no Event shows neither the section nor the button. A match with only a Club shows neither.
2. Nothing on the page or in the dialog shows an organizer name. `MatchOut` has none. The copy says "this event's organizer" and shows the Event's name (`match.event.name`).
3. The button opens a dialog (`#lib/ui/dialog`, a bottom sheet under `md`) titled "Report this event's organizer", which names the Event, then asks for one reason with a radio group (`#lib/ui/radio-group`), in this order and these words:
   - `wrong_results`: "It records wrong results"
   - `fake_matches`: "It records matches that didn't happen"
   - `ignores_disputes`: "It ignores disputes"
   - `misuses_player_data`: "It misuses player data"
   - `other`: "Something else"
   There is no free-text field.
4. The dialog says, before the send button, exactly: "The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified."
5. Pressing "Send report" with no reason chosen sends nothing and shows "Choose a reason." on the group, with focus moved to the group. With a reason it sends `POST /api/v1/organizers/{match.event.organizer}/reports` with `{ "reason": <value> }` through the generated `api.open` client and the generated types (no hand-written request or response types). The button reads "Sending…" and is `aria-disabled` while the call is out, and a second press sends nothing.
6. Answers:
   - 201: the dialog closes, a toast says "Report sent to OPEN Moderators.", and the section's text becomes "You reported this event's organizer. OPEN Moderators will review it." with no button, for the rest of the visit to this match.
   - 409: the dialog closes and the section reads "You already have an open report on this organizer. OPEN Moderators will review it." with no button.
   - 404: the dialog closes and the section reads "This organizer can't be reported now. It may no longer be verified." with no button. Nothing says something broke.
   - 429: the dialog stays open with an alert "You've sent too many reports today. Try again <wait>." where `<wait>` comes from the error's `retryAfter` through the existing `waitText` in `features/record-match/search.ts` ("in 3 hours"; "in a minute" without a header). The reason stays chosen.
   - 401: the app's session-expiry handling (`watchSessionExpiry`, wired in the root layout) marks the session expired, and the route's `requireSession` sends the player to sign in with `next` back to this match. As a fallback, should the dialog still be showing, it stays open with an alert "Your session ended. Sign in again to send the report." and a "Sign in" link that returns to this match (same `?next=` form as the page's signed-out state).
   - 403 with code `mfa_required`: the alert shows the error's `message` (as `actionProblem` does).
   - Network failure: the alert says "This needs a connection. Check it, then try again." Any other failure: "We couldn't send the report. Try again."
   After a 409, 404 or 201 the state is per match code and held in memory only (no `localStorage`).
7. Keyboard: the button, every radio, Cancel and Send are reachable with Tab and arrow keys; Escape and Cancel close the dialog and focus returns to "Report this organizer". After a 201, 409 or 404 focus moves to the section's text (it has `tabindex="-1"`), since the button is gone. Works at 360px wide with no horizontal scroll.
8. Mock API (`PUBLIC_API_MOCK`): `POST /api/v1/organizers/{code}/reports` answers 401 when signed out, 404 for a code that is not a known verified fixture organizer or an account with no Player, 422 for a reason outside `OrganizerReportReason`, 409 when this account already reported that organizer in this mock session, 429 with `Retry-After` after 5 reports by the account in the mock session, else 201 with `OrganizerReportOut`. Its body is checked with the generated types. The mock stores only organizer code, reason and time, never anything else about the reporter beyond the account key the store already uses.
9. Tests: node tests for the service (path, body, each error kind) and the mock handler (each answer); a browser component test for the section and dialog (hidden without an Event, every answer above, validation, focus, the no-organizer-name rule: the rendered text contains no fixture organizer name); an e2e test in `e2e/matches.spec.ts` that opens the made-up Event match, reports with the keyboard only, and sees the sent state, then reloads and gets the 409 state.
10. Docs: `app/src/lib/features/matches/index.ts` header (or the new feature's `index.ts`) says what the report does; `plans/frontend-v1-2/plan.md` ticks S9.

## Files that change

All paths are under `app/` unless noted.

- `src/lib/features/organizer-reports/` (new, self-contained feature):
  - `services.ts`: `reportOrganizer(organizer: string, reason: OrganizerReportReason, { api }?: ApiOption)` calling `api.open.POST('/api/v1/organizers/{code}/reports', …)` through `unwrap`. `OrganizerReportReason` is `components['schemas']['OrganizerReportReason']` from the generated types, re-exported from `#lib/api` if that is the existing pattern, else imported the way other features import generated schema types.
  - `copy.ts`: `REASON_LABELS` (`Record<OrganizerReportReason, string>`, so every reason has a label) and `REASON_ORDER` (the order the dialog lists them), `REPORT_NOTE` (criterion 4), the other dialog and section texts, `STATE_TEXT` for criterion 6, and `reportProblem(cause)` for the dialog alert.
  - `components/report-organizer.svelte`: the section (criterion 1), its state, and the dialog (criterion 3 to 7). Props: `event: { name: string; organizer: string }` and `matchCode` (for the sign-in `next`). It reads and writes its final answers through `state.svelte.ts`. It tracks each send with a counter, so an answer to a send the page has left (another match, even after coming back) is kept for its match. It closes the dialog and moves focus only when that match is on screen with its dialog open again (see Late answers in Decisions).
  - `state.svelte.ts`: the per-match answers, a module-level `SvelteMap` keyed by the account's email and the match code (in memory only).
  - `index.ts`: exports and a header comment explaining the endpoint, the answers, and that no organizer name is ever shown.
  - tests: `services.test.ts`, `copy.test.ts` (labels cover every enum value, no em dash, no "OPEN rating"), `components/report-organizer.svelte.test.ts`, and two frozen regression tests from review: `components/report-organizer-stale-answer.svelte.test.ts` (an answer after A to B to A is stale) and `components/report-organizer-late-answer.svelte.test.ts` (a late answer closes a reopened dialog, and "sent" is never replaced).
- `src/lib/features/record-match/index.ts`: export `waitText` if it isn't exported yet (features import other features only through `index.ts`).
- `src/lib/features/matches/components/match-view.svelte`: render `<ReportOrganizer>` after the Details section when `match.event` is set.
- `src/lib/features/matches/components/match-view.svelte.test.ts`: the section shows on an Event match, not on a match without one.
- `src/lib/mocks/handlers/open.ts` and `src/lib/mocks/store.ts`: the handler and store in criterion 8, following the existing handler and store patterns (typed `http.post`, cookies for the session, the store's reset).
- `src/lib/mocks/organizer-reports.test.ts` (new): the mock answers.
- `src/lib/mocks/validation.ts` and `src/lib/mocks/schema-drift.test.ts`: the mock's copy of `OrganizerReportReason` for the 422, pinned to the schema like the other enums.
- `src/boundaries.test.ts` / `eslint.config.js`: only if the new feature folder needs registering (the `features/*` pattern should capture it).
- `e2e/matches.spec.ts`: the e2e test in criterion 9 (imports `test`, `expect` from `./fixtures`).
- `plans/frontend-v1-2/plan.md`: tick S9.

## Order of work

1. Copy and reasons (`copy.ts`, test first).
2. Service (`services.ts`, test first, with a `createApi` client against MSW node like the other service tests).
3. Mock store and handler, test first.
4. Component, browser test first; then wire it into `match-view.svelte`.
5. e2e test.
6. Docs and plan tick. Then the full gate.

## Risks

- Naming the organizer by mistake. `MatchOut.event` has only the organizer's code; never show the code either (it is not a name, but it adds nothing for a player). The component test asserts no fixture organizer name or code appears.
- Copy that promises more than is true. Criterion 4 is the agreed wording: the backend's own docstring says the organizer never learns who reported it, and the issue says a report changes no match or rating by itself.
- Focus after the dialog closes when the button it would return to is gone (same problem `action-dialog.svelte` solves with `onCloseAutoFocus` and `preventDefault`). Reuse that approach.
- The CSP: no new origin, so `src/csp.ts` doesn't change.
- Riskiest step: the component's async state (a slow answer arriving after the player navigated to another match). The state is keyed by the account's email and the match code. Each send takes a token, so an answer to a send the page has left still records its match's state but shows no toast and no alert. If that match is on screen with the dialog open again, the answer closes it and moves focus to the section text. A stored "sent" is never replaced.

Chosen not to do: no list of the player's past reports (no endpoint), no persistence across reloads (the 409 covers it), no report action on Club-only matches or anywhere else.

## Proof

- Criteria 1, 2: `report-organizer.svelte.test.ts`, `match-view.svelte.test.ts`.
- Criteria 3 to 7: `report-organizer.svelte.test.ts`; 5 and 6 also `services.test.ts`; 7 also the e2e test.
- Stale and late answers (review rounds 1 and 2): `report-organizer-stale-answer.svelte.test.ts` and `report-organizer-late-answer.svelte.test.ts`. Each was committed red before its fix. The late-answer test, after its overflow check was rewritten, still fails without the fix. With the fix stashed, `pnpm exec vitest run src/lib/features/organizer-reports/components/report-organizer-late-answer.svelte.test.ts` in `app/` gave:

  ```
  × closes the reopened dialog and moves focus to the text when an earlier send from this match answers 15028ms
  × keeps "sent" when a later send from the same match answers 409 14987ms
  Error: expect(element).toHaveFocus()
   ❯ src/lib/features/organizer-reports/components/report-organizer-late-answer.svelte.test.ts:83:29
  Caused by: Error: Matcher did not succeed in time.
  ```

  Line 83 is the focus check on the section text, so the test fails for the defect, not for the scroll lock.
- Criterion 8: `src/lib/mocks/organizer-reports.test.ts`.
- Criterion 9: the tests themselves; criterion 10: the diff.
- Live drive (Medium, the changed path): `PUBLIC_API_MOCK=all pnpm dev`, sign in as the mock player, open the Event match, report with the keyboard at 360px wide, see the sent state; report again after reload and see the 409 state.

## Decisions

- **Where it shows.** A section "Event organizer" after Details on an Event match, not a button inside the Details list, so the action has its own heading and the Details list stays facts only.
- **Final answers replace the button.** After a 201, 409 or 404 there is nothing more the player can do here, so the section says where things stand and drops the button. A 429, 401 or connection problem keeps the dialog open so the player can try again.
- **Section sentence.** Before a report the section reads "If this event's organizer records results or handles disputes unfairly, you can report it to OPEN Moderators." It names the two things the reasons are mostly about, in the words the reasons use.
- **How the dialog names the Event.** Its description is "Event: <name>", the same term the Details list uses. The reason group's legend is "Reason", to match "Choose a reason."
- **Reasons as a stack.** The radio group is the app's pill `RadioGroup`, stacked (`orientation="vertical"`) with labels that wrap, because five long labels don't fit in one row at 360px. With nothing chosen, the arrow keys move focus and Space chooses (bits-ui's behavior); once one is chosen the arrows change it.
- **No way out while sending.** As in the Event dialog, Cancel, Escape and a click outside do nothing while the report is out, so its answer lands in the dialog that sent it. The one exception is a late answer from an earlier send of the same match, which closes the dialog even while a newer send is out (see Late answers).
- **Keyed by account and match.** The kept answers are keyed by the signed-in account's email and the match code, so another account on the same device never sees them. A sign-out needs no clearing. An answer that comes back after the page moved to another match is kept for its own match, with no toast. It moves focus only when that match is back on screen with its dialog open (see Late answers).
- **Mock throttle.** Only one fixture organizer is verified, so an account can make only one successful report. The mock's 429 therefore counts every report request of the account (as ninja's throttle counts requests), checked right after sign-in and CSRF, with `Retry-After: 86400`. The sixth request in a mock session gets it.
- **Every alert is destructive.** The dialog's alerts (429, 401, two-factor, connection, anything else) all use the destructive alert, so each is announced as an alert inside the open dialog.
- **401 goes through session expiry.** Every 401 from `api.open` runs the app's `watchSessionExpiry` listener, which expires the session; the route guard then sends the player to sign in and back to the match. The dialog's 401 alert and Sign in link stay as a fallback for when the dialog is still showing, not as the main path.
- **Stale answers (review round 1).** The match page reuses the section across matches, so comparing match codes was not enough: after A to B to A a late answer looked current. Each send takes a token from a counter that every send and match change bumps; only the latest send may show the toast, clear the busy state or move focus, and only when its dialog is still open. Round 2 narrows this: see Late answers.
- **Late answers (review round 2).** A final answer for the match on screen closes an open dialog and moves focus to the section text, whichever send it came from. The toast still shows only for the latest send, so the round 1 stale-answer test holds. So in that case a 201 closes the dialog without the toast (a difference from criterion 6), and the section text says the report was sent. A stored "sent" is never replaced by a later answer, such as a second send's 409.
- **Frozen test rewritten.** The late-answer test first read the body's `overflow` in the same tick that focus moved. bits-ui lifts its body scroll lock on a 24 ms timer (`body-scroll-lock.svelte.js`), measured at about 26 to 27 ms on both the normal and the late-answer close. So that check failed on correct code. With the orchestrator's approval, only that check was rewritten to wait (`expect.poll`, up to 1 second). The pointer-events check and every other assertion are unchanged, and the rewritten test still fails without the fix (see Proof).
