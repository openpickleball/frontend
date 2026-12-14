# Plan: Give passkeys their own row in Password and security (issue #574)

**Status:** done

Risk tier: High. Auth is a forced High: the page adds, renames and removes a sign-in and two-factor method. The calls, the prompts and the backend do not change.

Domain skills:

- superpowers:test-driven-development: invoke.
- django-allauth, django, django-ninja-api, django-celery: not applicable because the backend is only read.
- frontend-design, impeccable: not applicable because the page reuses `SettingsPage`, `Section`, `Item` and the passkey list as they are.
- chrome-devtools-mcp:a11y-debugging: not applicable because e2e checks axe, focus and keyboard use.

## What the backend does

Read on backend `origin/main` (8e7ed20c): `apps/accounts/mfa_views.py`, `mfa.py`, `mfa_adapter.py`.

- Adding a passkey does not need two-factor on first. It needs a signed-in session and a recent "Confirm it's you" step, by any method for an account with no two-factor, and by a second factor for an account that has it. `withReauth` already handles both.
- The first method of an account, a passkey included, turns two-factor on (`has_mfa` counts a passkey) and makes recovery codes, shown once.
- Removing the last method turns two-factor off, drops the recovery codes and ends the other sessions. The remove dialog already says so.
- An admin of an organizer with no other active admin with two-factor can't remove the last method: 409 `last_mfa_admin`. The list already shows the backend's message and keeps the passkey.

## Acceptance criteria

1. Password and security has a "Passkeys" row in "Two-factor and devices", between Two-factor authentication and Signed-in devices. It opens `/profile/passkeys`.
2. The row says "None" for 0, "1 passkey" for 1 and "N passkeys" for more, from `session.passkeys`. While the number is unknown (`null`) it says nothing.
3. `/profile/passkeys` is a Settings page: title "Passkeys", tab title "Passkeys · OPEN Pickleball", breadcrumb trail Settings › Passkeys, guarded like the rest of `/profile`. `isCurrent` marks Settings on it and no other item, and `accountCurrent` is true.
4. A player can add, rename and remove passkeys there, with the same prompts, messages, announcements and focus as on the two-factor page. The list is `passkey-settings.svelte`, not a copy.
5. Recovery codes made by a first passkey show once on the page. If they could not be read, the page says so and offers "Make new recovery codes". With neither, the page has no Recovery codes section.
6. For an account known to have no two-factor method, in a browser that can add a passkey, the page says that two-factor does not have to be on first, and that the first passkey turns it on and gives recovery codes. It says nothing of this once the account has an app or a passkey.
7. Removing the last passkey keeps the existing warning, and a 409 `last_mfa_admin` keeps its message and the passkey.
8. The page does not call `getTotpSetup`: each such read makes a new setup key in the session, which the page does not show.
9. Loading and error states speak of passkeys. In a browser that can't add a passkey the page still lists, renames and removes them and says it can't add one, also with no passkey left. Focus then goes to the page title.
10. A session that leaves the account clears what the page showed and reads it again for the next one, as on the two-factor page.
11. `/profile/two-factor` is unchanged: its Passkeys section, wording and order stay, and every existing test passes unchanged. Two exceptions. The notice about unread recovery codes now stays after a second add (see Decisions). And when a first passkey made recovery codes but the read gives none, the page says they couldn't be shown, where it said nothing before. The passkey step after sign-in says so too, since both use `addPasskey`.
12. Nothing new is stored in the browser.
13. Fits 320px with no sideways scroll, works by keyboard, and axe finds no WCAG 2.1 AA violation.

## Files that change

Under `app/`:

- `src/lib/domain/routes.ts`: `passkeys: '/profile/passkeys'`.
- `src/lib/ui/app-shell/nav.ts`: the path in `SETTINGS_PAGES`.
- `src/lib/features/auth/passkey-count.ts` (new): `passkeyCount(passkeys: number | null): string | null`, next to `two-factor-status.ts` and exported from `index.ts`.
- `src/lib/features/auth/components/two-factor-settings.svelte`: a prop `only?: 'passkeys'`. It already holds the state a passkey change needs (the newest read, the codes shown once, the account that left), so the page reuses it. With `only`, `load` stops after `listAuthenticators` with a new view state `{ status: 'passkeys'; authenticators }`, the Authenticator app section is not rendered, the Passkeys section always is, the Recovery codes section shows only for codes just made or unread, the words in the loading, error and refresh messages say passkeys, and the fallback focus is the page's `h1` (which `SettingsPage` makes focusable for this).
- `src/lib/features/auth/components/passkey-settings.svelte`: optional `title` (default "Passkeys", and "Your passkeys" on the page, whose `h1` is already "Passkeys") and optional `firstNote`, shown under the intro.
- `src/lib/features/auth/passkeys.ts`: when the first passkey made recovery codes but the read gives none (an empty list or a 404), `addPasskey` says they are unread, so criterion 5's notice shows.
- `src/routes/profile/passkeys/+page.svelte` (new), `src/routes/profile/security/+page.svelte`.
- `AGENTS.md`: the new address in the Settings pages list, and the page in one sentence.

## Order of work

1. [x] Nav and the count helper, with tests (`app-shell.test.ts`, `guard.test.ts`, a unit test for the count).
2. [x] The `only` mode and the list's two props, with component tests.
3. [x] The route, the page and the row, with tests (`routes.test.ts`, `profile-page.test.ts`). The path joins `ROUTES` here and not in step 1, because `routes.test.ts` wants a page for every path in `ROUTES`.
4. [x] e2e: `passkeys.spec.ts` (find the row, add, see the codes and the count, remove, 320px, keyboard, axe), `breadcrumbs.spec.ts`, `a11y.test.ts`, `account-menu.spec.ts`.
5. [x] `app/AGENTS.md`.

## Risks

- `two-factor-settings.svelte` is heavily reviewed. Its checks for `on` or `off` must also cover the new state (the re-read when `session.passkeys` changes elsewhere, the quiet read's failure, clearing codes after the last removal). Each gets a test in the new mode.
- A new setup key made by this page would break a QR code being scanned on another tab. Criterion 8 covers it.

## Proof

- 1, 2: `profile-page.test.ts` and the count's unit test. 3: `routes.test.ts`, `app-shell.test.ts`, `guard.test.ts`, `breadcrumbs.spec.ts`.
- 4 to 10: a new browser test for the `only` mode, and `passkeys.spec.ts`.
- 11: the existing tests, unchanged. 12: the diff has no storage call. 13: `passkeys.spec.ts` and `a11y.test.ts`.
- Live drive with mocks on, at 320px and 1280px, both themes, keyboard: the row with no number, none, one and two; add, rename, remove; cancel; the loading and error states; `last_mfa_admin`; no WebAuthn.

## Decisions

- **A trail, not a back link.** The issue asks for a back link to Settings. Nested pages have used breadcrumb trails since frontend#618.
- **The list stays on the two-factor page too.** A passkey is a two-factor method, so it stays where it is today.
- **#609 is not part of this.** Besides the three places it names, the profile's email change and the API client's one watcher for a 401 (`watchSessionExpiry`) also end the session from an answer. Covering them changes shared session code, so it gets its own pull request.
- **Adding another passkey keeps the notice about unread codes.** That add makes no codes, so it leaves the notice and "Make new recovery codes" in place, on the two-factor page too, because the codes are still unseen there.
- **The `mfa_required` set-up toast still shows on `/profile/passkeys`.** Criterion 3 of `plans/two-factor-page-toast/plan.md` keeps it on every page but the two-factor one.
