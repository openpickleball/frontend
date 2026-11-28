# Show and end active sessions (issue #262)

**Status:** active

Risk tier: High. It shows and ends the player's signed-in sessions (auth), changes which pages the sign-in guard covers and where sign-in may send a player back to (`safeNext`), and adds a stateful list with actions that a unit test alone can't fully exercise. No auth, two-factor or session check is weakened: the backend decides which sessions exist and which ids may be ended, and the frontend only asks.

Domain skills: superpowers:test-driven-development: invoke. django-allauth: not applicable because this run is frontend only; allauth's `SessionsView` and OPEN's `apps/accounts/session_views.py` were read directly for the behavior. frontend-design and impeccable: not applicable because the page reuses `SettingsPage`, `Section`, `Item`, `Badge`, `Button` and `Alert`, with no new visual design. context7: invoke only if SvelteKit's `+page@.svelte` layout reset needs checking. chrome-devtools-mcp / claude-in-chrome: not applicable because Playwright e2e drives the real build at phone width. Expo, React, payments, email: not applicable.

## Goal

The backend lists an Account's sessions and lets the player end them (backend#100, ADR 0047), through allauth's `/_allauth/browser/v1/auth/sessions` (GET lists, DELETE `{sessions: [id, ...]}` ends). The new-device sign-in email links to `{FRONTEND_URL}/account/sessions`, which does not exist yet. This adds that page.

How the backend behaves (backend `apps/accounts/session_views.py`, allauth `headless/usersessions/views.py`, `allauth.d.ts`):

- `GET` answers 200 with `data: Session[]`: `id` (an opaque string), `user_agent`, `ip`, `created_at` (seconds), `is_current`, and optional `last_seen_at`. OPEN runs with activity tracking off and does not send `last_seen_at`.
- `DELETE` with `{sessions: [...]}` ends them. Any id that is not one of the Account's live sessions (or an empty list, or a non-string) refuses the whole request with a 400 and the fixed text "Select sessions from your session list.". When the current session is among them the answer is a 401 (signed out); otherwise 200 with the new list.
- Neither needs a reauthentication today, and neither has its own rate limit. A 401 with `reauthenticate` flows, a 403 `reauthentication_required` or a 429 can still come from the shared layers, so the calls go through `withReauth` and show `AppError` messages, as the rest of the app does.
- A session ends 30 days after sign-in or 7 days after it was last seen (`SESSION_MAX_AGE_DAYS`, `SESSION_IDLE_DAYS`). An Account with an Organizer membership or Club Role has shorter ones (ADR 0057). A password change ends the other sessions; a reset ends all of them.

## Acceptance criteria

1. `/account/sessions` is a settings page: the app nav (not the bare account shell), a back link to Profile, and the title "Signed-in devices" (`h1` and `<title>`).
2. Signed out, the guard sends the player from `/account/sessions` to `/account/login?next=%2Faccount%2Fsessions`, and after sign-in back to `/account/sessions`. `safeNext` allows `/account/sessions` (with a query or hash) and still refuses every other account page it refused before.
3. The page lists every session from `GET auth/sessions`. Each row shows the browser and system read from the user agent (for example "Firefox on Windows"; the raw text, or "Unknown browser" when empty, when it can't be read), the IP address, and when it signed in as an approximate time ("Signed in 3 days ago") inside a `<time datetime>` with the full date as its title. When `last_seen_at` is present it shows "Last used ..." too.
4. The current session is listed first and marked "This device", with no sign out button.
5. Each other session has a "Sign out" button, named for that session for screen readers. Pressing it sends `DELETE auth/sessions` with `{sessions: [id]}` (ids are strings, never numbers). On 200 the list shows the answer, a polite status says "Signed out of <browser>.", and focus moves to that status.
6. When there is at least one other session, a "Sign out of all other devices" button sends every other session's id in one `DELETE`. On 200 the status says how many were signed out. With no other session, the page says this is the only device signed in and shows no such button.
7. The page says how long a session lasts: it ends 30 days after sign-in or 7 days after last use, whichever comes first, sooner for an account that helps run an organizer or club, and that changing the password signs out the other devices while a reset signs out all of them.
8. While a sign out runs, the buttons are `aria-disabled` and a second press sends nothing. Both calls go through `withReauth`: the prompt opens when the backend asks, and Cancel leaves the page as it was, with no error. A 400 reloads the list and says "The list changed. Check it and try again.". Any other error (429, network, 5xx) shows the `AppError` message in an alert, and the list stays. A failed load shows a message and a "Try again" button.
9. The MSW mock answers both endpoints like the backend: 401 signed out, the CSRF check on DELETE, a 400 with the fixed text for an empty, non-string or unknown id (nothing ends), a 401 and signed out when the current session is ended, and 200 with the new list otherwise. The seeded other sessions are made up, with documentation-range IP addresses (RFC 5737).
10. The page works at phone width (Pixel 7) and with a keyboard only, and passes the axe check. Tests: the user agent summary (unit), the services (node, against the mock), the guard, the component states, the mock handlers, and an e2e run that signs in through `next`, ends one session and then the rest.

## Files that change

- `app/src/lib/domain/routes.ts`: add `sessions: '/account/sessions'`.
- `app/src/lib/features/auth/guard.ts`: `ROUTES.sessions` is a guarded base; `isAccountPath` leaves it out (it is a settings page with the nav), so `safeNext` allows it and the layout does not render it bare. Tests in `guard.test.ts`.
- `app/src/lib/features/auth/sessions.ts` (new): `listSessions()`, `endSessions(ids)`, `approximateTime()` and the `SignedInSession` type. Test `sessions.test.ts` (node, mock-backed).
- `app/src/lib/features/auth/user-agent.ts` (new): `describeUserAgent(ua)`. Test `user-agent.test.ts`.
- `app/src/lib/ui/app-shell/nav.ts`: Profile is the current nav item on `/account/sessions`. Test in `app-shell.test.ts`.
- `app/src/lib/features/auth/components/signed-in-sessions.svelte` (new) and its `*.svelte.test.ts`.
- `app/src/lib/features/auth/index.ts`: export `SignedInSessions`, and document it.
- `app/src/routes/account/sessions/+page@.svelte` (new): resets to the root layout (no account column), renders `SettingsPage` with `SignedInSessions`.
- `app/src/routes/routes.test.ts`: the page glob includes `+page@.svelte`; the expected title; `ROUTES.sessions` maps to it.
- `app/src/lib/mocks/store.ts`, `fixtures.ts`, `handlers/allauth.ts`: other sessions per account, the current session's id, the two handlers. Tests `src/lib/mocks/sessions.test.ts`.
- `app/e2e/sessions.spec.ts` (new); `app/e2e/a11y.test.ts`: add the page.
- `app/README.md`: the mock's made-up sessions.

## Order of work

1. Guard and routes (tests first).
2. Mock store, fixtures and handlers (tests first).
3. Services and user agent summary (tests first).
4. Component and page (tests first), routes test.
5. e2e and a11y.
6. Gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, `pnpm e2e`.

## Risks

- `safeNext` is an open-redirect check. The change only adds one same-site guarded path; tests keep every existing refusal, and `/account/sessions/../login` must still be refused.
- `+page@.svelte` changes which layouts render; the root layout's guard load must still run (it does: the root layout is kept).
- Ending the current session by mistake would sign the player out. The component never sends the current id; the mock pins the 401 path in case.
- A user agent parser can mislabel. It is display only and falls back to the raw text.

## Proof

| Criterion | Test |
| --- | --- |
| 1 | `routes.test.ts` title; `signed-in-sessions.svelte.test.ts`; e2e checks the nav and back link |
| 2 | `guard.test.ts`; e2e signs in through `next` |
| 3, 4 | `user-agent.test.ts`; component test rows and "This device" |
| 5, 6 | component tests (one, all, none other); `sessions.test.ts` body is string ids; e2e |
| 7 | component test text |
| 8 | component tests: busy, reauth cancel, 400 reload, 429 alert, load error retry |
| 9 | `mocks/sessions.test.ts` |
| 10 | e2e at Pixel 7 with keyboard; `a11y.test.ts` |

Live drive: the mock build at phone width, keyboard only, signs in through the emailed link, ends one session, then the rest.

## Decisions

- The page is at `/account/sessions` because that is the path the email sends, but it is a settings page with the nav, unlike the bare account pages: a signed-in player reviewing sessions should be able to move around the app. The route file is `+page@.svelte` so the account column layout does not apply.
- No Profile row: #275 adds a "Signed-in devices" row to Password and security (`/profile/security`), which Profile links to.
- No confirm dialog for a sign out: it ends a session, not data, and the device can sign in again.
- No other files in #129's scope are touched, so #129 does not apply.
- The mock also ends an account's other sessions on a password reset and on account deletion, as the backend does.
- Fixes after review (each has a test, committed red first):
  - A plain 401 (this session ended, here or from another device) marks this device signed out and re-runs the guard, which sends the player to sign in and back. allauth's answers don't reach `watchSessionExpiry`, which watches the OPEN API only. The re-run is a `deps.invalidateAll` in tests; the red commit mocked `$app/navigation`, which hung in browser mode, so the test injects the spy instead with the same assertions.
  - After a refused sign out (400) reloads the list, focus moves to the message, since the pressed button is gone.
  - A row without a string id, a numeric `created_at`, a string IP or a boolean `is_current` is a server error, so a bad time can't break the page's dates.
  - `approximateTime` words times in English by default, to match the page's own words.
  - Profile is marked as the current nav item on the page, and the e2e checks the back link inside `main`.
  - The mock ends a deleted account's other sessions.
- Second review round: a refusal right after the reauthentication prompt (`REAUTH_FAILED_CODE`, now exported from `reauth.svelte.ts`) is a 401 with no flows, but the session is still live, so the page shows the error and does not sign the player out. Frozen test in `signed-in-sessions.svelte.test.ts`. The date title and the current-first order tests now check real values.
