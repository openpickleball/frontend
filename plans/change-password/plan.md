# Change password in Settings (issue #275)

**Status:** active

Risk tier: High. It changes the signed-in player's password (auth), and the change signs out the player's other devices (sessions). It adds a stateful form with reauthentication, throttling and field errors that a unit test alone can't fully exercise. No auth, two-factor or session check is weakened: the backend checks the current password and the password rules, and the frontend only asks.

Domain skills: superpowers:test-driven-development: invoke. django-allauth: not applicable because this run is frontend only; allauth's `ChangePasswordInput` and OPEN's `apps/accounts/session_views.py` were read directly for the behavior. frontend-design and impeccable: not applicable because the page reuses `SettingsPage`, `Section`, `sectionClass`, `FieldSet`, `TextField`, `Item`, `Alert` and `Button`, with no new visual design. context7: invoke only if a Svelte 5 or SvelteKit API needs checking. Expo, React, payments, email, Django, Celery: not applicable.

## Goal

A signed-in player can change their password from Settings (the Profile page, since #271), and is told that their other signed-in devices were signed out (backend ADR 0047). The same page links to two-factor (#261) and signed-in devices (#262), so Account > Password and security matches the layout in #270.

How the backend behaves (backend `apps/accounts/session_views.py` `ChangePasswordView`, allauth `headless/account/inputs.py` `ChangePasswordInput`, `config/settings.py`):

- `POST /_allauth/browser/v1/account/password/change` with `{current_password, new_password}`. Signed out: 401. Success: 200 with the authentication response; this session stays signed in, every other session and app token of the account ends, and the change is audited.
- A wrong current password: 400 with `param: current_password`, code `enter_current_password`, message "Please type your current password.". A missing one: 400 `required` on `current_password` (an account with a usable password must send it; OPEN has no social sign-up, so every account has one).
- The new password goes through the same rules as sign-up: 400 on `new_password`, with code `password_breached` for a breached password (#268).
- Rate limit `change_password: 5/m/user`: a 429 past it.
- It does not need a recent reauthentication today. A 401 with `reauthenticate` flows or a 403 `reauthentication_required` can still come from the shared layers, so the call goes through `withReauth`, as the rest of the app does.

## Acceptance criteria

1. A new settings page at `/profile/security` (`ROUTES.security`), titled "Password and security" (`h1` and `<title>`), with the app nav (Profile is the current item, as for every `/profile/*` page) and a back link to Profile. Signed out, the guard sends the player to sign in and back, as for the other `/profile/*` pages.
2. The Profile page's Account section has a "Password and security" row that opens it, in place of the "Two-factor authentication" row, which moves onto the new page. The organizer two-factor prompt stays on Profile above the rows.
3. The page has a "Change password" form section with three fields: Current password (`autocomplete="current-password"`), New password and Confirm new password (both `autocomplete="new-password"`), each with the reveal toggle the other password fields have. The new password field has the same hint as the reset form.
4. Before sending, the form checks that the current password is filled in, that the new password meets the minimum length (the shared `passwordSchema`), and that the two new fields match ("The new passwords don't match." on the confirm field). Any failure shows inline, focuses the first bad field, and sends nothing.
5. Submit sends `POST account/password/change` with `{current_password, new_password}` only, through `withReauth`. While it runs the button is `aria-disabled`, says "Saving…", and a second submit sends nothing. Cancel in the reauthentication prompt leaves the form as it was, with no error.
6. On 200 the three fields clear, and a polite status, which takes focus, says "Password changed. Your other signed-in devices were signed out." and links to "Signed-in devices".
7. A 400 shows each message on its field: `current_password` on Current password, and `passwordRuleMessage(error, 'new_password')` on New password, so a breached password shows our own breached message. A 429 shows the generic throttled message (not the sign-in lockout copy) in an alert below the button, as does any other error (network, 5xx). A plain 401 (this session ended) marks this device signed out and re-runs the guard, as the signed-in devices page does; a `reauthentication_failed` 401 shows its message instead.
8. Below the form, a section lists two rows: "Two-factor authentication" (opens `/profile/two-factor`, says On or Off from `session.mfaEnrolled`, nothing while unknown), and "Signed-in devices" (opens `resolve(ROUTES.sessions)`).
9. The MSW mock answers the endpoint like the backend: 401 signed out, the CSRF check, 400 `required`/`enter_current_password` on `current_password`, the mock's password rules (breached included) on `new_password`, and on success it stores the new password, ends the account's other sessions and keeps this one. Sign-in with the old password then fails and with the new one works.
10. The page works at phone width (Pixel 7) and with a keyboard only, and passes the axe check. Tests: the schema (unit), the service (node, against the mock), the mock handler, the component states, the routes test, the Profile e2e row list, and an e2e run that changes the password and signs in with the new one.

## Files that change

- `app/src/lib/domain/routes.ts`: add `security: '/profile/security'`.
- `app/src/lib/domain/schemas.ts`: `passwordChangeSchema` (`current_password` required, `new_password` the shared password rule, `new_password_confirm` must equal it) and its input type. Tests in `schemas.test.ts`.
- `app/src/lib/features/auth/services.ts`: `changePassword(current, next)`, calling the endpoint with the browser client, as the other allauth calls do. Test `change-password.test.ts` (node, mock-backed).
- `app/src/lib/features/auth/components/change-password-form.svelte` (new) and `change-password-form.svelte.test.ts`. It uses `createAuthForm('chpw', ['current', 'new', 'confirm'])` or matching field ids, `TextField`, `FieldSet` with `sectionClass` and a `FieldLegend` (the form section pattern in `app/AGENTS.md`). `run` catches `ReauthCancelled` itself, because `createAuthForm` would turn it into a generic error. The plain 401 handling follows `signed-in-sessions.svelte`, with an injectable `invalidateAll` for tests.
- `app/src/lib/features/auth/index.ts`: export `ChangePasswordForm` and `changePassword`, and document them.
- `app/src/routes/profile/security/+page.svelte` (new): `SettingsPage` with the form and the two rows.
- `app/src/routes/profile/+page.svelte`: the "Password and security" row in place of the two-factor row; the comments that mention the two-factor row.
- `app/src/routes/routes.test.ts`: the expected title, and `ROUTES.security` maps to the page.
- `app/src/lib/mocks/store.ts` and `handlers/allauth.ts`: `changePassword` on the store and the handler. Tests `src/lib/mocks/change-password.test.ts`.
- `app/e2e/change-password.spec.ts` (new); `app/e2e/a11y.test.ts`: add the page; `app/e2e/profile.spec.ts`: the Account rows.
- `app/e2e/two-factor.spec.ts`: the two-factor row is reached through Password and security.
- `app/src/routes/profile/profile-page.test.ts`: the Profile rows, the settings page back link, and the new page's form and rows.
- `app/src/routes/profile/organizer-wording.test.ts`: the organizer prompt on the new page.
- `app/src/lib/features/auth/guard.test.ts`: `/profile/security` is a guarded path.
- `app/src/lib/features/auth/components/change-password-reveal-reset.svelte.test.ts`, `app/src/lib/mocks/change-password-strip.test.ts`, `app/src/lib/mocks/password-strip.test.ts` and `app/src/lib/features/auth/components/change-password-section-width.svelte.test.ts` (new): the review fixes below.
- `app/README.md`: only if it lists the mock's endpoints or pages and this makes it wrong.

## Order of work

1. Route and schema (tests first).
2. Mock store and handler (tests first).
3. Service (tests first).
4. Component and page, Profile row, routes test (tests first).
5. e2e and a11y.
6. Gate, in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, `pnpm e2e`.

## Risks

- The password fields must never be logged, stored, or put in a URL. The form posts with `preventDefault` and `novalidate`, and the fields clear on success.
- Moving the two-factor row off Profile adds one tap for it. The organizer prompt on Profile has no link of its own (#284), so it also shows on Password and security, above the two-factor row (see Decisions).
- A reauthentication cancel must not show "Something went wrong": `createAuthForm` turns any throw into an error, so `run` swallows `ReauthCancelled`.
- After a change, this session must stay signed in: the mock must not end the current session, and the page must not sign out on 200.

## Proof

| Criterion | Test |
| --- | --- |
| 1 | `routes.test.ts`; e2e checks the title, nav and back link |
| 2 | `profile.spec.ts` row list; e2e opens the row |
| 3 | component test: labels, autocomplete, reveal |
| 4 | `schemas.test.ts`; component test: mismatch sends nothing, focus |
| 5 | component tests: busy, double submit, reauth cancel; service test body |
| 6 | component test: fields clear, status text, focus, link |
| 7 | component tests: 400 on each field, breached message, 429 generic text, 401 signs out, reauth failed |
| 8 | component or page test: rows, On/Off |
| 9 | `mocks/change-password.test.ts` |
| 10 | e2e at Pixel 7 with keyboard; `a11y.test.ts` |

Live drive: the mock build at phone width, keyboard only: open Profile, Password and security, submit a mismatch, a wrong current password, a breached new password, then a good change, see the status, follow Signed-in devices, sign out and back in with the new password.

Review fix 3 proof, after the type-only cast change to the frozen `password-strip.test.ts`: the edited test was copied alone into a scratch worktree at `4818353~1` (`3d4db5f`, the red commit, before the fix) and run there with `pnpm exec vitest run --project node src/lib/mocks/password-strip.test.ts`. It failed for the same reasons as the original red run:

```
× signs in with the same padded text a password was changed to, and counts no failure
× signs in with a space around the password
× refuses a sign-up password of only spaces as required
× refuses a password of only spaces at the sign-up password check as required
× stores a reset password without the spaces around it
AssertionError: expected 400 to be 200 // Object.is equality
AssertionError: expected 400 to be 200 // Object.is equality
AssertionError: expected 401 to be 400 // Object.is equality
AssertionError: expected 200 to be 400 // Object.is equality
AssertionError: expected 400 to be 200 // Object.is equality
Tests  5 failed | 1 passed (6)
```

The test that passed is the reauthentication check, which pins behavior the fix leaves unchanged.

## Decisions

- The page lives at `/profile/security`, next to `/profile/two-factor` and `/profile/privacy`, so the existing guard and nav rules for `/profile/*` cover it.
- The two-factor row moves from Profile onto this page, following #270's layout (Account > Password and security: change password, two-factor sign-in, signed-in devices). The two-factor and signed-in devices pages keep their back link to Profile, as the #275 thread says for the sessions page.
- No "set a password" path: every OPEN account has a usable password today, so the current password is always required.
- #129: `routes/profile/+page.svelte` is in its scope (Card for the profile sections). The page already gives every section the same structure through `Section` and lays out its rows with `Item`, which is what #129 asks for. A Card would box the sections, which the section pattern in `app/AGENTS.md` rules out, so no Card is added there. The new page follows the same pattern.
- The schema's keys are the backend's (`current_password`, `new_password`), plus `new_password_confirm`, in place of the camelCase names first planned. Then a field error from the backend and one from the schema land on the same field with no mapping, as the sign-up form's `password_confirm` does.
- The organizer two-factor prompt stays on Profile above the rows (criterion 2), and also shows on Password and security above the two-factor row. The prompt has only a title, and the section around it must hold the way to set two-factor up (#284). On Profile that is now the Password and security row; on the new page it is the two-factor row itself.
- The rows below the form sit in one section titled "Two-factor and devices". The "Password and security" row on Profile reads "Password, two-factor and signed-in devices" under its title.
- The success status sits below the button, where the error notice goes, and its "Signed-in devices" link is an `AlertAction` link button, as the sign-in form's notice link is.
- Review fix 1: a field switched to Show stayed plain text after a good change, so the next password typed there was visible. The form now renders its fields fresh after each change (`{#key changes}`), so Show resets, and `TextField` keeps its API. Test: `change-password-reveal-reset.svelte.test.ts`.
- Review fix 2: allauth's `ChangePasswordInput` reads both passwords with Django's `CharField`, which strips them. The mock's change handler now strips both before its checks, so a new password of only spaces gets 400 `required` on `new_password` and a current password with a space around it matches. Test: `change-password-strip.test.ts`.
- Review fix 3: after fix 2, a password changed to padded text was stored stripped, but sign-in kept the spaces, so the same padded text failed and counted a login failure. allauth's headless inputs strip the password with Django's `CharField` at sign-in, sign-up, the sign-up password check and the reset too, so the mock's handlers for those now strip it as well, with the same `stripped()` helper. Reauthentication is left as it was: allauth's `ReauthenticateForm` uses its `PasswordField`, which sets `strip=False`. Test: `password-strip.test.ts`.
- The frozen `password-strip.test.ts` got one type-only change, approved by the coordinator: its `post()` helper casts the body as `{ email: string; password: string }` instead of `{ password: string }`. `pnpm check` refused the old cast, because the generated sign-in body needs an `email`, `username` or `phone`. No assertion or runtime behavior changed, and the edited test still fails on the red commit (see Proof).
- Review fix 4: the Change password FieldSet carried both the section line and `max-w-md`, so at desktop width its line was 28rem wide while every other section line runs the full column. The FieldSet now keeps only `sectionClass` and `gap-4`, and a `grid max-w-md gap-4` wrapper inside it limits the fields. Test: `change-password-section-width.svelte.test.ts`.
