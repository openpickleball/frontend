# Plan: Don't tell a refused player to start the sign-in again (issue #987)

**Status:** active. Brad approved the change, its words and the Low tier on 2026-12-27.

Risk tier: Low, by Brad's choice. The files belong to sign-in, which is normally High, but only one text and the mocks change. No request, no session rule and no navigation changes.

Domain skills:

- superpowers:test-driven-development: invoke.
- django-allauth: not applicable because the backend's answers are known and don't change.
- frontend-design, impeccable, a11y-debugging: not applicable because no markup changes, only a title and a line of text.

## Background

The backend ends a waiting provider sign-up at every age refusal (openpickleball/backend#852, live in v0.3.0). After it, a reload of `/account/provider/callback` finds nobody signed in and no `error` in the address. `ProviderCallback` then shows the words of `unknown`: "We couldn't finish the sign-in. ... Start again."

The app can't tell a refusal from a sign-up that was finished, dropped or too old, so the new words are true for all of them. The mocks keep the waiting sign-up after a refused age check, so today no test can reach this state.

## Acceptance criteria

1. With no `error` in the address, nobody signed in and nothing waiting, the page says "There's no sign-in to finish here." and "It may have ended, or it's already done." The same when the sign-up that waited is gone (`SIGNUP_GONE`), at the page's start or at Create account.
2. "Go to sign in" is still there, with `next` kept, and the heading still takes focus.
3. Every `error` the backend sends, `unknown` and values the app doesn't know included, reads as before: to sign in, to connect and while signed in.
4. In the mocks, every age refusal drops the waiting provider sign-up: the age check, the password check in a refused session, email sign-up, provider sign-up and `POST me/player`. After it, `auth/session` lists no `provider_signup`, and `GET` and `POST auth/provider/signup` answer 409.
5. The refusal on the open form doesn't change: the message, and Create account disabled.

## Files that change

All under `app/`:

- `src/lib/features/auth/provider-errors.ts`: `signup_gone` in `LOGIN` with the new words. Not in `CONNECT` or `SIGNED_IN`, which keep falling back to `unknown`.
- `src/lib/features/auth/components/provider-callback.svelte`: the problem's words use `SIGNUP_GONE` where there is no code, instead of `'unknown'`. `checkFirst` still acts only on the code `unknown` from the address.
- `src/lib/mocks/accounts.ts`: `refuseSignup` also clears `state.providerSignup`. Its comment says so.
- `src/lib/mocks/handlers/providers.ts`: `refuse` no longer clears it a second time.
- `src/lib/mocks/handlers/allauth.ts`: the password check in a refused session calls `store.refuseSignup()`, as the backend does.
- `src/lib/mocks/players.ts`: `POST me/player` in a refused session calls `store.refuseSignup()` too, as the backend's `_refuse` does. Added while building: criterion 4 covers it, and it returned the refusal without it.
- Tests: `provider-errors.test.ts`, `components/provider-callback.svelte.test.ts`, `src/lib/mocks/providers.test.ts`, `e2e/provider-sign-in.spec.ts`.
- `AGENTS.md`: one sentence in the bullet on sign-in with a provider.

Three assertions in `provider-callback.svelte.test.ts` pin the old words for exactly the states of criterion 1, so they change with it: "with nothing to go on with says that it did not work", the `signup_gone` row of "ends with words and a way on after %s", and "says so when nothing waits on the backend any more". "Use another way ends the sign-up first" checks that no problem shows on the way out: it checks for the new title too. No other existing assertion changes.

## Order of work

1. [x] The mocks: tests for each refusal first, then the change.
2. [x] The words: unit and component tests first, then the change.
3. [x] e2e: refused at the age check, then a reload.
4. [x] `AGENTS.md`, then the gate and the live drive.

## Risks

- A real failure could lose its words if the backend sent it with no `error`. It always sends one (backend ADR 0151), and the tests pin each.
- An e2e test may lean on the mock keeping the sign-up after a refusal. The full e2e run shows it.

## Proof

- 1, 2: component tests, and e2e: refuse, reload, read the words, find no "Start again", and follow Go to sign in.
- 3: `provider-errors.test.ts`, its existing cases unedited, and the e2e tests with `error=unknown`, unedited.
- 4: `providers.test.ts`, one case for each kind of refusal.
- 5: the existing component test and e2e test "under 13 gets the refusal email sign-up gives", unedited.

The live drive, with the mocks: refuse, reload, read the page at 320px and on a desktop, in both themes.

Read in the code of `main` at aaa22880: `mocks/accounts.ts` `refuseSignup` clears only `signupHold`, and `provider-callback.svelte` uses `code ?? 'unknown'`.
