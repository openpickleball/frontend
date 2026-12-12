# Plan: Let organizers upload a CSV results file and read its report (issue #218)

**Status:** done

Risk tier: High. The pages are gated on organizer membership and two-factor (permissions are a forced High), the upload needs a recent two-factor step (`reauthentication_required`), and the report page polls in the background, which must stop when the account changes. About 20 files.

Domain skills: superpowers:test-driven-development, invoke. django, django-allauth, django-ninja-api and django-celery are not applicable, because the backend does not change (frontend only run). frontend-design and impeccable are not applicable, because the pages reuse the design system and the one section pattern in `app/AGENTS.md`, with no new visual direction. vercel-react-* are not applicable (Svelte).

This is step S7 of `plans/frontend-v1-2/plan.md`. It follows `plans/organizer-events/` (S6) and the account guard from `plans/organizer-disputes/` (S8, review delta round 4).

## API facts (backend `origin/main` 2931baf; the snapshot in `app/src/lib/api/schema/open.json` matches it for these operations, so no `api:pull`)

- `POST /api/v1/organizer/events/{code}/results-files` (`create_results_file`), `multipart/form-data`: `file` (binary), `game_target` (11, 15 or 21, default 11), `location` (optional, the match location maximum). 202 `ResultsFileOut` with `status: 'pending'`. 403 `reauthentication_required` when the latest two-factor step is older than a few minutes (checked before the Event lookup). 403 `mfa_required` without two-factor. 404 for anyone who may not manage the Event's matches, same as an unknown Event. 413 above 1 MiB (1,048,576 bytes). 422 field errors.
- `GET /api/v1/organizer/results-files/{code}` (`get_results_file`): 200 `ResultsFileOut`. 404 for anyone but the uploader.
- `ResultsFileOut`: `code`, `event` (Event code), `status` (`pending`, `done`, `failed`), `error` (whole-file code: `not_utf8`, `malformed`, `bad_header`, `no_rows`, `too_many_rows`, `expired`, `voided`, else null), `recorded`, `duplicates`, `failed`, `game_target`, `location`, `created_at`, `processed_at`, `rows` (processed so far; a file that failed partway keeps them).
- `ResultsRowOut`: `row` (CSV record number), `sequence`, `result` (`recorded`, `duplicate`, `failed`), `match` (OPEN code or null), `issues` and `warnings` (`ResultsIssueOut`: `columns` canonical names such as `playerB1Id`, empty for the whole row; `code`; fixed `message`). Never a cell value.
- There is no single-Event read and no list of an Event's results files. So the Event page finds its Event by paging the list (as `findOrganizerDispute` does), and a report is reached by its address.

## Acceptance criteria

1. **Routes, members only.** `/organizer/events/[code]` (the Event page, with the upload form) and `/organizer/results-files/[code]` (the report) are under the `/organizer` guard base: signed out, they redirect to sign-in with `next`. Their `load` waits for the memberships (`organizerMemberships(url)`) and answers `error(404)` with no memberships, as `/organizer` does, so a non-member gets the app's not found page, sees no organizer wording, and no request goes to `organizer/events` or `organizer/results-files`. Both pages run the load again once when a memberships read comes back empty, as the `/organizer` page's `reloaded` effect does, with the exceptions for a failed read under Decisions.
2. **Entry point.** Each Event row on `/organizer` gets an "Upload results" link (`aria-label="Upload results for <name>"`) to `/organizer/events/<code>`.
3. **Event page.** It finds the Event with `findOrganizerEvent(code)` (pages of 100 over `GET organizer/events`, at most 10 pages, codes compared loosely: uppercase, hyphens removed). Found: the page title is the Event's name, with its kind and dates below, a "Back to Events" link, and the upload form. Not found (or past the cap): "We couldn't find this Event. It may have been deleted, or you may no longer manage it." and "Back to Events". Loading and a failed read (with Try again) have their own states.
4. **Before the upload.** The form says, before the file field: only rows without problems are recorded; a row that repeats a recorded match, a pending one included, is a duplicate; so a fixed file can be uploaded again and its recorded rows show as duplicates. It links the CSV format (`https://github.com/openpickleball/backend/blob/main/docs/csv-format.md`) and the template (`https://github.com/openpickleball/backend/blob/main/docs/csv-results-template.csv`), as links that open in a new tab with a visually hidden "(opens in a new tab)".
5. **Form fields.** A native file input (`accept=".csv,text/csv"`, required). Game target as a radio group of 11, 15 and 21, default 11, applying to every row. Optional location, applying to every row. The notes say every player needs an OPEN player ID. The submit button reads "Upload results".
6. **Client checks (convenience only, the backend checks again).** No file: "Choose a CSV file." Larger than 1,048,576 bytes: "This file is larger than 1 MiB. Split it into smaller files." More than 1000 match rows, counted by `countMatchRows(text)` (quote-aware CSV records, blank records skipped, minus the header record): "This file has more than 1000 match rows. Split it into smaller files." Nothing is sent while a check fails. The file's contents are read only to count, and never shown or kept in state.
7. **Upload.** `createResultsFile(eventCode, { file, gameTarget, location })` sends the multipart body (openapi-fetch with a `FormData` body serializer) inside `withReauth`, so a 403 `reauthentication_required` asks the member to confirm with their code and sends once more. Cancel keeps the form as it was, with no error. On 202 the app goes to `/organizer/results-files/<code>`.
   - 413: the same copy as the client size check.
   - 422: field errors on their fields (`file`, `game_target`, `location`, with or without the `form` prefix in `loc`), anything else form-level.
   - 404: "You can't upload results for this Event. It may have been deleted, or you may no longer manage it." The memberships are read again first (`loadAccountState`, as `features/organizer/services.ts` `refreshOn` does).
   - 403 `mfa_required`: the app-wide toast stays, plus a form-level message that two-factor sign-in is needed, with the "Set up two-factor" link when `session.mfaEnrolled` is not true.
   - Network: "Check your connection, then try again." The form keeps its values.
   - The button is disabled while sending. A second submit during a send does nothing.
   - When `session.mfaEnrolled === false` is known, the page shows `OrganizerMfaPrompt` and the "Set up two-factor" link in place of the form (display only).
8. **Polling.** The report page reads `getResultsFile(code)` at once, then while the status is `pending` again after 1 s, growing by half each time up to 10 s, and stops after 5 minutes of `pending` with "This file is still being checked. Check again in a minute." and a "Check again" button that starts over. It stops on `done` or `failed`, on leaving the page, and on three network failures in a row (then an error with Try again). One read at a time. While pending, it says "Checking your file…" and how many rows are checked so far when `rows` is not empty.
9. **Account guard (as #219).** Every read and the upload note `session.email` when they send. An answer that lands after another account signed in, or after sign-out, is dropped: no state change, no navigation. `session.onLeaveSignedIn` stops the poller and clears the report. A test signs out (and one signs in as another account) while a poll is pending and asserts no further request and no report.
10. **Report.** A summary with the counts: recorded, duplicates, failed (as `ResultsFileOut` gives them), the game target and location when set, and "Only rows without problems were recorded." Then the rows in file order, in a table built on shadcn-svelte `table` (added with the CLI and restyled to our tokens, issue #129): Row (the `row` number), Result (a badge: "Recorded", "Duplicate", "Failed"), Match (the OPEN code as text, or "None"; not a link, since the uploader may not be able to read it), and Details (each issue, then each warning, as "<columns joined by ', '>: <message>", or "Whole row: <message>" for no columns; issues in the danger color, warnings muted and labeled "Warning"). The table scrolls sideways inside its own container at phone widths, never the page. A "Failed rows only" toggle (shown when `failed > 0`) filters the rows. Buttons: "Upload a fixed file" (to the Event page of `event`) and "Back to Events".
11. **Whole-file failure.** `status: 'failed'` shows a destructive callout with plain copy per `error` code: `not_utf8` ("Save the file as UTF-8 and upload it again."), `malformed` ("The file isn't valid CSV. Check for a quote that is never closed."), `bad_header` ("The header row doesn't match the CSV format."), `no_rows` ("The file has a header but no match rows."), `too_many_rows` ("The file has more than 1000 match rows. No row was recorded. Split it into smaller files."), `expired` ("The file couldn't be checked in time. Upload it again."), `voided` ("An OPEN Moderator voided this upload's matches."), anything else "The file couldn't be checked." The rows processed before it stopped still show.
12. **No names or player IDs.** The report renders only what `ResultsFileOut` gives. The app never reads names or IDs from the file into the page. A component test renders a report next to a made-up CSV and asserts none of its names or IDs appear.
13. **Report 404 and errors.** A 404 reads "We couldn't find this results file. Only the organizer member who uploaded it can see its report." A 403 `mfa_required` shows the two-factor message. Other failures show an error with Try again.
14. **Mocks.** The store keeps results files. `POST` follows the API facts: CSRF and `mfa_required` gates as today; 403 `reauthentication_required` without a two-factor step (login code or code reauthentication) in the last `REAUTHENTICATION_SECONDS`; 404 for anyone who may not manage the Event (same rule as Event update); 413 above 1 MiB; 202 pending. It parses the made-up CSV minimally to build rows: header check (`bad_header`), `no_rows`, `too_many_rows`; per row `invalid_date` (not `YYYY-MM-DD`, on `date`), `unknown_player` (an ID column that is no mock player, on that column), `name_mismatch` warning when a name differs from the mock player's, and `duplicate` when an earlier upload in the store recorded the same teams, date and scores (it gives that match's code). Recorded rows get made-up match codes. `GET` answers 404 to anyone but the uploader, `pending` on the first read after the upload, and `done` (or `failed`) from the next read on. Only made-up data. Bump the mock storage key if the stored shape changes.
15. **Phones and keyboard.** Both pages work at 360 px wide (no page scroll sideways) and with a keyboard only (every control reachable, the checkbox and radio group by keyboard, focus moves to the first error on a failed submit).
16. **Copy rules.** No "user", no competing system names, nothing called an OPEN rating, no em dashes. Copy says "Event", "organizer", "player", "match".

## Files that change

Paths are under `app/src/` unless they say otherwise.

**Domain**

- `lib/domain/models.ts` (or a new `results-file.ts` exported from `lib/domain/index.ts`): `ResultsFile`, `ResultsRow`, `ResultsIssue` types (camelCase), `RESULTS_FILE_MAX_BYTES = 1_048_576`, `RESULTS_FILE_MAX_ROWS = 1000`, `GAME_TARGETS = [11, 15, 21] as const`.
- `lib/domain/mappers.ts`: `toResultsFile(ResultsFileOut)`, throwing `MappingError` on an unknown status or result.
- `lib/domain/csv-rows.ts`: `countMatchRows(text: string): number`, quote-aware, with node tests (blank rows, CRLF, BOM, a quoted multi-line name, a trailing newline, a header only).
- `lib/mocks/schema-drift.test.ts`: pin `ResultsFileStatus`, `ResultRow` and the game targets to `schema/open.json`.

**Feature `lib/features/organizer/`**

- `services.ts`: `findOrganizerEvent(code, options)`, `createResultsFile(event, input, options)` (with `withReauth` from auth, `refreshOn(404)`), `getResultsFile(code, options)`. Both results calls note `session.email` and throw a dedicated `AccountChanged` marker (or return a discriminated result) when the account changed before the answer.
- `results-poller.svelte.ts`: the poller class (criteria 8 and 9): `status`, `file`, `error`, `start()`, `stop()`, `checkAgain()`, using the global timers, which the tests replace with fake ones. It subscribes to `session.onLeaveSignedIn` while running.
- `upload-form.svelte.ts`: the form state (fields, client checks, server field errors, form error, submitting), modeled on `event-form.svelte.ts`.
- `copy.ts`: every string in criteria 2 to 13.
- `components/event-page.svelte`, `components/upload-form.svelte`, `components/results-report.svelte` (summary, failure callout, table, filter), `components/results-file-page.svelte` (poller plus report and states).
- `index.ts`: export `EventPage` and `ResultsFilePage`.
- `components/organizer-events.svelte`: the "Upload results" link per row.
- Tests: `services.test.ts` additions (node, MSW, each status), `upload-form.test.ts`, `results-poller.test.ts` (fake timers: backoff, 5 minute stop, three failures, one read at a time, sign-out and account change stop it), component tests `*.svelte.test.ts` for the Event page (found, not found, loading, error, `mfaEnrolled === false`), the form (client checks, 413, 422 fields, 404, reauth cancel and retry, network), the report (counts, rows, badges, details, filter, whole-file failure codes, no names or IDs) and the report page (pending to done, 404, late answer after sign-out).

**UI**

- `lib/ui/table/`: added with `pnpm dlx shadcn-svelte@latest add table`, restyled to our tokens (no `bg-muted` hover: `bg-muted` is a text color here). Comment on #129 with what this covers.

**Routes**

- `routes/organizer/events/[code]/+page.ts` and `+page.svelte`, `routes/organizer/results-files/[code]/+page.ts` and `+page.svelte`. Titles: the Event's name (fallback "Upload results") and "Results file".
- `routes/routes.test.ts`: the new pages.
- Route tests (node): a non-member gets 404 and no `organizer/events` or `results-files` request; signed out redirects; a member passes.

**Mocks**

- `lib/mocks/store.ts`, `lib/mocks/handlers/open.ts`, `lib/mocks/fixtures.ts` (only if a new made-up player or event is needed), `lib/mocks/results-files.test.ts`.
- `e2e/fixtures/` or inline: made-up CSV content only (names such as "Pat Example", IDs of mock players only).

**e2e**

- `e2e/organizer-results-files.spec.ts`: the manager (TOTP, `MOCK_TOTP_CODE`) opens an Event from `/organizer`, sees the form and the links, uploads a made-up CSV with one good row, one failed row and one warning, is asked to confirm with a code when the step is old (or uploads straight away when fresh), sees "Checking your file…" then the report with the counts and rows, toggles "Failed rows only", uploads the same file again and sees duplicates. The player gets not found at both addresses with no `organizer/events` or `results-files` request. Phone width (Pixel 7 project) and a keyboard-only pass through the form.

**Docs (Phase 8 checks these):** this plan, `plans/frontend-v1-2/plan.md` (tick S7, add a decision line), `app/AGENTS.md` only if a rule changes.

## Order of work

1. Domain: types, mapper, `countMatchRows`, constants, schema drift pins. Red first.
2. Mocks: store, handlers, handler tests.
3. Services: `findOrganizerEvent`, `createResultsFile`, `getResultsFile`, with node tests including the account guard.
4. Poller with fake-timer tests.
5. Form state and copy, with tests.
6. Table from the CLI, restyled.
7. Components with browser tests.
8. Routes and the row link, route tests, `routes.test.ts`.
9. e2e.
10. Gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, then `PUBLIC_API_MOCK=off pnpm build` and `pnpm check:build`, then `pnpm e2e`. Then the live drive.

## Risks

- **Polling that never stops** (leaving the page, sign-out, a long pending). The poller owns one timer and clears it on every stop path. Tested with fake timers.
- **A late answer for another account.** Every answer checks `session.email` against the sender (criterion 9).
- **Multipart through openapi-fetch.** The CSRF middleware must still add its header. The client's JSON default serializer must be replaced for this call only (`bodySerializer`), and `Content-Type` left for the browser to set with the boundary.
- **Reauth loop.** `withReauth` retries once. A cancel leaves the form untouched.
- **Large reports.** 1000 rows render in one table. Keep rows cheap (no per-row components with effects).
- **Leaking file contents.** Nothing from the file text reaches the DOM or state. Tested.
- **CSP.** No new origin: the API is same-origin, and the GitHub links are plain links.
- **Copy rules.** No "user", no competing system names, no "OPEN rating", no em dashes.

What this does not do: a list of an Event's past results files (no endpoint), the unusual-submission flag feed (backend#213), and per-row links to matches.

## Proof

| Criterion      | Proof                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1              | Route tests (404 for a non-member, no request, redirect signed out, member passes). e2e not found for the player with no matching request. |
| 2, 3           | `organizer-events.svelte.test.ts` (link per row), Event page component test, `services.test.ts` (`findOrganizerEvent` paging and cap).     |
| 4, 5, 6, 7     | `upload-form.test.ts`, upload form component test, `services.test.ts` (each status, reauth retry and cancel). e2e upload.                  |
| 8, 9           | `results-poller.test.ts`, report page component test (late answer after sign-out, account change).                                         |
| 10, 11, 12, 13 | Report and report page component tests. e2e report.                                                                                        |
| 14             | `lib/mocks/results-files.test.ts`, `schema-drift.test.ts`.                                                                                 |
| 15             | e2e on Pixel 7 at phone width, keyboard pass, `e2e/a11y.test.ts` if it lists pages.                                                        |
| 16             | Review, and a grep of the new copy for "user", "OPEN rating" and em dashes.                                                                |

**Live drive (High tier).** Mocks (`PUBLIC_API_MOCK=all pnpm dev`): drive the upload and report as the manager; then the failure and edge paths: no checkbox, a file over 1 MiB, more than 1000 rows, a bad header, an unknown player ID, a stale two-factor step (reauth prompt, cancel, then confirm), a re-upload (duplicates), sign out while pending (no further requests in the network log), and the player at both addresses. Then the real backend if it runs (`pnpm dev:stack`, `PUBLIC_API_MOCK=missing`): a seeded admin with TOTP of a verified organizer uploads the backend's own `docs/csv-results-template.csv` with made-up players. If the backend can't run, say so and record the mocks-only evidence.

Measured on `origin/main` (`b66a9bb`), for the "no request" and "no names" tests:

- `grep -rn "results-files" app/src --include='*.ts' --include='*.svelte' | grep -v "generated\|schema"` prints nothing: no app code calls the results file operations today.

## Decisions

- 2026-11-28: the Event page is its own route, `/organizer/events/[code]`, as the issue asks ("On an Event page in the organizer area"). With no single-Event read, it finds the Event by paging the list, like `findOrganizerDispute`.
- 2026-11-28: the report is its own route, `/organizer/results-files/[code]`, so a reload or a shared tab of the same account keeps polling. There is no list of past uploads, so leaving the report means keeping its address to come back.
- 2026-11-28: the report is a visible table on shadcn-svelte `table` (#129), inside its own sideways scroll container, since four columns of row facts read best as a table and #129 makes `table` the pattern for visible tables.
- 2026-11-28: match codes in the report are text, not links: a member who did not play can't read the match.
- 2026-11-28, while implementing: `withReauth` takes an optional `only` list of ways to confirm. The backend's step-up for the upload counts only a two-factor step for an account with two-factor (`require_step_up` in `config/auth.py`), so a password confirmation would be refused again. `createResultsFile` passes `only: ['code']` (or `['password']` when `session.mfaEnrolled === false`), and the prompt offers just that.
- 2026-11-28, while implementing: the mock state gains `resultsFiles`, so the storage key moves to `open-mock-state-v4`, and `e2e/record.spec.ts` reads it there. `window.__openMock.ageSteps()` makes the session's last step too old, so e2e can reach the code prompt.
- 2026-11-28, while implementing: `findOrganizerEvent` and both results calls throw `AccountChanged` (from `features/organizer/services.ts`) when another account signed in, or the account signed out, before the answer or refusal came back. A 404 for an account that is gone does not read the memberships again.
- 2026-11-28, while implementing: the poller takes only an injectable `read`. It uses the global timers and `Date.now`, which Vitest's fake timers replace, so a separate clock option added types and no test needed it.
- 2026-11-28, while implementing: the table's scroll box takes an optional `region` label. With it the box is a named region with `tabindex="0"`, so the keyboard can scroll a report wider than a phone. The report labels it "Rows table".
- 2026-11-28, live drive: mocks only (`PUBLIC_API_MOCK=all pnpm dev --port 5183`, a Playwright script at 360 px, and 1024 px for the side nav's Sign out). Every path above behaved as specified: the player got not found at both addresses with no organizer Event or results file request; the three client checks sent nothing and moved focus to the field; the good file showed "Checking your file…" with "1 row checked so far." then 2 recorded, 0 duplicates, 1 failed, with the date issue and the name warning and no name or ID on the page; the keyboard filter left 1 row; the re-upload gave 2 duplicates naming the earlier match; the bad header showed its callout; the unknown ID failed on `playerB1Id`; an aged step opened the prompt with the code field only, Cancel kept the form and its location, and a code uploaded it; signing out while pending sent no further read. The real backend was not driven: another process already serves port 8000, and the drive needs a seeded verified organizer and an admin with TOTP, so the backend's template upload is left for review.
- 2026-11-28, after review: the Event page and the report page belong to the account signed in. A sign-out or another account clears the Event, its form and the report. Either page reads again only once the account signed in now is a member (`session.isOrganizer`), so a non-member who signs in on this device sends no organizer request and sees only the loading state until the route answers not found. The poller watches for the account leaving until `destroy()`, so a finished report clears too, and Check again shows the checking state at once.
- 2026-11-28, after review: `createApi` also builds `api.upload`, the same middleware with `UPLOAD_TIMEOUT_MS` (120 s), and only `createResultsFile` uses it. The upload reads its answer as text: any 202 the app can't parse or map throws `UploadAccepted`. The form then goes to the report by the answer's code, or says the file was received and shows Back to Events in place of Upload results. A file the browser can no longer read says so on the file field. The form stays busy until the report opens.
- 2026-11-28, after review: `Segmented` takes an `id` and the `aria-invalid` and `aria-describedby` attributes for its radio group, so a game target error is focused and described. The mock's 202 is pending with no rows, and a recorded row locks the Event's name and dates. The report's strings live in `copy.ts`, and the report page has its own two-factor line for a read.
- 2026-11-28, after review, approved by the orchestrator: the frozen test `upload-accepted-body-dropped.test.ts` was rewritten in `a8ccd4c`, assertions unchanged. Its first version answered from an msw/node handler whose body stream errors, but msw/node turns that error into a rejected fetch, so the 202 never reached the app and no production change could pass it. It now answers from a fetch passed through `createApi`, as production passes one, so the real upload client and its middleware see the 202 before the body read fails. The upload POST notes the status in a per-request middleware, and any failure after a 2xx is `UploadAccepted`. (Later replaced: the middleware saw only the first answer, so the status is now noted by a per-call fetch over `api.uploadFetch`. See the line on the CSRF resend below.)
- 2026-11-28, after review: the Event page keeps its Event and form through a failed read of the memberships (empty, and marked to be read again). It tears down only on another account, a sign-out, a new address, or a read that finds no memberships, and a read that finds them again does not repeat the lookup.
- 2026-11-28, after review: every answer of the upload, the CSRF middleware's resend included, goes through one per-call fetch over `api.uploadFetch` (the upload client's timed fetch), so a 2xx is noted however the client got it. The upload and report routes run their load again only on a read that succeeds and finds no memberships, never on a failed one, and `session.organizersFailed` is `$state`.
- 2026-11-28, after review: the upload and report routes remember the member account they were loaded for. A failed memberships read is skipped only while the page holds content for that account: the routes forget it as soon as it leaves, even if it comes back in place. After an in-place switch to another account, a failed read runs the load again, which reads once more and then shows the page or not found.
- 2026-12-11, #572 (backend#565): the age checkbox is gone. The backend no longer takes `players_13_or_older`, and it ignores a stray field, so the form, the mocks and the snapshot drop it. The form's notes say every player needs an OPEN player ID, which only a player 13 or older can have.
