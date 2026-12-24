# Plan: Build the shared parts of sign-in with Google and Facebook (issue #765)

**Status:** done. The check on real phones with a live provider is still to do. It belongs to #766 and #767, which each turn a provider on. Google is the first: see `plans/google-sign-in/`.

Risk tier: High. Auth is a forced High: this adds a way to sign in, a way to create an account, and changes to how an account signs in.

This was an autonomous run. Brad has not reviewed this plan.

Domain skills:

- superpowers:test-driven-development: invoke.
- django-allauth: invoke, for the headless `browser` client's behavior (read only, the backend does not change).
- chrome-devtools-mcp:a11y-debugging: not applicable because e2e checks axe, focus and keyboard use.
- frontend-design, impeccable, dataviz: not applicable because every screen reuses the account card, fields, `Section` and `Item`.
- django, django-ninja-api, django-celery: not applicable because no backend code changes.

## What the backend does

Read on backend `main` (aa80861d): ADR 0151, `apps/accounts/social_views.py`, `social_adapter.py`, `social_urls.py`, and allauth 65.22.1. Merged in backend PR 749, not released. No provider is on.

- `GET /_allauth/browser/v1/config` has `data.socialaccount.providers`, each `{id, name, flows, client_id?}`. Merged backend with no provider: an empty list. Production (v0.2.0, checked 2026-12-21): no `socialaccount` key, and `account/providers` is a 404.
- `POST /_allauth/browser/v1/auth/provider/redirect` takes a form (`provider`, `process` = `login` or `connect`, `callback_url`, `csrfmiddlewaretoken`) and answers 302. `callback_url` may be a path starting with one `/`. It stays in the backend's session: the provider gets only a state id. The way back is `callback_url`, with its query kept, plus `error` and `error_process` on a failure.
- Errors: `cancelled`, `denied`, `unknown` (provider errors), `signup_closed`, `permission_denied`, `reauthentication_required`, `connected_other`. A lost state, or a provider that is not on, goes to `/account/provider/callback?error=unknown&error_process=login`, with no `next`, for a connect too. A connect with no recent reauthentication comes back with `reauthentication_required`, before the provider. A signed-out connect comes back with `permission_denied`.
- `GET auth/session` after a login: 200, or 401 whose flows have a pending `provider_signup` (`{id, provider: {id, name, ...}, is_pending}`), `verify_email` or `mfa_authenticate`. The `provider_signup` flow is listed only while a provider is on.
- `GET auth/provider/signup`: 200 `{data: {user, account, email: [{email, verified, primary}]}}`, or 409 with nothing pending. `POST`: email sign-up's body without the password. In order: 429, 409 signed in, 403 closed, 409 nothing pending, the age screen (400 `signup_refused` with no `param`, which ends the pending sign-up), then field errors, 400 `connected_other` (ends it too), then 200 (the provider verified that address: signed in, the player exists) or 401 with a pending `verify_email`. A taken address gets that 401 too.
- `GET account/providers`: `{data: [{uid, provider, display}]}`. `DELETE` with `{provider, account: uid}`: 200 with those left, 400 `no_password`, `no_verified_email` or `account_not_found` (checked before the reauthentication), or allauth's 401 for a reauthentication.
- `user.has_usable_password` is in the session payload. An account with no password and no two-factor has no way to reauthenticate: allauth answers 401 with `meta.is_authenticated` true and no reauthentication flow. It sets its first password through the emailed reset (backend#176, decision 1). A reset disconnects every provider account and ends every session. An account with no password but with two-factor can set one with `account/password/change`, without `current_password`, after a two-factor reauthentication.

## Acceptance criteria

1. With no provider in the backend's config, on production's backend (no `socialaccount` key), or with no provider known to the app, Sign in, Create account and Password and security show nothing new, and the app makes no new call that could fail there.
2. A provider button shows only for a provider that is both in the app's own list and in the config with the `provider_redirect` flow. It submits a real form with a CSRF token read right before, once, and works again after the back button.
3. `/account/provider/callback` handles: signed in, finish sign-up, check your email, the two-factor step, each error above, any other error, no pending step and no error, and a session that could not be read. Each has something the player can go on with. The `error` value itself is never shown.
4. Finish sign-up asks for the email, the age, the details and both agreements once. Only the email is suggested from the provider: no name or other detail. Under 13 gets email sign-up's refusal.
5. A player with two-factor gets the code step, then goes on to `next`.
6. `next` survives the round trip: any address `safeNext` allows. An invite, a link request or the authorize address is never sent to the provider (not in the form's redirect, not in a Referer), and never stays in a history entry of ours.
7. Password and security lists the connected sign-in accounts by provider name only (never the uid or `display`), with Connect and Disconnect, each after "Confirm it's you" and only for the account the page belongs to. It says why the last way to sign in can't be disconnected.
8. An account with no password sees "Set a password", not "Change password". Without two-factor (`set-password.svelte`): a button that emails the reset link, with what it does (signs out every device, disconnects the sign-in accounts). With two-factor (`change-password-form.svelte`, with no current password): the new password twice, after a two-factor confirmation.
9. An account with no way to confirm is told to set a password first, wherever a call asks to confirm. It is never signed out here for that.
10. `form-action` is `'self'` plus the origins of the app's own provider list, from one constant. The list is empty now, so the shipped policy does not change.
11. The API snapshots and types match backend `main`, `connected_providers` included.
12. Nothing new is stored in the browser.
13. New screens fit 320px, at 200% text too, work by keyboard, and axe finds no WCAG 2.1 AA violation in either theme.

Not possible in this run: the real iPhone and Android check with a live provider. The PR lists it as not done.

## Files that change

Under `app/`:

- `src/lib/api/schema/open.json`, `src/lib/api/schema/allauth.json`, `src/lib/api/generated/*`: from backend `main`. The mock export gets `connected_providers`.
- `src/lib/features/auth/providers.ts` (new, pure, no imports, no `__API_MOCKS__`: `csp.ts` loads it in node): `PROVIDERS`, a list of `{ id, origins }`, empty. #766 and #767 add their entries. `src/csp.ts` adds the origins to `form-action`.
- `src/lib/features/auth/provider-sign-in.ts` (new): the providers to offer (config read, narrowed to the known ones; no call when the app knows none), the start of a round trip, the pending sign-up's email, finish sign-up, and the connected accounts list and disconnect. In dev, tests and mock builds (`__API_MOCKS__`) allauth's `dummy` provider is known too.
- `src/lib/features/auth/provider-errors.ts` (new): the words for each error.
- `src/lib/features/auth/session.svelte.ts`, `session-read.ts`: `session.passwordless` (true only when the backend says so, because an account with a password and one it says nothing about are treated the same), and `session.providerSignup` (`{id, name}` or null) beside any status but `signed_in`, so no other status check changes. Two-factor and email steps win the status, for the sign-in page. The callback page looks at it first, because the live drive showed that the backend also keeps an older sign-in that waits for its email, and the player was then told to check an email for the wrong sign-up.
- `src/lib/api/errors.ts`: `NO_WAY_TO_CONFIRM` for the 401 with `is_authenticated` true and no way to reauthenticate, with its own message, and one `endsSession(error)` in place of the copies in `change-password-form.svelte`, `signed-in-sessions.svelte`, `email-change.svelte.ts` and `delete-account.ts`. `reauth.svelte.ts`: no password step for an account known to have none, and that error when nothing is left.
- `src/lib/features/auth/navigation.ts`: `goAfterSignIn` can always replace the entry. `guard.ts`: only if a test shows the callback address needs it (it already counts as holding `next`).
- `src/lib/features/auth/round-trip.svelte.ts` (new): one round trip at a time, for the buttons and for Connect. `session-ended.ts` (new): the one `endedHere` that `change-password-form.svelte` and `signed-in-sessions.svelte` each had, now also for the connected accounts.
- `src/lib/features/auth/signup-details.svelte.ts` (new): the age check that `signup-form.svelte` had, now shared with finish sign-up.
- Components in `src/lib/features/auth/components/` (new): `provider-buttons.svelte`, `provider-callback.svelte`, `finish-signup.svelte`, `connected-accounts.svelte`, `set-password.svelte`, `password-section.svelte` (keyed on the account's address with `connected-accounts.svelte`, which of the two password sections shows, or neither). Changed: `two-factor-settings.svelte`, `login-form.svelte`, `signup-form.svelte`, `signup-account-step.svelte`, `signup-details-step.svelte`, `check-email.svelte`, `change-password-form.svelte`.
- `src/lib/domain/schemas.ts` (the sign-up schema without a password), `src/lib/domain/routes.ts` (`providerCallback`, next to the account pages).
- `src/routes/account/provider/callback/+page.svelte` (new), `src/routes/account/login/+page.svelte`, `src/routes/account/signup/+page.svelte`, `src/routes/profile/security/+page.svelte`.
- Mocks: the store, `responses.ts`, `handlers/allauth.ts` or a new `handlers/providers.ts`. Off by default (`providers: []` in the config).
- `AGENTS.md` (one bullet, and two older sentences it made incomplete), and the pilot line in `site/AGENTS.md`.
- `login-form.svelte`, `passkey-button.svelte`, `change-password-form.svelte` and `reset-form.svelte`: button text wraps, because these screens ran past 320px at 200% text. `reset-form.svelte` also says what a reset removes.
- `verify-email.svelte`: "Sign in to continue.", which is true for a player with no password too.
- `README.md`: how to turn the made-up provider on in the mocks.
- Tests beside each file, `e2e/provider-sign-in.spec.ts`, `e2e/a11y.test.ts`, `e2e/large-text.spec.ts`.

## Order of work

1. [x] Snapshots, types and the export mock. Allauth's document is already made from backend `main` (path in the brief). Check that the diff has only the provider parts and the 401s that changed since.
2. [x] The provider list, the CSP, and a test that the list is empty and `form-action` is `'self'`, plus one that an entry's origin would reach it.
3. [x] Session fields, the 401 with no way to confirm, `endsSession`, the reauthentication change.
4. [x] Mocks for config, session flow, `auth/provider/signup`, `account/providers`, passwordless accounts, and a password change with no current password.
5. [x] The services in `provider-sign-in.ts`.
6. [x] Provider buttons on Sign in and screen 1 of Create account.
7. [x] The callback page and finish sign-up.
8. [x] Connected sign-in accounts and Set a password.
9. [x] e2e, docs.
10. [x] The gate, then the live drive against backend `main` with the `dummy` provider.

## Details

**Starting a round trip.** On a press: hold the button and the page's other ways to sign in, read the config again (it sets the CSRF cookie, and proves there is a connection and the provider is still on, because a failure after the form is sent is a bare backend page, with no way back in an installed app), read the token with `readCsrfToken(document.cookie)`, build a hidden form, submit it. A failed read shows a message and sends nothing. The button works again after 5 seconds, or on `pageshow` from the back-forward cache.

**Referer and Origin.** On a page whose address holds a secret the policy is `no-referrer`. A form post then carries `Origin: null`, which Django's CSRF check refuses. So right before the submit, add a referrer meta with `strict-origin`: the backend and the provider can see only the app's origin, never a path or query. Set it for every start, so there is one path. The live drive proved both in real Chromium: without the meta the form had `Origin: null` and got a 403, and with it the app's origin and a 302.

**`next`.** `callback_url` is `/account/provider/callback`, plus `?next=` with `safeNext`'s answer. That stays between the app and the backend. A page whose address holds a link address must not leave it in the history: replace the entry's address with the page's bare one right before the submit. The callback always replaces its own entry on the way out, for any `next`, or the back button would send the player forward again.

**The callback page**, in this order:

| State | Shows or does |
| --- | --- |
| `error` in the address | The error's words, in the tab title too. A connect (`error_process=connect`): a link to Password and security. A failed sign-in while the player is signed in: words that claim no connect, because a lost connect comes back the same way, with Go to Home and Password and security. A login: "Go to sign in", with `next`, because the player picks the way there. |
| Session not read | "We couldn't check your sign-in", Try again reads it again. |
| Signed in | `goAfterSignIn`, replacing. |
| `providerSignup` | Finish sign-up. |
| `pending_mfa` | Sign in with `next`, replacing, which shows the code step. |
| `pending_verification` | Check your email, with one wording for every sign-up: sign in the same way again for a new link. Create account shows the same page and can't know how the player signed up. No Start over: the provider's account keeps the address it was given. |
| Nothing | The `unknown` words. |

**Finish sign-up.** One screen. Title "Finish creating your account", one line that names the provider, the email (suggested, editable, said to need a check by email when it is not the one the provider verified), then `SignupDetailsStep` without "Step 2 of 2" and Back. It has the pilot line screen 1 has (one shared constant), because a player who starts from Sign in never sees screen 1. It says: already have an OPEN account? Sign in to it first, then connect the provider in Password and security. "Use another way to sign in" reads the session, ends the pending sign-up on the backend (`DELETE auth/session`), then goes to Sign in with `next`. When another tab signed in, it ends nothing and goes on as that account. `connected_other` and a sign-up that is no longer pending show the callback's words for them. The provider's names in the answer are never read. After a 409, Check your email names no address, because the email that waits is an older sign-up's.

**Password and security.** "Sign-in accounts", after the password section, only when there is a provider to offer. Never "Connected apps" words: one line says that these are ways to sign in to OPEN. Connect asks to confirm, checks `stillSameAccount()`, then starts the round trip with `process=connect` and `next=/profile/security`. Disconnect asks in a dialog, checks the account, and runs through `withReauth`. Its answer is the new list. `account_not_found` reads the list again. With no password and one account left there is no Disconnect but the reason. With no way to confirm there is no Connect either, and the reason points to Set a password. A failed read has its own text and Try again.

**Can the player confirm it's them?** `canConfirm()` in `reauth.svelte.ts` is the one answer: yes, no, or null when two-factor is not known for an account with no password. `readCanConfirm()` reads it then. While it is null, Password and security shows neither way to set a password and no Connect or Disconnect: it loads, then says that the read failed, with Try again. Anything that asks to confirm reads it first. An account with a password never waits and makes no extra call. With a known no and no method, the two-factor and Passkeys pages say to set a password first, and read no setup key.

**Set a first password here** (with two-factor). It asks `stillSameAccount()` before each try, the one after the prompt too, because no current password shows whose account it is. When the account got a password in another tab, the form asks for that one, and keeps the new password the player typed.

**The reset page** (`reset-form.svelte`) says before and after that a reset signs the player out on every device and removes any passkeys (true in production today, v0.2.0). While a provider is offered it also says that it disconnects any sign-in accounts. The words are the same for every account. frontend#849 changed these words: see `plans/reconnect-after-reset/`.

**Set a password by email.** `requestPasswordReset(session.email)` through `stillSameAccount()`. Say before the press that using the link signs the player out everywhere and disconnects their sign-in accounts, which they can connect again after. frontend#849 changed these words: see `plans/reconnect-after-reset/`.

## Decisions

- **Off until a provider is live: two conditions.** The backend's config list alone would nearly do it, but Chrome blocks the redirect to a provider whose origin is not in the app's `form-action`. If the backend turned a provider on first, its button would show and do nothing. So a provider also needs an entry in `PROVIDERS`, which holds its origins and is what `form-action` reads. It is empty, so nothing can show and no call is made. #766 and #767 each add one entry. No environment variable or switch is needed.
- **The buttons sit below the form's own button.** They come after a read, so above the fields they would push the form down while a player types.
- **`next` goes in `callback_url`, not in the browser's storage**, so the app stores nothing new and the Privacy Policy needs no change here. After a lost state the player starts again without it.
- **`dummy` is known only where the mocks are** (dev, tests, mock builds). A production build drops it.
- **Always ask to confirm before a connect.** The redirect is a page load, so the app can't see a 401 and ask then.

## Risks

- `Origin: null` on the form post. Covered above.
- A passwordless account treated as signed out by a 401. Covered by criterion 9, on every caller of `withReauth`.
- Another tab changes the account before a connect, which would give the wrong account a way in. `stillSameAccount()` narrows it, and the backend decides.
- "Use another way to sign in" ends the whole session, because no endpoint drops only the pending sign-up. The app reads the session first and sends nothing when another tab signed in. A tab that signs in between that read and the call is still signed out.
- The mocks can't answer a page load (MSW skips navigations), so e2e answers the form post itself, and the live drive covers the real one.
- #841, #842, #843, #848 and #850 also changed files this changes. They have merged, and this branch has them. #804 is still open and changes `app/AGENTS.md`, `routes.ts` and `nav.ts`. This leaves `nav.ts` alone.

## Proof

- 1, 10: unit tests of the offer and `csp.ts`; e2e with the default mocks; `pnpm build` and `pnpm check:build`, then the built policy and no `dummy` in `build/`.
- 2: component tests; e2e catches the POST and checks its fields.
- 3, 4, 5: component tests per row of the table and per error; e2e for each pending step.
- 6: unit tests of the callback address; e2e of an invite and the authorize address, with the history and the Referer checked; the live drive with a real backend.
- 7, 8, 9: component tests, service tests, e2e.
- 11: `pnpm api:gen` with no diff, `schema-drift.test.ts`.
- 12: a test that no storage name is set by the round trip.
- `first-password-taken.svelte.test.ts` was frozen with a line that could never pass: `toHaveTextContent` takes a string here, and the line gave it a pattern. Brad approved the change on 2026-12-22, and commit c06bb09c makes only that one: the same message, as text. Run at that commit, before the fix and with no type or load error, both cases that use the line still fail because no message shows: `VitestBrowserElementError: Cannot find element with locator: page.getByRole('alert')`, `Tests 4 failed (4)`. The run is at c06bb09c and not at the merge base, where the form has no first password.
- Two more frozen tests changed in their setup only, in commit 163e968c. Brad answered "yes to both" on 2026-12-22, with both changes in front of him. No check changed. Each was then run, with no type, import or load error, at the commit just before its fix:
  - `finish-signup-other-tab.svelte.test.ts`: its stand-in for `goto` now gives a promise, as the real one does. Without it the whole unit run exited 1, though every test passed. At 57d1a716 it fails because the page goes on to Sign in after `/matches`: `AssertionError: expected [ [ '/matches', …(1) ], [ …(2) ] ] to deeply equal [ [ '/matches', …(1) ] ]`, the extra call being `/account/login?next=%2Fmatches`. `Tests 1 failed (1)`.
  - `two-factor-no-way.svelte.test.ts`: it now takes the page down before it resets the session, as `app/AGENTS.md` asks. At c06bb09c the three tests of the defect fail, because the setup shows and the reason doesn't: `VitestBrowserElementError: Cannot find element with locator: page.getByText(/Your account has no password/)`. The two that keep the list for an account with a passkey pass, as guards. `Tests 3 failed | 2 passed (5)`.
- 13: `a11y.test.ts` and `large-text.spec.ts`.

The live drive must show, against backend `main` with `dummy`: sign-up with a verified and an unverified address, under 13, login, login with two-factor, cancel, lost state, connect, connect without a confirmation, disconnect, the last way refused, a passwordless account's reset, an invite in `next` from a page with `no-referrer`, and a backend with no provider.

What the live drives showed (2026-12-22, a local backend from its `main` with `dummy`, a throwaway database, headless Chromium):

- The first drive, of the build, showed everything in the list above except two parts. `dummy` answers a lost state with its own 403 page on the backend's address, so the app never got the player back. The authorize address in `next` was not tried live, only in e2e. The form post had the app's origin and got a 302. Without the `strict-origin` policy it had `Origin: null` and got a 403.
- It found one defect: an older pending sign-up hid a new provider sign-up. Fixed, with its test.
- The second drive, of the review fixes: a first password typed in one tab never reached the account another tab had signed in to. "Use another way to sign in" went on as the other tab's account. A password set in another tab asked for the current one and kept the typed one. An unread two-factor state offered nothing until Try again worked. An account with no password and no two-factor got the reason, and no setup key was read. A reset named what it removes, removed the connected account and signed out the other session.
- Only partly live: the words for a signed-in player after a lost connect. The callback address with its error was opened by hand, because `dummy` doesn't send it.
- Not driven live: Check your email with no address after a 409 (unit tests), and a reset removing passkeys (read in the backend at v0.2.0).

After the final check:

- The emailed reset link's page scrolled sideways at 200% text on a 320px phone, by 111px on the form and 45px on "This link doesn't work anymore". Its buttons now wrap. `large-text.spec.ts` checks its three steps in both themes.
- The pending notice on Sign in says "Signing in again the same way", which is true for an email and for a provider. Check your email says "Sign in the same way again" for every sign-up, and Email verified says "Sign in to continue." Before, a provider player who opened Create account was told to use a password they don't have.
- axe reports color-contrast on the locked fields of Finish creating your account: Man, Woman and, in ivory, Create account. It is not a violation. Each is natively disabled, inside a `fieldset disabled` until the age check passes, and WCAG 1.4.3 exempts inactive controls. Email sign-up's About you step gives the same result.
