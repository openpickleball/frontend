# Explain the login lockout and the breached password rule (issue #268)

**Status:** active

Risk tier: High. It changes what sign-in, sign-up and password reset show on auth errors, adds a field to `AppError` that every API call builds, and adds a lockout and a new password rule to the mock backend. No auth, two-factor or session check is weakened: the backend still decides every refusal, and the frontend only explains it.

Domain skills: superpowers:test-driven-development: invoke. django-allauth: not applicable because this run is frontend only; the backend's `apps/accounts/lockout.py`, `apps/accounts/breached.py`, `config/settings.py` (`ACCOUNT_RATE_LIMITS`) and ADR 0047 were read directly. frontend-design and impeccable: not applicable because the change reuses `Alert`, `Button` and `TextField`, with no new visual design. chrome-devtools-mcp / claude-in-chrome: not applicable because Playwright e2e drives the real build at phone width. Expo, React, payments, email: not applicable.

## Goal

The backend tightened sign-in (backend#100, ADR 0047):

- **Lockout.** Failed logins are limited per address: 5 per 5 minutes and 20 an hour (`login_failed: 10/m/ip,5/5m/key,20/h/key`). Over the limit, login answers allauth's bare `{"status": 429}` (`apps/accounts/lockout.py`), not the older 400 `too_many_login_attempts`. allauth's `RateLimitResponse` sends no `Retry-After` header; the OPEN API's 429s do. A password reset clears the per-address counter.
- **Breached passwords.** Signup, the signup password check, reset from a key and password change refuse a password found in a breach with code `password_breached` and the text "This password has appeared in a data breach, so it is not safe to use. Choose a different password." (`apps/accounts/breached.py`). It runs last, after the four standard rules.
- **Session lifetime.** A session ends 7 days after last use or 30 days after sign-in.

Today the app shows every 429 on sign-in as "Too many attempts. Wait a moment and try again.", never says the wait can be up to an hour or that a reset is the way back in, and the mocks know only the four older password codes.

## Acceptance criteria

1. `AppError` has an optional `retryAfter` (whole seconds), set by `toAppError` from a `Retry-After` header on any response that has one: delta seconds, or an HTTP date turned into seconds from now (at least 0, rounded up). A missing, empty or unreadable header leaves it unset, as does any date that is not an IMF-fixdate in GMT and any number too big to be a safe integer. Unit tests in `errors.test.ts` and `errors-retry-after-format.test.ts`.
2. On the sign-in form, a throttled error (a 429, or the older 400 `too_many_login_attempts`) shows an alert below the button with the title "Sign-in is paused for now." and a detail that says it pauses after too many wrong passwords, for a while and up to an hour, and that resetting the password lets the player sign in right away. With `retryAfter`, the detail names the wait instead ("Try again in about a minute" for 60 seconds or less, "about N minutes" under an hour, then "about an hour" or "about N hours", rounded up), and still offers the reset. The alert has a "Reset your password" link to `ROUTES.passwordReset`, reachable by keyboard. Focus stays on the Sign in button, as for other sign-in errors.
3. Other operations keep the generic throttled message: the two-factor code step, reauthentication, signup, reset and the reset request are unchanged.
4. A reusable `passwordRuleMessage(error, field = 'password')` in `app/src/lib/features/auth/password-rules.ts` returns the message to show on a password field from an `AppError`: when that field's codes include `password_breached`, our own plain copy for it (it wins over the other rules, because it is the one the player can't fix by tweaking the password); otherwise the first backend message on that field; otherwise undefined. It takes the field name because password change (#275) names its field `new_password`. To read per-field codes, `AppError` gains `fieldCodes: Record<string, string[]>` (optional), filled by `fromAllauth` and `fromNinja` alongside `fields`. Unit tests cover breached alone, breached with another rule, another rule alone, no password field, and a custom field name.
5. Signup screen 1 (the password check at Continue), signup screen 2's submit (a password error sends the player back to screen 1, as today) and the reset form use `passwordRuleMessage` for the password field, so a breached password shows its message on the password field with `aria-invalid="true"`, and the player stays on that screen.
6. The breached copy reads: "This password has shown up in a data breach, so others may know it. Choose a different one." (no named service, no claim about the player's own account).
7. The mock's `passwordErrors` adds `password_breached`, last, with the backend's code, for a short made-up stand-in list of breached passwords that are at least 8 characters, not numeric and not on the common list (so the rule is reachable alone). The password check, signup and reset handlers return it like the other rules.
8. The mock login counts failed logins per canonical address (trimmed and lowercased, the same value the account lookup uses), as allauth's adapter does (`pre_authenticate` consumes one attempt, a success rolls it back): once 5 failures fall within the last 5 minutes, or 20 within the last hour, `POST auth/login` answers `{"status": 429}` with no `Retry-After` (as the backend does) before checking the password, so the 6th try is refused even with the right password. A successful login neither counts nor clears. A successful reset from a key clears that address's counter (allauth's `_delete_login_attempts_cached_email`). `__openMock.reset()` clears it. Mock tests cover the limit, the right password while locked, the reset clearing it, case-insensitivity, and a padded address sharing the count.
9. Session lifetime: an e2e test records a match offline, the session ends (the mock forgets it), and the next navigation sends the player to `/account/login?next=...`; after signing in they land back where they were and the queued match is still waiting, then sends once online. If a check like this already exists, no new test. (As built: going back online is what notices the ended session. The queue's send gets a 401 and the app goes to sign in by itself, from home, so the URL has no `next`: `loginUrl` leaves it out for `/`, where sign-in lands anyway. See Decisions.)
10. Component tests (Vitest browser mode) for: the lockout alert with and without `retryAfter` and its reset link; a 429 on another form still showing the generic message; the breached message on signup screen 1 and on the reset form. E2E: five wrong passwords then the sixth shows the lockout alert and its link goes to the reset page; a breached password on signup screen 1 and on the reset form. All at Pixel 7 width, axe clean in both themes for the lockout alert.

## Files that change

- `app/src/lib/api/errors.ts`: `retryAfter`, `fieldCodes` on `AppErrorFields`/`AppError`; parse `Retry-After` in `toAppError`; fill `fieldCodes` in `fromAllauth` and `fromNinja`. Tests in `app/src/lib/api/errors.test.ts` and `errors-retry-after-format.test.ts`.
- `app/src/lib/features/auth/password-rules.ts` (new): `PASSWORD_BREACHED`, `BREACHED_PASSWORD_MESSAGE`, `passwordRuleMessage()`. Test `password-rules.test.ts`. Export from `app/src/lib/features/auth/index.ts` if other features need it (#275 lives in auth, so only if the index already re-exports similar helpers).
- `app/src/lib/features/auth/form.svelte.ts`: an optional `link` on `FormProblem`, so the lockout alert can offer the reset.
- `app/src/lib/features/auth/forms.ts`: `lockoutMessage(error)` (title and detail for the sign-in lockout, using `retryAfter`). Tests alongside existing form tests or in a new `lockout.test.ts`.
- `app/src/lib/features/auth/components/login-form.svelte`: lockout alert with a "Reset your password" link.
- `app/src/lib/features/auth/components/signup-form.svelte`, `reset-form.svelte`: password field message through `passwordRuleMessage`.
- `app/src/lib/features/auth/components/login-form.svelte.test.ts`, `signup-form.svelte.test.ts`, `reset-form.svelte.test.ts`: new cases.
- `app/src/lib/mocks/store.ts`: breached stand-in list and rule; failed login counter; clear on reset; clear on `reset()`.
- `app/src/lib/mocks/handlers/allauth.ts`: 429 on login when locked; record failures.
- Mock tests (new `app/src/lib/mocks/login-lockout.test.ts`, following `delete-account.test.ts`, plus `login-lockout-padded.test.ts` and `login-failures-restore.test.ts` from review), and password-check tests if they exist.
- `app/src/lib/features/auth/lockout-long-wait.test.ts` (from review): long and huge waits.
- `app/README.md`: the mock lockout and the breached stand-in passwords in the mock-mode section.
- `app/e2e/auth.spec.ts`: lockout, breached on signup and reset. `app/e2e/offline.spec.ts`: session ends with a match queued.
- `app/src/lib/api/README.md`: mention `retryAfter` and `fieldCodes` where it describes `AppError`.
- This plan.

## Order of work

- [x] 1. `errors.ts`: `retryAfter` and `fieldCodes`, test first.
- [x] 2. `password-rules.ts`, test first.
- [x] 3. Mock: breached rule, then lockout, tests first.
- [x] 4. Sign-up and reset forms use `passwordRuleMessage`; component tests first.
- [x] 5. Login lockout alert; component tests first.
- [x] 6. E2E: lockout, breached, session-ends-with-queue.
- [x] 7. README, plan ticks.

## Risks

- `fieldCodes` is a new optional field on a type many tests build by hand: keep it optional so existing literals still type-check, and `isAppError` must not require it.
- `Retry-After` from a 429 is read only on the response; openapi-fetch hands the `Response`, and CORS already exposes the header (backend `CORS_EXPOSE_HEADERS`).
- A 429 can also be the per-IP login limit (30 a minute) or the per-IP failed limit (10 a minute), which a reset does not clear. The copy says "Reset your password to sign in right away"; that holds for the per-address lockout, the one a real player meets. See Decisions.
- The mock lockout must not break the e2e tests that use wrong passwords (the axe test and the focus test each try one wrong password, well under 5).
- Changing what the reset form shows for a password error must keep the "link doesn't work" path for a bad key.

## Proof

- Criteria 1, 4: unit tests in `errors.test.ts`, `errors-retry-after-format.test.ts`, `lockout-long-wait.test.ts`, `password-rules.test.ts`.
- Criteria 2, 3, 5, 6: component tests for login, signup and reset forms.
- Criteria 7, 8: mock tests.
- Criteria 2, 5, 9, 10: e2e on Pixel 7, axe in both themes.
- Live drive: in the mock build, five wrong passwords then a sixth shows the paused alert; Tab reaches "Reset your password"; Enter opens the reset page. A breached stand-in password on signup screen 1 and on the reset form shows the breached message on the field. Also the edge: a correct password while locked still shows the paused alert (the backend checks the limit first).

## Decisions

- The lockout copy names no number of tries, so it stays true if the backend limits change, and says "up to an hour", which ADR 0047's 20-an-hour limit makes the longest wait.
- Every throttled sign-in gets the lockout copy. A 429 does not say which limit it hit, and one player on one address meets the per-address limit first, so the reset advice is right for nearly every player who sees it.
- The breached message is our own copy rather than the backend's text, so it reads the same on every form and names nothing the player can't act on.
- `passwordRuleMessage` is a plain function, not a component: each form already renders its own `TextField` with an `error`.
- Criterion 9 runs from home, because recording a match ends there. Coming back online, the queue's send is what meets the ended session, so the app goes to sign in without a click, and `loginUrl` drops `next=%2F`. The match stays queued through it and sends after sign-in, so no behavior changed.
