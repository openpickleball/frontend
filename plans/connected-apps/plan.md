# Connected apps (issue #277)

**Status:** done

Risk tier: High. The page shows, and takes away, a platform's access to a player's account.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the page reuses the settings page, Item rows, AlertDialog, Alert and LoadingState). django-allauth and the backend skills (not applicable: no backend change).

## Goal

A player sees which apps they linked to their OPEN account with Log in with OPEN, what each can see, and can remove one at any time.

## What is true today

Read from the backend's `main` (ADR 0117). Both operations are in `v0.1.3` and in the app's committed API schema, so there is no schema sync.

- `GET /api/v1/me/linked-apps` lists them, oldest first: `application` (the `client_id`), `name`, `owner` (an organizer with its OPEN Code and name, or a platform with neither), `scopes` with the backend's descriptions, `linked_at`, and `last_used_at`, which is null when the app never got a token. An empty list is a plain `[]`.
- `DELETE /api/v1/me/linked-apps/{client_id}` answers 204. The app's tokens and codes for the player stop at once, the remembered consent goes, so the app must ask again, and the app's own ID for the player goes. An app that isn't linked is a 404, so a second removal is a 404.
- Neither asks for reauthentication (ADR 0117, decision 14): removing only takes access away. The cookie session needs CSRF, which the API client sends.
- Removing an app doesn't take back what it already read, and any approved partner app can still look up ratings by OPEN Code (the Privacy Policy, "Partner apps"). The copy must not promise more.

## Acceptance criteria

1. Settings > Privacy has a "Connected apps" row ("Apps linked to your OPEN account") after Profile visibility. It opens `/profile/connected-apps`: tab title "Connected apps · OPEN Pickleball", trail Settings › Connected apps, that `h1`, and the nav marks Settings. Signed out, it goes to sign in and back.
2. Each app shows, in the backend's order: its name, who runs it in the same words as the consent page, each scope's description exactly as the backend sends it under "It can:", "Linked {date}", and "Last used {date}" or "Not used yet".
3. With no app, the page says "No apps are linked to your OPEN account." and what would show there. No list and no button.
4. Each app has a "Remove access" button, whose accessible name includes the app's name. It opens a confirm that names the app and says what removal does and doesn't do. Cancel and Escape change nothing and focus returns to the button.
5. Confirming sends one DELETE for that app's `application`, with a busy state, and the dialog can't close or send again while it is out. After a 204 or a 404 the dialog closes, the app leaves the list, a message says "{name} is no longer linked to your OPEN account.", and focus is on the message.
6. Any other failure (lost connection, 429, server error) keeps the dialog open with a message, keeps the app in the list, and can be tried again. A 429 says when, as the consent page does.
7. While the list loads, the page loading state shows. When it fails, a message and "Try again" show, and after "Try again" keyboard focus stays in the page's content.
8. A late answer does nothing for another account, or after the page is gone. Tabs share one cookie, so a confirmed removal first asks who is signed in. When another tab signed in as someone else, nothing is removed, nothing says so, and the page shows that account's apps. When another tab signed out, nothing is removed and the player goes to sign in and back. When the question itself fails, the dialog stays open with the reason and can be tried again.
9. Nothing asks for a password or code, and the page stores nothing on the device.
10. Works at 320px with long unbroken names, by keyboard alone, in both themes, with no WCAG 2.1 AA violation.
11. In the mock, allowing a link request adds that app to the account's list, removing it takes it away, and the data export lists the same apps. Made-up names only.

## Files that change

In `app/`:

- `src/lib/domain/routes.ts`: `connectedApps: '/profile/connected-apps'`. The guard already covers `/profile`.
- `src/lib/ui/app-shell/nav.ts`: the path in `SETTINGS_PAGES`.
- `src/routes/settings/+page.svelte`: the row.
- `src/routes/profile/connected-apps/+page.svelte`: `SettingsPage` around `ConnectedApps`, shown while signed in and keyed on the session's email, like the other settings pages with per-account content.
- `src/lib/features/linking/services.ts`: `listLinkedApps` and `removeLinkedApp`, in the style of the link request functions.
- `src/lib/features/linking/components/connected-apps.svelte`: the list, its states and the confirm. `components/link-owner.svelte`: the "It is run by ..." line, moved out of `consent-request.svelte` so both pages share it. The consent page's text must not change. `consent-request.svelte`'s `problemText` (a 429's wait) moves to a shared module in the feature too, so there is one copy.
- `src/lib/features/linking/index.ts`: export `ConnectedApps`.
- `src/lib/features/auth/index.ts`: export `refreshSession`, for the check before a removal.
- `src/lib/features/auth/session.svelte.ts`: a pending verification with no typed address forgets the address of the account that was signed in here, so Sign in doesn't name the wrong one. `session-pending-address.test.ts` beside it tests it.
- `src/lib/mocks/fixtures.ts`, `store.ts`, `handlers/open.ts`: the two operations, below.
- `src/lib/features/linking/components/connected-apps-on-hold.svelte.test.ts`: the text of a load refused for the agreements.
- `src/routes/profile/connected-apps-page.svelte.test.ts`: another account gets its own list, and a signed-out player gets none.
- `src/routes/profile/connected-apps-two-tabs.svelte.test.ts`: the two-tab cases of criterion 8.
- `src/routes/profile/connected-apps-sign-up-elsewhere.svelte.test.ts`: what Sign in says when the other tab signed up as someone else.
- Tests and docs: below.

## Copy

- Intro: "These apps are linked to your OPEN account. You can remove an app's access at any time." Only when there is an app.
- Empty: "No apps are linked to your OPEN account." then "If you link your account to an app with Log in with OPEN, you can see it and remove it here."
- Confirm title: "Remove access for {name}?" Text: "It can't use its link to your OPEN account any more, and has to ask you before it can link again. It keeps what it has already seen. Like any partner app, it can still look up your ratings with your OPEN Code." Buttons: Cancel, Remove access.
- Load failure: "We can't load your connected apps right now. Check your connection and try again." While the account must accept new agreements, it says "Accept the updated terms at the top of the page, then try again.", as the other pages do.

## The mock

- `FixtureLinkRequest` gets `clientId`, a made-up 40-character value. The same application has the same one.
- The store keeps linked apps per account. An older snapshot has none, so the field is optional, as `otherSessions` is. `approveLink` adds one with `last_used_at` null, unless the account has it.
- `organizer@example.com` starts with two, so the list can be seen without a link request: one run by a platform that was used, one run by an organizer that was not. `player@example.com` starts with none, which shows the empty state, and an existing export test fixes that.
- GET and DELETE use the handlers' `guard` (401, then CSRF). Another account's or an unknown id is the plain 404.
- `deleteAccount` drops the account's. The export's `linked_apps` has the same apps in the shape of `ExportLinkedAppOut`, with the scopes sorted and space separated, and `link_consents` has what the player allowed each of them (`granted_at` stays at the link's date, as the mock doesn't move it). Fix the export comment that says an allowed link leaves nothing behind.

## Order of work

Each step: failing tests first, then the code, and its own commit.

1. [x] Mock, with tests in `src/lib/mocks/linked-apps.test.ts`.
2. [x] Service functions, with tests in `features/linking/`.
3. [x] The component, with `connected-apps.svelte.test.ts`, and the shared owner line.
4. [x] Route, nav entry and Settings row, with the existing lists extended: `routes.test.ts`, `settings-page.test.ts`, `app-shell.test.ts`, `e2e/a11y.test.ts`, `e2e/profile.spec.ts`, `e2e/breadcrumbs.spec.ts`, `e2e/account-menu.spec.ts`.
5. [x] `e2e/connected-apps.spec.ts`: allow a request on the consent page, see the app, remove it by keyboard, reload and see it gone; the empty state; a failed removal then a retry; a failed load then Try again; 320px with the long names.
6. [x] Docs: `app/AGENTS.md` (the Settings pages list, and Log in with OPEN) and the mock accounts in `app/README.md`.

## Risks

- **Promising too much.** A player could think removal hides their ratings from the app. The confirm says it doesn't.
- **Removing the wrong app.** The dialog holds the app it was opened for, and the request uses that app's `client_id`, encoded in the path.
- **Another tab.** A removal sent after another tab changed the account would be that account's. The page asks who is signed in right before it. A change in the moment between the answer and the removal is still possible, and only the backend could rule it out.
- **An answer lost on the way.** The app may be gone although the call failed. A retry then gets 404, which counts as removed.
- **The consent page.** Moving its owner line must leave its tests passing unchanged.

## Proof

- Criteria 1, 10: route, nav and Settings tests, `e2e/a11y.test.ts`, `e2e/breadcrumbs.spec.ts`, and the live drive. Criteria 2 to 7 and 9: `connected-apps.svelte.test.ts`, `connected-apps-on-hold.svelte.test.ts`, `e2e/connected-apps.spec.ts` and `e2e/connected-apps-message.spec.ts`. Criterion 8: `connected-apps.svelte.test.ts`, and `connected-apps-page`, `connected-apps-two-tabs` and `connected-apps-sign-up-elsewhere` in `src/routes/profile/`, with `session-pending-address.test.ts` for the session store. Criterion 11: `linked-apps.test.ts` and `data-export.test.ts`, unchanged.
- The live drive shows the page at 320px and at 1280px, in both themes, by keyboard: loading, empty, the list, the confirm, a removal, a lost connection, a 429, a 404, and a failed load.
- Baseline on `cc555eb2`: `pnpm test` has 6033 passed and none failed.
- Gate on `33550b6e`, 2026-12-13: format, lint, check, `pnpm test:coverage` (6103 passed), both builds, the check for mocks and `e2e:pwa` (6 passed) are green. `e2e` has 568 passed and 1 failed, twice: the breadcrumbs test of issue 638, which waits for the trail but not for the player's name. Run alone 40 times, it failed 3 times on `cc555eb2` and 4 times on this branch. An earlier run, on `1213c325`, had all 569 passed.
- The live drive and a second, independent one found no defect left, and axe found no WCAG 2.1 AA violation. The two-tab cases ran against one shared mock backend, because each mock tab keeps its own session.

## Not in this change

- The Privacy Policy, which doesn't yet say that OPEN remembers which app a player allowed, or where to remove one. A merge under `site/` goes live at once, so it has its own issue, #643. `plans/link-consent/plan.md` records that no app may link players before that text is published. `plans/privacy-policy-v21/plan.md` adds it, in Version 21.
- A line on the consent page that says where to remove an app.

## Decisions

- 2026-12-13: the page is at `/profile/connected-apps`, beside the other settings pages. A removal has no reauthentication step, because the backend asks for none.
- 2026-12-13: a 404 on removal counts as removed, because the player gets what they asked for.
- 2026-12-13: the page says "linked", the consent page's word. "Connected apps" is the issue's name for the page.
- 2026-12-13: an intended behavior change in a committed test. `settings-page.test.ts` said that Settings shows no "connected apps" row, a guard from 2026-12-01 against rows for settings that don't exist yet. This setting now exists, so that one term left the pattern, and the rest of the test stays. New tests in the same file check that the row is there with its link, and that a signed-out visitor doesn't get it. The pull request says so too.
- 2026-12-13: the live drive showed the sticky top bar over the first line of the removal message on a phone, where the app's name is. The message leaves room for the bar now, and `e2e/connected-apps-message.spec.ts` checks it.
- 2026-12-13: a removal asks the backend who is signed in first (`refreshSession`), found in review. Tabs share one cookie, so a removal could reach another account, or a 404 for that account could say that this one's app was gone. A 404 to that question never counts as removed.
- 2026-12-13: the session store changes too, found in review. The check before a removal can find a sign-up from another tab that waits for its email link. The store kept the address of the account that was signed in here, so Sign in said that the link went to it. It forgets that address now and Sign in says "your email address". A typed address, and the address of a verification that was already pending, stay as before.
