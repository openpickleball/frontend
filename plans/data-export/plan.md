# Data export in the app (issue #109)

**Status:** active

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
- `app/e2e/data-export.spec.ts` (new): Pixel 7, keyboard-reachable button, request with password reauth, sent message, download event with filename `open-data-export.json` and JSON body with `format_version: "1"`, second press of the same link shows the used-link answer, and signed-out visit returns to the link after sign-in.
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

Filled in during implementation: which test covers which criterion, the red runs, and the e2e and live drive output.
