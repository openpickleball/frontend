# Data export in the app (issue #109)

**Status:** done

Risk tier: High. It runs a call through the reauthentication prompt (`withReauth`) and changes which pages the sign-in guard covers and where sign-in may send a player back to (`safeNext`). It adds a stateful flow (request, confirm, email, single-use download) across two pages that a unit test alone can't fully exercise. No auth, two-factor or session check is weakened: the backend still decides, and the frontend only asks.

Domain skills: superpowers:test-driven-development: invoke. context7: invoke only if openapi-fetch's `parseAs` or SvelteKit routing behavior needs checking. frontend-design and impeccable: not applicable because the pages reuse the existing settings page, `Button`, `Alert` and account column, with no new visual design. chrome-devtools-mcp / claude-in-chrome: not applicable because Playwright e2e drives the real build at phone width. django, django-allauth, django-ninja: not applicable because this run is frontend only and the backend endpoints already exist (backend#39, ADR 0051). Expo, React, payments, email: not applicable, no such code (the backend sends the email).

## Goal

The charter says players can always export their data. The backend now has it: `POST /api/v1/me/export` (`request_data_export`) and `POST /api/v1/me/export/download` (`download_data_export`). Profile > Copy of your data still says "A download in the app is not ready yet" and tells players to email us. This wires the page to the backend and adds the download page the email links to.

How the backend works (from `open.d.ts` and backend `apps/exports/api.py`):

- `POST /me/export` needs a recent reauthentication (403 `reauthentication_required` otherwise). It answers 202 with `{requested_at}`. A new request replaces any earlier export. A few requests a day per account, then 429 with `Retry-After`. 404 when the account was deleted meanwhile.
- Once built, the backend emails the login address a single-use link to `{FRONTEND_URL}/account/export/{key}` that lasts 24 hours.
- That page calls `POST /me/export/download` with `{key}`. It needs a signed-in session (no reauthentication) and returns the JSON as a file (`open-data-export.json`), then deletes it. Any bad, used, expired, unbuilt or other account's key gets the same 404.

## Acceptance criteria

1. Profile > Copy of your data (`/profile/data`) no longer says the download is not ready or asks the player to email info@openpb.org.
2. It explains that OPEN emails a download link to the player's login address, that the link works once and lasts 24 hours, and offers one button to ask for it.
3. Pressing the button sends `POST /api/v1/me/export` through `withReauth`. When the backend asks for a reauthentication, the existing "Confirm it's you" prompt opens; after the player confirms, the request is sent again. Cancel returns the page to its starting state with no error.
4. While the request is in flight the button shows a spinner, is `aria-busy`, and a second press sends nothing.
5. On 202 the page says the request was sent and to check the email at the signed-in address, and that a new request replaces the earlier one. The button stays available to ask again.
6. On an error (network, 429, 5xx, 404) the page shows the `AppError` message in an alert, and the button can be pressed again. A 429 shows the app's existing throttled message.
7. A new page at `/account/export/[key]` is for signed-in players only. Signed out, the guard sends the player to sign in and, after sign-in, back to the same `/account/export/<key>` URL.
8. The download page does not call the backend on load. It shows a "Download your data" button. Pressing it sends `POST /api/v1/me/export/download` with the key from the URL, and saves the response body as `open-data-export.json` (type `application/json`) through a temporary object URL that is revoked afterwards.
9. After a download the page says it is saved, that the link no longer works, and links to Copy of your data to ask for a new one. The button is gone.
10. On 404 the page says the link has expired or was already used and links to Copy of your data. On any other error it shows the message and lets the player try again.
11. The download page sets `<meta name="referrer" content="no-referrer">`, as the other key pages do.
12. The MSW mock answers both endpoints like the backend: the request needs a recent reauthentication, a fixed mock key downloads once for the account that asked, every other key is 404. Mock export data is made up.
13. Both pages work at phone width (Pixel 7) and with a keyboard only. Component tests cover criteria 2 to 6 and 8 to 10, guard tests cover 7, mock tests cover 12, and an e2e test drives request, reauth, download and the used-link answer at phone width.

## Decisions

- A button on the download page, not a download on load. The key works once, so a reload, a prefetch or a link preview opening the page must not spend it.
- The download page lives under `/account/` because that is the path the backend emails. It is the first `/account/` page that needs a signed-in player, so the guard gets one more guarded base (`ROUTES.dataExport`, `/account/export`), and `safeNext` allows paths under it, so sign-in can send the player back. Every other `/account/` page is still refused as `next`. The page keeps the account layout's bare shell (no nav), like the verify and reset pages.
- The response body is saved as the backend sent it (`parseAs: 'text'`), not parsed and re-serialized, so the file is the backend's file.
- The services live in `features/players` next to `your-data.svelte` and reuse `withReauth` and `session` from `features/auth`, which the boundaries rules already allow (`own-code-gate.svelte` does the same).
- No polling or status read: the backend has no endpoint for export status, and the email is the signal.
- `profile/+page.svelte` is not changed: its row text ("How to get a copy of what OPEN holds") stays true. So #129 (Card, Item, Table) is not in scope for any file this change touches.
- The download page's title follows its heading ("Download your data", "Your data is saved", "This link doesn't work anymore"), set by `DataExportDownload` as `VerifyEmail` does, not fixed in the route. The route only sets the no-referrer meta. Like the verify and reset pages, the page body is a `Card`.
- `saveDataExport` revokes the object URL `REVOKE_AFTER_MS` (1 second) after the click, not at once, because some browsers read the URL only after the click returns.
- The mock throttles at 3 reauthenticated requests per account (`DATA_EXPORT_REQUESTS`), with `Retry-After: 86400`. Requests refused for want of a reauthentication don't count, as in the backend. Each request puts a `data_export` mail with the mock key in the outbox.
- `ROUTES.dataExport` has no page of its own (the link always has a key), so `routes.test.ts` skips it in the "a page for every path in ROUTES" check, as it skips `ROUTES.account`.

## Files that change

- `app/src/lib/domain/routes.ts`: add `dataExport: '/account/export'`.
- `app/src/lib/features/auth/guard.ts`: add `ROUTES.dataExport` to `GUARDED_BASES`; let `safeNext` accept paths under `ROUTES.dataExport`; update the comments.
- `app/src/lib/features/auth/guard.test.ts`: cases for the new guarded path, `next` for it, and that other `/account/` paths are still refused.
- `app/src/lib/features/players/data-export.ts` (new): `requestDataExport({ api })` returning the `requested_at` string, and `downloadDataExport(key, { api })` returning the file text, both throwing `AppError` through the existing `unwrap`/`toAppError` path. `saveDataExport(text)` makes the blob, clicks a temporary `<a download="open-data-export.json">`, and revokes the URL.
- `app/src/lib/features/players/data-export.test.ts` (new): node tests for both calls against a fake fetch: body, path, 202/200 handling, 403 `reauthentication_required` surfaces as the reauth error `withReauth` reads, 404, 429.
- `app/src/lib/features/players/your-data.svelte`: the new copy, button, states. Takes an optional `deps` prop for tests, as `visibility-settings.svelte` does.
- `app/src/lib/features/players/data-export-download.svelte` (new): the download page body, with `key` and optional `deps` props.
- `app/src/lib/features/players/index.ts`: export the new component (and document both in the feature's header comment if it has one).
- `app/src/lib/features/players/data-export.svelte.test.ts` (new): component tests for `YourData` and `DataExportDownload`. Remove the old "always says how to get a copy" test from `settings-pages.svelte.test.ts`, replaced here.
- `app/src/routes/account/export/[key]/+page.svelte` (new): title "Download your data · OPEN Pickleball", no-referrer meta, renders `DataExportDownload`.
- `app/src/routes/routes.test.ts`: add the new page's title, as the test requires for every page.
- `app/src/lib/mocks/fixtures.ts`: `MOCK_KEYS.dataExport`.
- `app/src/lib/mocks/store.ts` and `app/src/lib/mocks/handlers/open.ts`: the two handlers, after `guard`, with the reauth check, a once-only key per account, and a made-up `DataExportOut` built from the mock account and player.
- `app/src/lib/mocks/data-export.test.ts` (new): the mock's answers.
- `app/e2e/data-export.spec.ts` (new): Pixel 7, keyboard-reachable button, request with password reauth, sent message, download event with filename `open-data-export.json` and JSON body with `format_version: "1"`, second press of the same link shows the used-link answer, and signed-out visit returns to the link after sign-in. Also axe on both pages in both themes.
- `app/src/routes/profile/profile-page.test.ts` and `app/e2e/profile.spec.ts`: their "email info@openpb.org" checks for Copy of your data now check the button and that the email-us text is gone (criterion 1).
- `plans/data-export/plan.md`: this plan. `plans/frontend-v1-2/plan.md`: tick the export row if it tracks status.

## Order of work

1. Red: guard tests. Green: `routes.ts`, `guard.ts`.
2. Red: `data-export.test.ts`. Green: `data-export.ts`.
3. Red: mock tests. Green: fixtures, store, handlers.
4. Red: component tests. Green: `your-data.svelte`, `data-export-download.svelte`, index, route, routes test.
5. Red: e2e spec against the mock build. Green: whatever it shows is missing.
6. Gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, then `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, then `pnpm e2e`.

## Risks

- `safeNext` is a security check against open redirects. The change only widens it to same-site paths under `/account/export/`, which are guarded pages, and keeps every existing refusal (other sites, `//host`, backslashes, control characters, dot segments). Tests pin both.
- The key ends up in the sign-in page's `next` query when a signed-out player opens the link. It stays on our origin, the sign-in page is same-origin, and the key needs the same account's session to work. The download page sets no-referrer.
- CSP: saving through an object URL and `<a download>` is not a fetch or a script, and e2e fails on any policy violation, so the e2e test catches it.
- 403 `mfa_required` on either call: `watchMfaRequired` already shows its toast app-wide; the page shows the message too.
- Not done: no change to the backend, the email, the privacy policy on openpb.org (its "Getting a copy of your data" text stays true), or `profile/+page.svelte`.

## Proof

Criteria to tests:

| Criterion | Covered by |
| --- | --- |
| 1 | `data-export.svelte.test.ts` "explains the emailed link and offers one button, with no email-us text"; `profile-page.test.ts` "Copy of your data offers the emailed download link, not an email to us"; `e2e/profile.spec.ts` "says how to get a copy of your data" |
| 2 | `data-export.svelte.test.ts` "explains the emailed link and offers one button" |
| 3 | `data-export.svelte.test.ts` "opens the confirm prompt on reauthentication_required, then sends again", "goes back to the start with no error when the prompt is cancelled"; `data-export.test.ts` "turns a 403 reauthentication_required into the error withReauth reads"; e2e "asks for a copy with the password..." |
| 4 | `data-export.svelte.test.ts` "shows a spinner and aria-busy while in flight, and a second press sends nothing" (both components) |
| 5 | `data-export.svelte.test.ts` "sends the request and says to check the signed-in address" (and presses again) |
| 6 | `data-export.svelte.test.ts` "shows the message for a 429 / an unexpected failure / a 500 / a 404, and the button works again", "shows the network message for no answer"; `data-export.test.ts` 429, 404, network cases |
| 7 | `guard.test.ts` "sends a signed-out player from a data export link to sign in, then back to it", "keeps a data export download link", "refuses account pages" (verify, reset, `/account`, `/account/exports/...`), "refuses a path that only leaves the export page through dot segments"; e2e "a signed-out visit to the link signs in, then comes back to the same link" |
| 8 | `data-export.svelte.test.ts` "calls nothing on load", "downloads with the key, saves the file...", `saveDataExport` "clicks a temporary download link to a JSON blob, then revokes the URL"; `data-export.test.ts` "posts the key ... returns the body as the backend sent it"; e2e download event |
| 9 | `data-export.svelte.test.ts` "downloads with the key, saves the file, and says the link no longer works" (button gone, link to `/profile/data`, focus on the heading) |
| 10 | `data-export.svelte.test.ts` "says the link expired or was used on a 404", "shows the message on another error and lets the player try again", "shows the throttled message on a 429" |
| 11 | e2e checks `meta[name="referrer"]` is `no-referrer` on the download page |
| 12 | `mocks/data-export.test.ts` (11 tests: 401, 403 `reauthentication_required`, 403 `mfa_required`, 202 with mail, 429 after 3, download 401, 404 before a request, once only with no reauthentication, unknown key, another account's key, 422 without a key) |
| 13 | e2e on Pixel 7 (keyboard Tab and Enter to the button, axe on both pages in both themes); the component tests above |

Red runs, before the code:

- Step 1: `guard.test.ts` 3 failed (safeNext returned null for `/account/export/abc123`; redirectFor returned null for it signed out).
- Step 2: `data-export.test.ts` failed to import `./data-export.js` (no module).
- Step 3: `mocks/data-export.test.ts` 10 of 10 failed: no handler, so the request fell through to a refused connection.
- Step 4: `data-export.svelte.test.ts` failed to import the components (no files).
- Step 5: the e2e spec was written after the components, so it passed on its first run. To show it can fail, `safeNext`'s export allowance was removed by hand and the signed-out test failed (`Received string: "http://localhost:4185/account/login"`), then the change was restored.

Gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check` (0 errors, 0 warnings), `pnpm test:coverage` (200 files, 2442 tests passed), `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build` (no mock code, one CSP), `E2E_PORT=4185 pnpm e2e` (224 passed on Pixel 7).

Live drive (`PUBLIC_API_MOCK=all pnpm dev --port 5181`, Playwright at 412px):

- Signed out, `/account/export/mock-export-key` went to `/account/login?next=%2Faccount%2Fexport%2Fmock-export-key`, and sign-in came back to the link. The page has the no-referrer meta.
- Download before any request, and with an unknown key: "This link doesn't work anymore".
- Copy of your data: 5 Tab presses reach the button, Enter opens "Confirm it's you" with the button `aria-busy="true"`. Cancel left no alert and `aria-busy="false"`.
- With the password: "Request sent. Check your email at player@example.com for the download link. A new request replaces the earlier one."
- Download: `open-data-export.json`, `format_version` "1", 21 top-level keys. The page said "Your data is saved" with focus on the heading. Reload and press again: "This link doesn't work anymore".
- Requests 2 and 3 went without a prompt (the reauthentication is still recent). Request 4: "Too many attempts. Wait a moment and try again."
- The only console errors were the expected 401, 403, 404 and 429 answers.
