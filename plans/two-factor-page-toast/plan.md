# Don't show the two-factor setup toast on the two-factor page (issue #327)

**Status:** done

Risk tier: Medium. It changes which page shows an app-wide notice about two-factor. It does not change any auth, two-factor or session check: the backend still refuses with 403 `mfa_required`, and `watchMfaRequired` still hears every refusal. It alters existing behavior in a stateful UI (a toast and the current route), which a unit test alone cannot fully exercise, so an e2e test at phone width proves it.

Domain skills: superpowers:test-driven-development: invoke. context7: invoke only if the svelte-sonner `toast.dismiss` or action behavior needs checking. chrome-devtools-mcp / claude-in-chrome: not applicable because the Playwright e2e test drives the real build at phone width. frontend-design and impeccable: not applicable because nothing about the look changes. django, django-allauth, django-ninja: not applicable because this run is frontend only and no backend call changes. Expo, React, email, payments: not applicable, no such code.

## Goal

For an account that must have two-factor and has none, every OPEN API call answers 403 `mfa_required`, and the root layout shows a toast: "This needs two-factor authentication." with a "Set up two-factor" button that goes to `/profile/two-factor`. On that page the toast tells the player to go where they already are, and at phone width it covers the bottom of the setup form (the code field and "Turn on"). The page already explains what to do, so the set-up toast should not show there.

## Acceptance criteria

1. On `/profile/two-factor`, a 403 `mfa_required` for an account without two-factor shows no toast.
2. If the set-up toast is already showing when the player arrives at `/profile/two-factor` (for example by the nav, before it times out), it is dismissed.
3. On every other page, a 403 `mfa_required` for an account without two-factor still shows the set-up toast, with its "Set up two-factor" button.
4. The "Confirm with a code" toast, for an account that has two-factor but whose session has not passed it, still shows on every page, `/profile/two-factor` included, and arriving at `/profile/two-factor` does not dismiss it.
5. A unit test covers criteria 1 to 4 in the root layout, and an e2e test at a phone-width viewport (the Pixel 7 project, 412px wide) covers 1 and 3 against the mock build.

## Decisions

- Keep the "Confirm with a code" toast on the two-factor page (criterion 4). It does not send the player anywhere: its button opens the code prompt in place, and passing the code is what lets the account's organizer memberships load on that page. The page's own controls do not offer that step.
- Suppress the set-up toast at the moment it would show, and also dismiss one that is already showing on arrival. The first alone would leave a toast that was raised on another page covering the form for up to 4 seconds.
- The path check compares `page.url.pathname` with `resolve(ROUTES.twoFactor)`, the same route constant the toast's button uses.
- When the set-up toast is skipped on the two-factor page, dismiss the `mfa-required` toast. A confirm toast shown earlier (two-factor since turned off, for example on another device) would otherwise stay and ask an account without two-factor for a code. Before this change the set-up toast replaced it through the shared id.

## Files that change

- `app/src/routes/+layout.svelte`: in the `watchMfaRequired` callback, skip the set-up toast when `page.url.pathname` is the two-factor page. Remember whether the last refusal asked for set-up (even when no toast showed for it), and add an `$effect` that dismisses the `mfa-required` toast when the pathname becomes the two-factor page and the last refusal asked for set-up. Update the comment above the callback.
- `app/src/routes/root-layout-two-factor-page.svelte.test.ts` (new): the root layout with a reactive `$app/state` page mock, covering criteria 1 to 4 and the stale confirm toast. A new file because the existing `root-layout.svelte.test.ts` mocks a fixed `page` at `/`.
- `app/e2e/two-factor.spec.ts`: a new test next to "mfa_required shows the setup link".
- `plans/two-factor-page-toast/plan.md`: this plan.

## Steps

- [x] Red: write the new unit test file. The criterion 1 and 2 tests fail on main (the toast shows on the two-factor page and stays after arriving).
- [x] Red: add the e2e test. It fails on main (see Proof). The unit and e2e red tests were committed together in 3cf7ab0.
- [x] Green: change `+layout.svelte`.
- [x] Red: a unit test that a confirm toast on the two-factor page closes when the next refusal says the account has no two-factor. Committed alone in 0613fd0.
- [x] Green: dismiss the `mfa-required` toast when the set-up toast is skipped on the two-factor page.
- [x] Gate, in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, then `pnpm e2e`.
- [x] Set this plan's status to done.

## Risks

- The e2e test asserts that a toast is absent. It must wait until the refusal has been handled, or it passes on main by being early. It waits for the 403 on `GET /api/v1/organizer/organizers` and for the authenticators read that `watchMfaRequired` makes before it notifies (`checkMfaEnrolled`), and checks every 100 ms, from the load until a second after both arrived, that no toast is in the page. A single check after a 1.5 second settle passed on main: by then the toast had closed on its own (it lasts 4 seconds). The continuous check fails on main.
- The pathname is read when the refusal is handled, not when the request started. A request sent from another page that is refused after the player reached the two-factor page shows no set-up toast, which is what we want.
- A trailing slash: SvelteKit's default `trailingSlash` is `never`, so the pathname is `/profile/two-factor`.
- Not done: nothing changes in `watchMfaRequired`, the API client, the two-factor page, or which calls the page makes. The organizer read on that page still gets 403 and still counts as no memberships, as today.

## Proof

Measured on `origin/main` (106bd0a) with a throwaway Playwright spec on the Pixel 7 project (viewport 412 x 839), signed in as the mock account that must have two-factor and has none (`MFA_REQUIRED_EMAIL`):

- After pressing "Set up two-factor" in the toast on `/`, the toast is gone on `/profile/two-factor` (count 0): svelte-sonner closes a toast when its action is pressed.
- After `page.goto('/profile/two-factor')` and 1.5 seconds, the set-up toast is in the page (count 1). This is the bug. A later single check saw count 0 (see Risks), so the committed test checks continuously.

The committed tests, run before their fix:

- At 3cf7ab0, on the unchanged layout: the e2e test failed with `Expected: 0, Received: 1`, and the criterion 1 and 2 unit tests failed with the set-up toast still showing.
- At 0613fd0, on the first fix (c9c0e4a): the stale confirm test failed with the confirm toast still showing.

Tests:

- Criteria 1 to 4, and the stale confirm toast: `app/src/routes/root-layout-two-factor-page.svelte.test.ts`.
- Criteria 1 and 3 at phone width: the new test in `app/e2e/two-factor.spec.ts`, Pixel 7 project.
