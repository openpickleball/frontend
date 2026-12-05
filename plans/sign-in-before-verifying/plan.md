# Tell players what happens when they sign in before verifying (issue #446)

**Status:** done

Risk tier: High. It changes what sign-in and the password reset show to players with an unverified email, a p1 from production, and it moves focus on sign-in. Forced High because it is in the auth flow. No auth, verification or session check changes: the backend still decides every answer, and the frontend only explains it. Nothing new is stored on the device.

Domain skills: superpowers:test-driven-development: invoke. django-allauth: not applicable because this run is frontend only; the backend's `config/settings.py` (`ACCOUNT_RATE_LIMITS["confirm_email"] = "1/3m/key"`, `ACCOUNT_EMAIL_VERIFICATION = "mandatory"`, by link) and allauth 65's `account/internal/flows/password_reset.py` (a reset never marks the address verified) were read directly. frontend-design and impeccable: not applicable because the change reuses `Alert` and `Card`, with no new visual design. chrome-devtools-mcp: not applicable because Playwright e2e drives the real build at phone width. Expo, React, payments, email: not applicable.

## Goal

A player whose email isn't verified signs in with the right password. The backend answers 401 with a pending `verify_email` flow, and sends a new link at most once every 3 minutes per address. Today the sign-in page shows a "Check your email" alert above the form, but a second attempt changes nothing on screen, the text suggests every attempt sends a link, and nothing says a password reset does not verify the email. After each such attempt the player must see that something happened and what to do next.

## Acceptance criteria

1. Every sign-in attempt on the sign-in form that ends in `pending_verification` gives visible feedback, even when the alert was already showing: the alert is drawn again (it fades in, unless reduced motion), focus moves to it, and it is named and described for screen readers. From the second such attempt in a row, its title changes to say the email is still not verified.
2. After such an attempt, the alert says the password is right, names the address typed, and says sign-in emails a new link at most once every 3 minutes, so a link may have been sent in the last few minutes and the player should wait 3 minutes before trying again. It never says a link was sent on this attempt.
3. The same alert says to check the spam folder, and that after opening the link the player signs in again (the link does not sign them in).
4. The password reset done screen ("Password changed") says that a new password does not verify an email that isn't verified yet, and that signing in will ask for the link first. It reveals nothing about whether an account exists beyond what the working reset link already did, and says the same for every account.
5. Tests cover two sign-in attempts in a row that end in a pending `verify_email`: a component test and an e2e test against the mock backend.
6. The new states work at 320px wide (no sideways scroll, long address wraps) and by keyboard (submit with Enter, focus lands on the alert, Tab moves on to the form).
7. Unchanged: sign-up with an existing address still looks like a new sign-up; the pending notice shown after sign-up or a reload (no attempt on this form yet) keeps its "Check your email" title; nothing is written to `localStorage` or `sessionStorage`.

## Files that change

- `app/src/lib/features/auth/components/login-form.svelte`: the pending alert, in two forms (see Copy), the attempt count per address and the focus move.
- `app/src/lib/features/auth/components/verify-email.svelte`: the dead-link text gains "at most once every 3 minutes".
- `app/src/lib/features/auth/components/reset-form.svelte`: one paragraph on the done step.
- `app/src/lib/features/auth/components/check-email.svelte`: "we will send a new one" gains "at most once every 3 minutes", so it no longer suggests a link on every attempt.
- `app/src/lib/features/auth/services.ts`: header and `login` doc comments say the backend sends a new link at most once every 3 minutes.
- Tests: `app/src/lib/features/auth/components/login-verify-email.svelte.test.ts` (new), `login-verify-email-sequence.svelte.test.ts` (new, review fixes), `verify-email.svelte.test.ts`, `reset-form.svelte.test.ts`, `login-form.svelte.test.ts` (only where existing assertions name changed text), `signup-form.svelte.test.ts` if it asserts the check-email text, `app/e2e/auth.spec.ts`, and `app/e2e/helpers.ts` (`submitSignIn` finds the Email field by its exact label).

## Copy

Pending alert, after at least one attempt on this form ended pending (`attempts >= 1`):

- Title, first attempt: "Your email isn't verified yet"
- Title, second and later attempt in a row: "Your email still isn't verified"
- Description (three short paragraphs, `{email}` is the address of the attempt (`noticeEmail`: the one saved at submit while a sign-in waits, then the run's canonical address, else `session.email`) in `<strong class="font-semibold wrap-anywhere">`, or "your email address" when null):
  1. "Your password is right, but you need to verify {email} before you can sign in."
  2. "Signing in emails you a new link, at most once every 3 minutes. If you tried in the last few minutes, use the link from then, and wait 3 minutes before you try again."
  3. "Not in your inbox? Check your spam folder. Open the link, then sign in again here. Opening it doesn't sign you in."

Pending alert with no attempt on this form yet (after sign-up, a reload, or after a later attempt that failed for another reason): title "Check your email" as today; description "We sent a link to {email}. Open it to verify your email, then sign in below. Signing in again with the same email sends a new link, at most once every 3 minutes. Check your spam folder too."

Check-email screen, last paragraph: "Still no link, or it stopped working? Sign in again with the same email and password, and we will send a new one, at most once every 3 minutes."

Reset done step, a `CardContent` paragraph (`text-sm text-muted`) after the description: "Haven't verified your email yet? A new password doesn't verify it. When you sign in, we'll ask you to open the link we email you first."

## Order of work

1. Red component tests in `login-verify-email.svelte.test.ts` (login mocked as in `login-form.svelte.test.ts`, its mock applying `pending_verification` with the typed email to the store):
   - one attempt: the new title, all three paragraphs, the typed address, focus on the alert (`document.activeElement` is the alert element, `[data-slot="alert"]` with `tabindex="-1"`), and no text matching `/sent you a new link|we sent a new link/i`;
   - two attempts in a row: `login` called twice, the title is "Your email still isn't verified", focus is on the alert again after the second click (it was on the button before it);
   - pending from before (store already `pending_verification`, no attempt): "Check your email" title and the 3-minute sentence, focus not moved;
   - a pending attempt, then a wrong password: the title is back to "Check your email" and the mismatch alert shows;
   - keyboard: type, press Enter in the password field twice; focus is on the alert after each; then Tab focuses the Email field;
   - 320px: `page.viewport(320, 800)` with a long address (`a.very.long.made.up.address.for.testing@example.com`); `document.documentElement.scrollWidth <= 320`.
2. Make them pass in `login-form.svelte`:
   - `let verifyAttempts = $state(0)` and `let verifyAlert = $state<HTMLElement | null>(null)`.
   - In `run`, after `login`: `pending_verification` increments `verifyAttempts`, then `await tick()` and `verifyAlert?.focus()`. In `onError`, reset `verifyAttempts` to 0 first.
   - Render the alert inside `{#key verifyAttempts}` with `bind:ref={verifyAlert}`, `tabindex={-1}`, class `animate-fade-in`, `aria-labelledby` and `aria-describedby` pointing at ids on its `AlertTitle` and `AlertDescription`. Do not add `outline-none` or any focus style: the global focus ring applies (see `src/routes/focus-ring.test.ts`).
3. Red then green for the reset done paragraph (`reset-form.svelte.test.ts`) and the check-email sentence (the signup form test that reaches the check-email step), then update the services comments.
4. Update existing assertions in `login-form.svelte.test.ts` that name changed text, if any.
5. E2E in `app/e2e/auth.spec.ts`: on `/account/login`, sign in as `UNVERIFIED_EMAIL` with `MOCK_PASSWORD` twice (wait for each `POST .../auth/login` response); after the first the alert says "Your email isn't verified yet" and is focused; after the second "Your email still isn't verified" and it is focused; axe has no violations on the page. Extend the existing reset e2e ("a reset clears the pause") only if it is natural; otherwise the component test covers the done step.
6. Review fixes, red then green: `login-verify-email-sequence.svelte.test.ts` and `verify-email.svelte.test.ts`. The count is kept per canonical address and resets after `signed_in`, `pending_mfa`, an error or a submit that fails the form check. While a sign-in waits, the notice keeps what it showed at submit (hidden if it was hidden), so the "We sent a link" form is never drawn or rewritten during an attempt that ends pending. Focus moves to the notice only if it is still where it was at submit (or on `body`). The dead verify link says "at most once every 3 minutes". The e2e test also checks criterion 7 (storage).
7. Found in the live drive: at 320 by 568 the focused notice scrolled under the sticky top bar. Red e2e "on a short phone the focused notice is not hidden under the top bar", then `scroll-mt-(--header-height)` on the notice.
8. Gate (below), then the live drive.

## Risks

- Focus moving away from the Sign in button after a pending attempt: other errors keep focus on the button (existing test "keeps focus on the Sign in button after a failed sign-in"); that test must stay green, since pending is not an error.
- `{#key}` remounts the alert. A live region inserted with its content is not reliably announced, which is why focus moves to it and it carries `aria-labelledby`/`aria-describedby`.
- Showing "Your password is right" reveals nothing new: the backend only answers pending `verify_email` after the password matched, and a wrong password already says so. Sign-up and the reset request are not changed, so enumeration protection is unchanged.
- No count or timestamp is stored: `verifyAttempts` is component state and resets on reload.

## Proof

- Criteria 1, 2, 3, 5, 6, 7 (notice before an attempt): `login-verify-email.svelte.test.ts`; criterion 5 also the e2e test.
- Criterion 4: `reset-form.svelte.test.ts`.
- Criteria 1 and 2 across addresses, resets, the transient notice and focus: `login-verify-email-sequence.svelte.test.ts`. The "dead link" copy: `verify-email.svelte.test.ts`.
- Criterion 6 on a short phone: the e2e test "on a short phone the focused notice is not hidden under the top bar" (320 by 568, both attempts).
- Criterion 7 (nothing stored): the e2e test "each sign-in before verifying says so and moves focus to the notice" compares `localStorage` and `sessionStorage` keys before and after two pending attempts.
- Criterion 7 (sign-up looks the same): existing e2e "signing up with an address that has an account looks the same" stays green.
- Live drive: `pnpm build` with `PUBLIC_API_MOCK=all` and `pnpm preview`, or `pnpm e2e` on the new spec, at Pixel 7 and 320px widths: two sign-ins as `unverified@example.com`, then a wrong password, then reset done screen via `/account/password/reset/key/mock-reset-key`.
- Measured on `origin/main` for the "phrase absent" test: the current alert reads "Signing in again with the same email sends a new link." (`login-form.svelte` line 84), which suggests a link on every attempt; no current text matches `/sent you a new link|we sent a new link/i`, so the absence test guards the new copy rather than relying on old text.
- Rewritten test (matcher and stylesheet import only) re-proved red on the merge base: `login-verify-email.svelte.test.ts` run there gave `Tests 6 failed (6)`, each with `Cannot find element with locator: page.getByRole('status', { name: ... })` for "Your email isn't verified yet" (five tests) or "Check your email" (the no-attempt test, which has no accessible name before this change). Missing copy and naming, not a harness error.

## Decisions

- Keep the sign-in form on screen rather than a separate "Check your email" screen, so a player with another account can still sign in (the existing design), and so the form is where the next attempt happens.
- The reset note goes on the done screen, not the reset request screen, because the done screen is only reached with a working link and says the same for every account.
- The frozen test `login-verify-email.svelte.test.ts` was rewritten for two harness reasons only, with no assertion changed: `toHaveTextContent` is an exact match in `@vitest/browser` 5.1.2, so the paragraph checks use `toMatchTextContent` with the same strings, and the 320px check imports `src/routes/layout.css` as the other layout tests do (without it Tailwind is not loaded and `wrap-anywhere` does nothing).
- `submitSignIn` in `app/e2e/helpers.ts` finds the Email field with `{ exact: true }`. The notice is now named by its title through `aria-labelledby`, and every title contains "email", so Playwright's substring `getByLabel('Email')` matched both the notice and the field (a strict mode error on the second sign-in, and in "sign in stays usable while a sign-up is waiting for its link").
- `fillSignupAccount` in `app/e2e/helpers.ts` also finds the Email field with `{ exact: true }`, for the same reason as `submitSignIn`: a pending notice named "Check your email" can be on screen, and Playwright's `getByLabel('Email')` matches labels by substring.
- The attempt count is kept per address, compared in canonical (parsed) form, because "still isn't verified" is only true for the same address. Any other result (signed in, two-factor, an error, a submit that fails the form check) ends the run.
- While a sign-in waits, the notice shows what it showed at submit. `login` updates the store before it resolves, and drawing the "Check your email" form then (or rewriting its address) would say a link went out on this attempt, against criterion 2. The snapshot is cleared in the same step as the new count, so the notice is drawn once.
- Focus moves to the notice only when it is still where it was at submit, or on `body` (the old notice was removed). A player who moved on while the sign-in waited keeps their place.
- The notice has `scroll-mt-(--header-height)`, so focus scrolls it into view below the sticky top bar instead of under it. Found in the live drive at 320 by 568, where the second attempt hid the title "Your email still isn't verified". The token is the one the top bar uses, so no new value.
