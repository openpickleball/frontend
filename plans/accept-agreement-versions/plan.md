# Plan: Ask players to accept new agreement versions when the API holds them (issue #457)

**Status:** done

Risk tier: High. It handles an account hold that backend ADR 0082 enforces (an auth and permission path), records a legal acceptance, changes the API contract snapshot, and adds stateful UI that every screen can trigger. Backend `main` has `PRIVACY_POLICY_VERSION = 8`, so every existing player is held on the next backend release until this ships.

Domain skills: chrome-devtools-mcp:a11y-debugging: invoke during the live drive (focus, names, 320px, keyboard). frontend-design and impeccable: not applicable, because the notice reuses the existing Alert callout, checkbox and button styles with no new visual direction. django, django-allauth, django-ninja-api: not applicable, because the backend is read only here (its contract is read from ADR 0082 and `origin/main`).

## Goal

When the backend answers 403 `agreements_required` to any first-party call, from any screen, the app shows which agreement changed (Terms of Service, Privacy Policy, or both), with links to the published pages, and lets the player accept them. After the accept, what was blocked loads again. Sign out, the data export and account deletion stay reachable while held.

## Backend contract (backend `origin/main`, ADR 0082, `apps/accounts/api.py`, `config/auth.py`)

- Held: every `account_auth` operation answers 403 `{"code": "agreements_required", "message": "Accept the current Terms of Service and Privacy Policy to continue."}`. Order: 401 (no account), then the CSRF 403, then 403 `mfa_required`, then 403 `agreements_required`. So the MFA flow always comes first.
- Exempt (work while held, MFA still applies): `get_current_account` (GET `/api/v1/accounts/me`), `delete_current_account` (DELETE `/api/v1/accounts/me`), `request_data_export` (POST `/api/v1/me/export`), `download_data_export` (POST `/api/v1/me/export/download`), `get_agreements` and `accept_agreements`. allauth's endpoints are never held (sign out, sessions, MFA, reauthentication).
- `get_agreements`: GET `/api/v1/accounts/me/agreements` -> 200 `{agreements: [{agreement: "terms_of_service" | "privacy_policy", current_version, accepted_version | null, pending}]}`, Terms first.
- `accept_agreements`: POST `/api/v1/accounts/me/agreements` with `{accepted_terms, accepted_privacy}`. Each pending agreement's field must be JSON `true`, else 422 `validation_error` with one `errors` item per refused field (`loc: ["body", "accepted_terms"]`, `type: "required"`, messages "Accept the Terms of Service." and "Accept the Privacy Policy.") and nothing recorded. A field for an agreement that is not pending is ignored. 200 returns the same list as `get_agreements`. 404 when the account was deleted while it ran. Accepting with nothing pending succeeds and changes nothing.
- Current versions: Terms 3, Privacy 8.

## Acceptance criteria

1. `app/src/lib/api/schema/open.json` is synced from backend `origin/main` with `pnpm api:pull` (using `BACKEND_DIR`), and `generated/open.d.ts` with `pnpm api:gen`. No generated file is hand-edited. Anything the sync breaks is fixed only as far as the sync forces (known: the mock data export lacks the new `signup_hold` field).
2. The API client layer (`client.ts`) notices every 403 with code `agreements_required` from `open` and `upload`, and calls the registered listeners. The caller still gets the response. `errors.ts` exports `AGREEMENTS_REQUIRED` and gives it its own player message.
3. A held player sees one notice, from any screen (including bare account pages and on load), that names only the pending agreements, each with a link to `https://openpb.org/terms/` or `https://openpb.org/privacy/` that opens in a new tab (`target="_blank" rel="noopener"`, visually hidden " (opens in a new tab)"). One checkbox per pending agreement, and one Accept button.
4. Accept sends `accepted_terms` and `accepted_privacy` only for the pending agreements, as `true`. A box left unticked shows the backend's message on that field before sending. A 422 shows its field errors on the fields. Any other failure shows a plain message and keeps the notice, with the boxes still ticked, so the player can try again.
5. After a successful accept the notice goes away and what was blocked runs again: the page's loads rerun (`invalidateAll`), the player's code, Needs you and notifications reload, and the offline queue sends the matches the hold kept waiting.
6. While held, sign out works from the notice and from the nav, and the data export and account deletion stay reachable (Settings). Screens behind the notice that show their own error say to accept the update, never "verify your email", "you can only confirm a match you played in" or another misleading refusal. Queued offline matches are kept, never marked refused, while held.
7. A 403 `mfa_required` is still handled by the existing MFA toast first. Nothing in this change weakens an auth, MFA, session, CSRF or verification check, and nothing new is stored in the browser (no `localStorage`, `sessionStorage`, cookie or IndexedDB key).
8. Held mid-session: when a call made after the page loaded is refused, the notice appears and focus moves to its heading, clear of the top bar. Held on load: the notice shows and the page underneath does not claim another problem.
9. The notice works at 320px wide with no horizontal scroll, and fully by keyboard (links, boxes, Accept, Sign out).
10. Tests: unit, component and e2e (mocks, made-up accounts only) for held on load, held mid-session, accept, accept failure (422 and a server or network failure), both agreements pending and one pending, 320px and keyboard. `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:build` (after a `PUBLIC_API_MOCK=off` build) and `pnpm e2e` pass.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts`: synced (scripts only).
- `app/src/lib/mocks/store.ts`: `signup_hold: null` in the mock export (forced by the sync). Agreement state per mock account, current versions (Terms 3, Privacy 8), `agreementsPendingNow()`, `agreementStatuses()`, `acceptAgreements(body)`, and a `__openMock` helper to move a version mid-session for e2e.
- `app/src/lib/mocks/fixtures.ts`: two made-up accounts: one that accepted older versions of both, one that accepted the current Terms and an older Privacy Policy. Every other fixture account has accepted the current versions.
- `app/src/lib/mocks/handlers/open.ts`: a catch-all right after the `mfa_required` one: when the signed-in account has a pending agreement and the request is not one of the six exempt operations, the CSRF check for unsafe methods, then 403 `agreements_required` with the backend's message. Handlers for GET and POST `/api/v1/accounts/me/agreements`, with the backend's 422 shape.
- `app/src/lib/mocks/browser.ts`: expose the helper on `window.__openMock`.
- `app/src/lib/api/errors.ts`: `AGREEMENTS_REQUIRED` and `AGREEMENTS_REQUIRED_MESSAGE` ("Accept the updated terms at the top of the page, then try again." or close), in `FORBIDDEN_MESSAGES`. Exported from `api/index.ts`.
- `app/src/lib/api/client.ts`: `onAgreementsRequired(listener)` beside `onMfaRequired`, reading the code from a clone as `errorCode` does.
- `app/src/lib/features/auth/agreements.svelte.ts` (new): the `agreements` runes store: `status` (`clear`, `loading`, `held`, `error`), the pending list, the field errors, `submitting`, a failure message. `watchAgreementsRequired(onAccepted)` subscribes once (root layout), ignores refusals when nobody is signed in, and reads `get_agreements` once per hold (concurrent refusals share one read). A read that shows nothing pending clears the hold and calls `onAccepted`. `accept(ticked)` posts the body, maps a 422 to field errors, and on 200 with nothing pending clears and calls `onAccepted`. Bound to the account it was raised for: a sign out or account switch clears it (`reset()`), and an answer for an account that is no longer signed in is dropped.
- `app/src/lib/features/auth/components/agreements-notice.svelte` (new): the boxed callout (Alert), heading, one checkbox per pending agreement in the signup step's markup ("I agree to the updated Terms of Service" with the link), field errors with `fieldA11y`, the Accept button with a spinner while sending, a failure line, a short line that the data export and account deletion are still in Settings, and `SignOutButton`. Its heading takes focus when the hold starts after the page loaded, with `scroll-mt-(--header-height)` as the sign-in notice does.
- `app/src/lib/features/auth/index.ts`: export the store, watcher and component, and document them in the header comment.
- `app/src/routes/+layout.svelte`: register the watcher once (beside `watchMfaRequired`), render the notice above the page for a signed-in player (also on bare account pages), reset the store on account change, and on accept run `invalidateAll()`, reload `myCode`, `needsYou`, `notifications`, and flush the offline queue.
- `app/src/lib/features/players/my-code.svelte.ts` and `own-code-gate.svelte`: a 403 `agreements_required` ends in a new status `agreements-required`, not `unverified`. The gate shows a one-line pointer to the notice instead of the verify-email text.
- `app/src/lib/features/offline/send.ts`, `queue.svelte.ts`, `copy.ts`, `components/queue-notice.svelte`: outcome and wait reason `agreements`: kept, never refused, with copy that says to accept the update first; Send now is offered after it.
- `app/src/lib/features/record-match/form.svelte.ts` and `app/src/lib/features/matches/action-problem.ts`: treat `agreements_required` like `mfa_required` (show the message, not a refusal). The implementer sweeps every other `MFA_REQUIRED` and `kind === 'forbidden'` branch in `app/src/lib/features/` and does the same where a held player would otherwise read a misleading refusal.
- Tests next to each file, and `app/e2e/agreements.spec.ts` (new).
- `app/src/lib/api/README.md`: one line for `onAgreementsRequired`.

Not changed: `site/` and the Privacy Policy (no new storage, script or origin), `src/csp.ts` (links only, no new origin).

## Order of work

- [x] 1. Commit the schema sync with the `signup_hold` mock fix alone.
- [x] 2. Red then green: `errors.ts` and `client.ts` listener, with `client.test.ts` and an errors test.
- [x] 3. Red then green: mock state, catch-all and the two handlers, with mock tests (exempt list, CSRF order, MFA first, 422 shape, accept only pending, one pending and both).
- [x] 4. Red then green: `agreements.svelte.ts` store tests (held, one read for many refusals, nothing pending clears, accept ok, 422, server and network failure, account switch drops the answer, reset).
- [x] 5. Red then green: `agreements-notice.svelte` component tests (both pending, one pending, links and new tab text, unticked box error, 422 errors with `aria-invalid` and `aria-describedby`, failure line, Sign out present, focus on mid-session hold, no horizontal overflow at 320px, keyboard order).
- [x] 6. Layout wiring, with a root layout test that a hold shows the notice and an accept reruns the loads.
- [x] 7. Red then green: my-code status, offline outcome and copy, record form and action problem messages.
- [x] 8. e2e `agreements.spec.ts`: held on load with both pending, accept, page loads; one pending; accept with an unticked box; held mid-session through the `__openMock` helper; Settings data export and delete dialog reachable while held; sign out while held; 320px keyboard-only accept. Made-up accounts only.
- [x] 9. Docs: `api/README.md`, `features/auth/index.ts` comment. Full gate, then live drive in the mock dev server at 320px and by keyboard.

## Risks

- A loop: if the accept response still lists a pending agreement (a version moved during the accept), the notice must stay with the new list, never retry by itself.
- Many parallel refusals at load (code, Needs you, notifications) must cause one read, not one per refusal.
- An answer arriving after a sign out or account switch must not show the last account's hold.
- Marking queued matches refused while held would lose them: covered by the offline change and its tests.
- Focus stealing: only move focus when the hold starts after the page loaded, once per hold, and never while a dialog (reauth prompt) is open.

## Proof

- Criteria 1: `git diff --stat` shows only the snapshot, the generated file and the forced mock fix in the sync commit; `pnpm check` green.
- 2: `client.test.ts`. 3, 4, 8, 9: component tests and e2e. 5: store and layout tests, e2e (page content and code appear after accept). 6: e2e Settings and sign out while held; my-code, offline, record and action-problem tests. 7: unit test that a 403 `mfa_required` does not trigger the agreements listener, mock test that MFA answers first; `git diff` has no storage API use. 10: the gate output.
- Live drive: mock dev server, sign in as each new fixture account, at 320px, keyboard only: notice, links, unticked error, accept, page loads; mid-session via `window.__openMock`.
- Review round 1, F5 frozen tests after their type-only fixture fix: with the fixture edit applied on the red commit `7797931` (no production fix), both still fail for the F5 reason. `account-state-agreements-held.test.ts`: `expected [] to deeply equal [ { organizer: 'G-K7MQ-2RD4', ... } ]`. `refresh-agreements-held.test.ts`: `expected 1 to be +0` (the memberships were read again). 2 failed of 2.
- Measured on `origin/main`: `failureStatus` in `my-code.svelte.ts` maps any 403 other than `mfa_required` to `unverified`, and `outcomeOf` in `offline/send.ts` maps it to `refused`. So without this change a held player is told to verify their email and their queued matches are marked refused.

## Decisions

- **A callout above the page, not a modal dialog.** A modal would cover Settings, where the data export and account deletion live, and the nav's Sign out. The backend keeps those working while held (ADR 0082), so the app keeps them reachable: the notice sits above every page as a boxed callout, like the offline queue notice, and the rest of the app stays usable. Screens behind it show the short `agreements_required` message. Raised in the PR for the reviewer.
- **Checkboxes, one per pending agreement.** Same markup and messages as sign-up, so the 422 errors land on the same fields.
- **No version numbers shown.** The notice names the changed documents; the pages carry their version and effective date.
- **The 422 shape.** The backend answers a refused accept with the ninja shape `{code, message, errors: [{field, code, message}]}`, with `field` as `body.accepted_terms` or `body.accepted_privacy` and code `required`. `AppError.fields` drops the `body.` prefix, so the store maps `accepted_terms` and `accepted_privacy` onto the boxes. The mock answers the same way.
- **`retry()` for a failed read.** When the read of the pending list fails, the notice shows the error with Try again, which calls `agreements.retry()`. It reads again only in the `error` state and for the same account, and nothing reruns on its own.
- **When the notice takes focus.** A hold found while the app opens leaves focus alone. One that starts after the player moved to another page, or pressed a key or the pointer, moves focus to the notice heading once, so it is not missed. Never while a dialog is open: the dialog keeps focus.
- **A wider sweep than the plan listed.** Besides the code gate and the offline queue, the screens that explain a 403 also show the hold's message: match actions, settle, organizer reports, the record form, the verification form, and the Event and create organizer errors.
- **The mock drops an older snapshot.** A mock state saved in the tab before the two new held accounts existed would hide them, so `restore()` drops a snapshot with fewer accounts than the seed and starts from the seed.
- **Review round 1 fixes.**
  - No request loop: a list with nothing to accept reruns the blocked loads at most once per hold, and an unknown pending agreement, or a second empty list, ends in the `error` state with Try again.
  - The ticked boxes live in the store. They clear when a hold starts, when the list changes and on reset, and stay only through a failed accept of the same list, so a box is never ticked for the player.
  - An accept refused on an agreement field that is not on screen (another agreement became pending) reads the list again in place and says the list changed, with every box unticked.
  - A held organizer keeps the memberships the app had. An Event refused by the hold does not read them again, and the accept reads them. A members-only page whose memberships the hold kept from being read answers a 403 whose message points to the notice, not a not found page, and loads after the accept.
  - The API client tells the hold listener the refused method. When the hold refused a read, the accept bumps `agreements.revision` and the layout mounts the page again under `{#key}`, so screens that load their own data (a player profile, the results file poller) load again. When only changes were refused, nothing remounts and typed data stays.
  - Screens that failed during the hold point to the notice through `failedOnHold(kind)` (auth) or `isAgreementsRequired(error)` (api), instead of blaming the server or the connection. The mock player search is held too, as the backend holds it.
  - After an accept, focus moves to the page's `h1` (or `#main`) unless the player moved it, and a toast says "Thanks. You can keep using OPEN."
  - Found in the live drive: a hold that starts while a navigation is still running lost focus, because the router blurs the heading and resets focus to the page body. If focus lands on the body within 2 seconds of the notice taking it, the notice takes it back. SvelteKit's `afterNavigate` was not used, because the frozen notice and layout tests mock `$app/navigation` without it.
  - e2e for a failed accept: the mock service worker answers before Playwright's `page.route` could, so `window.__openMock.failNext(method, path, status)` fails one call (in memory only) for the server error, and `context.setOffline(true)` gives the lost connection.
- **Review round 2 fixes.**
  - The remount is kept, narrowed, so the frozen remount tests still hold. The hold listener gets the refused path. The layout names its background reads (notifications, Needs you's two lists, the organizer list), which it runs again itself after the accept. Only a refused read on another path, the page's own, moves `agreements.revision`. The layout mounts the page again under its own `pageKey`, and skips that once the player typed into the page outside the notice (an `input` or `change` event in `#main`), until the page changes. A page that failed on the hold and also holds typed data is not mounted again. Its failed screen keeps its Try again button.
  - An accept refused because another tab accepted first (a 422, then a read with nothing pending) ends as an accept: the thanks, the focus move and the reloads.
  - A 422 on an agreement field the app does not know, with the same list on the read that follows, says "We couldn't accept the update. Wait a moment, then try again.", keeps the boxes, and reads once per try. "The list changed" shows only when the list changed.
  - `failedOnHold(kind, code)` decides from the screen's own error: the code where the screen keeps it (the profile, settings, Event and verification screens now keep it), otherwise the kind (`forbidden`), and only while the notice is `held`. The screens that keep only a kind pass it. While held, a 403 on a non-exempt operation is the hold, unless it is `mfa_required`, which the backend checks first.
  - The notice takes focus back after a navigation only if no pointer or key was used since it took focus, and without scrolling, so a tap on plain text (focus on the body in WebKit) does not pull the page back.
  - The members-only error page titles a held 403 "Accept the updated terms", not "Something went wrong".
- **Rebased onto Rankings (PR #458).** The mock store keeps both sides: the ranking accounts are seeded with the held accounts, and a saved mock state is dropped when it has fewer players or fewer accounts than the seed. The schema snapshot and generated types were pulled again and equal the backend's `origin/main` document. Rankings shows `AGREEMENTS_REQUIRED_MESSAGE` through `failedOnHold(kind)` when the hold refuses the ranking, the player's place or Show more. Rankings adds no background read to the layout, so `BACKGROUND_READS` is unchanged, and an accept mounts the Rankings page again because its own read was refused.
- **A hold that starts during a dialog (review round 3, E3).** The notice never takes focus from an open dialog, so the reauthentication prompt keeps it. If the hold started while a dialog was open, the notice waits until no dialog is open. Then, within 2 seconds and only if focus is on the page body (or nowhere), it moves focus to its heading once, with `preventScroll`, and keeps it through the navigation that follows. Focus the dialog gave back to its opener stays there. A pointer or a key outside the dialog since the hold means the player moved on, so focus stays put. Keys inside the closing dialog, such as Enter on a Menu link, do not count. The e2e test starts the hold with the Menu sheet open by sending a match recorded offline, because nothing else reads in the background while the sheet is open.
- **Type-only fixture fix to two frozen tests, approved by the coordinator.** The `MEMBERSHIP` fixture in `account-state-agreements-held.test.ts` and `refresh-agreements-held.test.ts` lacked `in_trial` and `trial`, so `pnpm check` failed. Only `in_trial: false` and `trial: null` were added. No assertion changed, and the tests still fail on the red commit (see Proof).
