# Plan: Create the player after email verification with POST /api/v1/me/player (issue #205)

**Status:** active

Risk tier: High. It creates player records, applies the backend's age refusal, adds a stateful form to every page that needs the player's own code, and reshapes the mock session. Confirmed by the user.

Domain skills:
- superpowers:test-driven-development: invoke (every behavior change gets a failing test first).
- frontend-design: invoke for the new details form and the refusal and unverified states (follow the existing signup and profile look; no new visual language).
- impeccable: not applicable because the form reuses existing field components and tokens.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read, never changed.

## Goal

After a player signs up, verifies their email and signs in, the app creates their player with `POST /api/v1/me/player` and shows their OPEN code. Today it never calls the endpoint, so the signup details are dropped and `/record` asks for a code the player does not have.

All paths are under `app/` unless they start with `../`.

## Acceptance criteria

1. On a 404 from `GET me/player`, `MyCode.load()` calls `POST me/player` with `{}` once per load. A 201 shows the server code with no prompt (`status 'ready'`, `source 'server'`).
2. A 409 from the POST calls `GET` again and shows that player. If the `GET` still finds none, the status is `error`.
3. A 422 with any item of code `missing` gives status `needs-details`. `OwnCodeGate` then shows a form with only these fields: birth month (select) and year, gender division (Man/Woman, values `mens`/`womens`) and display name. Submitting POSTs only those four values. Each field shows its own error from the 422. (Superseded by #328: the form asks for first and last name instead of a display name, so it sends five values. See `plans/name-from-signup/`.)
4. The age refusal 422 (one item on `birth_month`, code `invalid`, message `"This birth year and month can't be used."`, the backend's `UNDER_MINIMUM_AGE_MESSAGE`) gives status `refused`. It shows a plain message, no form and no code prompt, and it still holds after a reload and after signing out and in (in the mock, as the backend's session flag does).
5. A 404 or 405 from the POST, or a 405 from the GET, gives `unavailable` (a backend older than backend#124): today's device code and prompt, unchanged.
6. A 401 gives `signed-out`. A 403 (email not verified) gives a new `unverified` status with its own copy and Try again. A network failure or a 5xx gives `error`.
7. Two loads or gates at once send at most one POST in flight per `MyCode`. A late load never overwrites a newer one (the `#run` counter).
8. The mock signup holds the details for the new account's email. For an address that is already taken, the hold is bound to no account, unless the session already holds details for that address (then they are kept, as the backend's `_is_held_for_login` does). Logout drops the hold and keeps `signupRefused`. Every age refusal (age check, signup, create) drops the hold.
9. The mock POST follows `create_my_player` in this order: 403 unverified, 409 (drops the hold), the sticky refusal, then the hold if present, else the body. From the hold, the legal name is "First Last". The display name is the legal name for an adult, or "First L." for ages 13 to 17 (the first last-name character that renders, plus its combining marks). City and region come from the hold, and privacy starts `private` for a minor. A 201 drops the hold; any other failure keeps it.
10. The mock store's `restore` loads old snapshots that have no hold field, and drops a snapshot whose hold has the wrong shape.
11. After the player is created, `ProfileSettings` loads the real settings, once. It says "You can't change ... yet" only when that is true: an older backend, with the code from this device. It shows the settings section only for the code it loaded, while that code is `ready` or the gate is checking it again (`loading`). Under any other status it shows none.
12. Docs that would become false are fixed. The full gate passes.

## Files that change

- `src/lib/features/players/services.ts`:
  - `fetchMyPlayer({api})` returns `MyPlayer | 'none' | 'unavailable'` (404 is `'none'`, 405 is `'unavailable'`). A code that fails to parse becomes a `server` `AppError` (today it silently returns null).
  - (Superseded by #448: the body is required, `load()` never posts, and the 409 `conflict` no longer comes from the backend, which answers 200 with the existing player.) New `createMyPlayer(body: PlayerCreateIn = {}, {api})` returns `{kind:'created', player} | {kind:'conflict'} | {kind:'needs-details', fields} | {kind:'invalid', fields} | {kind:'refused'} | {kind:'unavailable'}` and throws an `AppError` for anything else. It reads the raw openapi-fetch 422 (`ErrorResponse` items `{field, code, message}`), because `AppError.fields` drops item codes. Field messages come from `toAppError(error, response).fields`, which strips `body.`. Export `AGE_REFUSAL_MESSAGE` with a comment naming the backend constant. If the backend changes that copy, the failure is mild: the form shows the message under Month.
  - `fetchMySettings` is unchanged.
- (Superseded by #448: `not-created` and the `#creating` dedupe went; `load()` reads `GET me/signup-details` and never creates, and `confirm-details` was added.) `src/lib/features/players/my-code.svelte.ts`: statuses `needs-details`, `refused`, `unverified`, `not-created`; `detailErrors`, `detailProblem` and `submitDetails(values)`; new dep `createMyPlayer`; a `#creating` promise for the dedupe. The device fallback runs only for `unavailable` or a network failure. `reset()` clears the new state. Rewrite the class comment.
- `src/lib/features/players/player-details-form.svelte` (new): a `FieldSet`/`FieldLegend` "Birth month and year" with `SelectField` (month) and `TextField` (year, `inputmode="numeric"`, `autocomplete="bday-year"`); a `RadioGroup` Gender with Man/Woman laid out as in `signup-details-step.svelte`; `TextField` Display name with `DISPLAY_NAME_MAX` (superseded by #328: First name and Last name fields); a `Button` with a `Spinner`. `gap-4` between fields, `gap-8` between groups, `max-w-md`.
- `src/lib/features/players/settings.ts`: `checkDetails(values)`, a client check for the required fields with the backend's four messages ("Enter a display name.", "Enter your birth year.", "Enter your birth month.", "Choose a gender division."), reusing `checkDisplayName`. (Superseded by #328: `checkDisplayName` is gone, and the first and last name checks and messages come from signup's `playerNamesSchema`.)
- `src/lib/features/players/own-code-gate.svelte`: branches for `needs-details` (the form), `refused`, `unverified` and `not-created`. Copy, plain, with no em dashes and no rating claims:
  - Form heading "Finish your player profile". Intro: "We need your birth month and year, gender and a display name again. This can happen if you confirmed your email on another device." (Superseded by #328: "gender and your first and last name again".)
  - Refused: "We can't create a player profile with these details." (mirrors signup's "We can't create an account with these details.").
  - Unverified: says the email is not verified yet, with Try again.
- `src/lib/features/players/profile-settings.svelte`: load with an `$effect` once `myCode.status` is `ready`, and again only for a different code, instead of `onMount`. Show "Name and privacy" only for that code, while it is `ready` (or the gate is checking it again). Under any other status there is nothing true to say yet, so the section is hidden (review finding R2: the "not available yet" line showed while the player was being created).
- `src/lib/features/players/index.ts`: update the doc comment.
- Consumers: `features/matches/components/code-gate.svelte` (home, history and match views) renders through the gate. `routes/record/+page.svelte`, `profile-view.svelte`, `home-view.svelte` and `routes/+layout.svelte` need no change (`reset()` covers the new state).
- Move `features/auth/components/text-field.svelte` and `select-field.svelte` to `src/lib/ui/field/` and export them from its `index.ts` (the boundary rules stop `features/players` importing from `features/auth`). Update the auth imports. Move the `MONTHS` list from `signup-details-step.svelte` to `src/lib/domain/birth.ts` (exported from the domain index) with a `GENDER_OPTIONS` list; signup uses both.
- `src/lib/mocks/store.ts`: `MockState.signupHold?: {email: string | null; birthYear; birthMonth; genderDivision; firstName; lastName; city; region} | null`. New `holdSignup(email, details)` and `refuseSignup()` (sets the flag and drops the hold); a hold path and the 403 in `createMyPlayer`; `logout()` drops the hold; `signup()` binds or keeps the hold as in criterion 8; `restore` validates the hold. Fix the header comment ("The store keeps none of those").
- `src/lib/mocks/handlers/allauth.ts`: the signup handler passes the cleaned names, city and region to `store.signup`. All three refusal sites call `store.refuseSignup()`.
- `src/lib/mocks/player-rules.ts`: `minorDisplayName(first, last)` using `hasVisibleCharacter`.
- Older-backend switch for e2e and the live drive: `window.__openMock.olderBackend()` in `mocks/browser.ts` sets a persisted `state.olderBackend`, and the `me/player` handlers in `handlers/open.ts` then answer 404. Mock only.
- Docs: `README.md` ("Your own OPEN code"; the `LIVE_OWN_CODE` row stays true and is unchanged), `../plans/frontend-v1/proposal.md` ("Local dev with a linked Player"), the `e2e-live/happy-path.spec.ts` comment.

## Order of work (TDD)

1. Pure moves: the field components and the month and gender lists. Auth tests stay green.
2. Mock store tests in `integration.test.ts` and `age-check.test.ts`, failing first: hold to 201 (adult and minor names, city, private privacy); a body sent with a hold is ignored; a taken address gets no hold; a repeated signup keeps its hold; logout drops the hold but keeps the refusal; 409 drops the hold; a 422 keeps it; every refusal drops it; 403 for an unverified account. Then a `restore` test. Then the code.
3. `services.test.ts` for `fetchMyPlayer` and `createMyPlayer`, each result kind (stub with `server.use` for 404, 405, 500 and a network error). Then the code.
4. `my-code.test.ts`: each transition in criteria 1 to 7, the dedupe and a stale run. Then the code.
5. `own-code-gate.svelte.test.ts` and a new `player-details-form.svelte.test.ts` (fields, client errors, server field errors, refused copy). Then the components. The axe check runs in e2e only: the component tests have no axe runner, and adding one is out of scope.
6. `profile-settings.svelte.test.ts`: reload after creation.
7. The older-backend switch, then e2e, then docs.

### Existing tests whose expectation changes

- `services.test.ts`, "fetchMyPlayer > is null for an account with no player (404)": now expects `'none'`.
- `my-code.test.ts`, the "myCode without me/player" block, and every other fake `fetchMyPlayer` that returned `null` (rename, reset and forget): it returns `'unavailable'` instead. The device behavior stays tested.
- `e2e/profile.spec.ts`, "an account with no player yet (me/player answers 404)": the two code prompt tests move under `olderBackend()`. "says name and privacy settings are not available yet" becomes the details form test, with a copy under `olderBackend()`.
- `e2e/auth.spec.ts`, "sign out removes the saved code and email from this browser": runs under `olderBackend()`.
- `integration.test.ts`, "accepts a body with a city and region, and a body with neither, and keeps neither": the city and region are now held for the create, so it expects them in `signupHold` (found while building step 2).
- `profile-settings.svelte.test.ts`, "says the settings are not available yet": now starts with a code from this device, since the section shows only for a ready code (review finding R2).
- Unchanged: settings-store "is unavailable when the backend has no me/player", integration "is a 404 for an account with no player".

## Risks

- Riskiest step: step 4. Every gate (home, history, match, record, profile) goes through `load()`. A loop or a missed status leaves a page stuck loading. One POST per load, the dedupe and `#run` guard it.
- The refusal is matched on the backend's message, the only signal that tells it from an ordinary month error.
- Moving the field components touches every auth form. The auth tests and e2e are the regression check.
- A live account with no player and no hold now gets the form instead of the code prompt. Seeded players are not affected.
- Not doing: asking for a legal name or city, changing the backend, a resend flow for 403, calling the POST from the signup screens.

## Proof

- Criteria 1 to 7: `services.test.ts`, `my-code.test.ts`, the gate and form component tests.
- Criteria 8 to 10: `integration.test.ts`, `age-check.test.ts` and the store `restore` test.
- Criterion 11: `profile-settings.svelte.test.ts`.
- e2e: extend "sign up, verify the email from the link, sign in, then sign out" so `/record` shows the code chip and no "Enter your OPEN code" heading before signing out. New: verify the unverified fixture with its key, then sign in; the form shows, an empty submit shows field errors, a filled one shows the code on `/profile`, axe passes. New: an under-13 year in the form gives the refusal, and it survives a reload.
- Live drive (`PUBLIC_API_MOCK=all pnpm dev`, verify keys from `window.__openMock.mail()`):
  - Happy path: sign up as an adult, open the verify link, sign in, open `/record`. The chip shows with no prompt, and the network panel shows GET 404 then POST `{}` 201. `/profile` shows "First Last" and editable settings. A 15-year-old signup shows "First L.".
  - Missing details: sign in, sign out, sign in again (the hold is gone), or use the verified fixture. The form shows; an empty save gives field errors; a filled save gives the code.
  - Refusal: an under-13 year in the form shows the message; a reload, a sign out and in, and a new signup are all refused.
  - 409: a console POST after creation gets a 409; a reload still shows the code.
  - Older backend: `__openMock.olderBackend()`, reload `/record`, the code prompt shows.
- Measured on `origin/main`: none needed. No planned test asserts that two inputs behave alike or that a phrase is absent from real output.

## Steps

- [x] Plan approved and committed
- [x] Implementation, tests and gate
- [x] Review, verification and docs
- [ ] PR open and green

## Decisions

- **Minimal form when details are missing (user, 2026-11-25).** Ask only what the backend requires: birth month and year, gender division and a display name. The legal name and city stay empty. (Superseded by #328, 2026-11-27: the backend now requires first and last name in place of the display name, builds the name from them, and stores "First Last" as the legal name. Only the city stays empty.)
- **A 404 from GET is ambiguous.** An older backend also answers 404 there, so only the POST's 404 or 405 means "no endpoint".
- **Field components move to `ui/field`.** `features/players` may not import `features/auth`, and copying them would mean two versions to maintain.
- **Only a missing detail opens the details form (review finding R3).** (The `load()` half is superseded by #448: `load()` no longer posts, so `not-created` and its copy are gone. The `submitDetails()` half stands.) `createMyPlayer` returns `needs-details` only for a 422 with a `missing` item, and `invalid` for any other 422 but the age refusal. On `load()`, `invalid` from `POST {}` ends in a new `not-created` status: the backend used the details it holds from signup and ignores the body, so a form could never succeed. The gate says "We can't create your player profile from your signup details." and points to info@openpb.org. On `submitDetails()`, field errors from any 422 still show on the form.

## Issue #448: stop asking for sign-up details again once the backend keeps them

**Status:** active. Backend#476 is merged (backend PR #483, ADR 0094).

Risk tier: High. It changes when a player is created and with whose details (the password-reset attack in ADR 0094), the mock account and verification flow, a new gate state, and the Privacy Policy.

Domain skills:
- superpowers:test-driven-development: invoke (every behavior change gets a failing test first).
- frontend-design: invoke for the new "check your details" state (follow the existing gate, form and `Section` look; no new visual language).
- impeccable: not applicable because the new state reuses `Section`, `Button` and the existing form.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read, never changed.

### What the backend does now (read on backend `origin/main`, `apps/players/api.py`, `signup.py`, ADR 0094)

- Sign-up for a new address stores the details with the Account (`players.SignupHold`: first and last name, birth year and month, gender division encrypted; city and region; a marker of the sign-up password). A taken address stores nothing; the session hold is written for both answers, as before.
- Verifying the login address creates the Player from that row, while the password is still the one set at sign-up. A password reset or change before verifying leaves the row and makes no Player.
- `GET /api/v1/me/signup-details`: 200 with the waiting details (`first_name`, `last_name`, `birth_year`, `birth_month`, `gender_division`, `city`, `region`) for a signed-in Account whose login address is verified and has a row. 404 otherwise (one message for both).
- `POST /api/v1/me/player`: 403 unverified. An Account with a Player gets 200 with it (no more 409). Then the session's age refusal. With a row, a body with no profile field (`{}`) confirms the row, and a body with any profile field replaces it. Without a row, the session hold of an older sign-up, then the body. 201 on create. The row and the session hold go once the Player exists.
- Rows are deleted 30 days after sign-up by a daily sweep, on Account deletion, and once the Player exists. The data export has a `signup_hold` section.

### Acceptance criteria

1. `MyCode.load()` never sends `POST me/player` (the urgent part: an empty POST would confirm details the player never saw). On a 404 from `GET me/player` it asks `GET me/signup-details`.
2. A 200 from `GET me/signup-details` gives a new status `confirm-details` with the details in `myCode.signupDetails`. `OwnCodeGate` shows them read-only (name, birth month and year, gender division, and city and region when set) with "These are my details" and "Change details".
3. "These are my details" sends `POST me/player` with `{}`. A 200 or 201 shows the code. A 422 is handled as a submit is today (age refusal is `refused`; a `missing` item, for a row swept meanwhile, opens the empty details form; other field errors show on the confirm view as a problem line). 401, 403, `mfa_required` and `agreements_required` go to their statuses as today. A network failure or 5xx keeps the confirm view with a problem line.
4. "Change details" opens the existing details form pre-filled with the stored values (first and last name, birth month and year, gender division). Submitting sends the five form values (never `{}`), which replace the stored details. City and region are not sent (the form has no place field); the player adds them later in Profile details.
5. A 404 from `GET me/signup-details` gives `needs-details` with an empty form (an Account from before the change, a row past 30 days, or an older sign-up held only in the session). Submitting works as today.
6. Any other failure of `GET me/signup-details` is handled as a failure of `GET me/player` is today (`signed-out`, `mfa-required`, `agreements-required`, `unverified` on a 403, `error`, and a known code kept on a network failure).
7. A 200 from `POST me/player` is a created player, like 201. A 409 from an older backend still reads the player again.
8. The `#run` guard still drops late answers, `reset()` clears `signupDetails`, and two confirms at once send one POST.
9. Mocks follow the new backend: sign-up for a new address stores the details on the mock account with a password marker; a taken address stores nothing on any account and answers the same; verification creates the player from them while the password is unchanged, and drops the row and that account's session hold; a password reset or change keeps the row and blocks the automatic create; logout and a reset no longer lose the details; `GET me/signup-details` and the new `POST me/player` rules (200 for an existing player, `{}` confirms the row, profile fields replace it) as above; Account deletion drops the row; `restore` accepts snapshots without the new field and rejects a malformed one.
10. Copy: nothing on the sign-up, check-email, verify-email or sign-in screens tells a new player they will be asked for details after verifying (checked: none does today). The `needs-details` intro no longer says it happens after verifying on another device.
11. Privacy Policy (`site/public/privacy/index.html`) describes the stored details as the backend inventory does (kept with the account, encrypted, until the player profile exists, at most 30 days after sign-up; shown to the player to check when the password changed first; included in the data copy), drops the "asks for your birth month and year again" text that is no longer true, and fixes the three passkey gaps from frontend#440's last comment. Version 10, effective date the PR date. Built, checked in both themes and with reduced motion. Done only after backend `origin/main` has `PRIVACY_POLICY_VERSION = 9` (check again before the policy commit).
12. Docs that would become false are fixed (`app/README.md`, `plans/name-from-signup/plan.md`, this plan, the mock store header). The full app gate and the site build pass.

### Files that change

- `app/src/lib/api/schema/open.json` and `app/src/lib/api/generated/open.d.ts`: regenerate with `pnpm api:pull` and `pnpm api:gen` from a backend `origin/main` snapshot (`git -C ../backend archive origin/main openapi/openapi.json | tar -x -C <scratch>/backend` then `BACKEND_DIR=<scratch>/backend pnpm api:pull`). Never hand-edit. Do not check out branches in `../backend`.
- `app/src/lib/features/players/services.ts`: `fetchMySignupDetails()` returns `SignupDetails | 'none'` (404 is `'none'`; anything else throws an `AppError` as `fetchMyPlayer` does). `SignupDetails` type in `types.ts` (camelCase, mapped like `MyPlayer`). `createMyPlayer` comments say 200 and 201.
- `app/src/lib/features/players/my-code.svelte.ts`: new dep `fetchMySignupDetails`; new status `confirm-details`; `signupDetails` state; `confirmDetails()` (POST `{}` through `#create`); `changeDetails()` (status `needs-details`, keeps `signupDetails` for the pre-fill); `load()` without the POST; `reset()` clears the new state; class and status comments rewritten.
- `app/src/lib/features/players/own-code-gate.svelte`: the `confirm-details` branch; the `needs-details` intro (two wordings: pre-filled after Change, empty otherwise) and the form's initial values.
- `app/src/lib/features/players/player-details-form.svelte`: optional `initial` values for the fields.
- `app/src/lib/features/players/signup-details-summary.svelte` (new, only if the gate gets too long): the read-only list, a `<dl>`.
- `app/src/lib/features/players/index.ts`: doc comment and exports.
- `app/src/lib/mocks/store.ts`, `fixtures.ts`, `handlers/open.ts`, `handlers/allauth.ts` (sign-up passes the details to the account), `browser.ts` if a helper is needed: the mock rules in criterion 9. A seeded account with a waiting row (verified, password changed after sign-up) for e2e and the live drive, with made-up details.
- Tests: `services.test.ts`, `my-code.test.ts`, `own-code-gate.svelte.test.ts`, `player-details-form.svelte.test.ts`, the mock store tests (`integration.test.ts` and its neighbours), and e2e (`e2e/auth.spec.ts`, `e2e/profile.spec.ts` or a new `e2e/signup-details.spec.ts`).
- `site/public/privacy/index.html`: criterion 11. No other `site/` file.
- Docs: `app/README.md` ("Your own OPEN code"), `plans/name-from-signup/plan.md` (where it describes the session hold), this plan.

### Order of work (TDD)

1. Regenerate the API schema and types. Fix what `pnpm check` then flags (for example the export's `signup_hold` section in the mock), with tests where behavior changes. Done differently: `main` already had `GET me/signup-details`, `SignupDetailsOut` and the export's `signup_hold` from an earlier sync, so this PR changes no generated file. A sync from backend `origin/main` would also bring in ADR 0097 (three privacy settings removed), which is other work; a sync from the last backend commit before it (`71381e9`) adds only `engine_version` to the ratings status, which this change does not use. The mock fills `signup_hold` from the stored details.
2. Mock store tests first, then the code: sign-up stores the row; taken address stores none and answers the same; verify creates the player (adult "First Last", 13 to 17 "First L." and private settings) and drops the row and session hold; verify after logout (another device) still creates it; verify after a reset or change creates none and keeps the row; `signupDetails` read (verified with row, unverified, no row); POST `{}` confirms the row; POST with profile fields replaces it; POST for an existing player is 200 and drops the row; refusal flag still wins; deletion drops the row; `restore` with old and malformed snapshots.
3. Handlers: `GET me/signup-details` (401 signed out, 200, 404) and the `POST me/player` 200.
4. `services.test.ts` for `fetchMySignupDetails` and the POST's 200. Then the code.
5. `my-code.test.ts`: no POST in `load()`; each transition in criteria 2 to 8; a stale run; reset. Then the code.
6. Gate and form component tests: the read-only details, both buttons, the pre-filled form, keyboard (Tab order, Enter on the buttons), focus after Change lands on the form heading or first field. Then the components. Check 320px width.
7. e2e (mock): sign up, sign out, verify, sign in: the code shows and no form or confirm view; sign up, reset the password, verify, sign in: the confirm view, "These are my details" shows the code; same with Change, edited values show on `/profile`; the unverified fixture (no stored details) still gets the empty form; the age refusal in the form still shows its message and no form. axe passes on the confirm view.
8. Docs, then the Privacy Policy last, after checking backend `PRIVACY_POLICY_VERSION` again.

### Risks

- Riskiest step: step 5. Every gate goes through `load()`; a missed status leaves a page stuck loading. The extra GET adds one round trip for an account with no player, which is rare once the backend creates players on verification.
- Removing the POST from `load()` means an older sign-up held only in the session (before the release) gets the empty form instead of a silent create. Its submit still works: the backend reads the session hold before the body, so the player ends with the details they gave at sign-up. Accepted (owner decision below); it lasts at most one session lifetime after the release.
- An Account that is signed in with an unverified login address (only after an email change) gets the empty form and then `unverified` on submit, where today it got `unverified` straight away. Rare: mandatory verification blocks sign-in before verifying.
- The mock must not leak whether an address is taken: the taken-address answer and session effects stay identical.
- Not doing: a back link from the pre-filled form to the read-only view, a place field in the form, the 30-day sweep in the mock, removing the session hold from the mock.

### Proof

- Criteria 1 to 8: `services.test.ts`, `my-code.test.ts`, `own-code-gate.svelte.test.ts`, `player-details-form.svelte.test.ts`.
- Criterion 9: the mock store and handler tests.
- Criteria 2 to 5 end to end, plus the issue's four tests: e2e in step 7.
- Criterion 10: a grep of the auth screens' copy (none mentions details after verifying), recorded in the PR.
- Criterion 11: `pnpm build` in `site/`, and screenshots or a check of `/privacy/` in black and ivory and with reduced motion.
- Live drive (`PUBLIC_API_MOCK=all pnpm dev`): the happy path (sign up, sign out, open the verify link, sign in: the chip on `/record`, the network panel shows GET me/player 200 and no POST); the reset path (sign up, reset the password from the mail link, verify, sign in: the confirm view at 320px, keyboard only through both buttons; confirm shows the code); Change with edited values; the seeded account with a waiting row; the empty form for the unverified fixture; the age refusal.
- Measured on `origin/main`: none needed. No planned test asserts that two inputs behave alike from real output except the taken-address mock answer, which the store test compares directly.
- Review round 1, finding 1's frozen test after its approved fixture change (`reads > 1` to `reads > 2`, commit `abfd32e`) still fails on the red commit `88885d3`, before the fix. Run in a temporary worktree of `88885d3` with only the rewritten test copied in: `pnpm exec vitest run --project node src/lib/features/players/my-code-create-in-flight.test.ts`. Output: "× a load waits for it, so a player that exists never gets the empty form" with `expected 'confirm-details' to be 'ready'`, and "× refuses a change or a submit, and never hands them the confirm" with `expected undefined to be true` (no `sending`). On that commit the later load reads the details before the create commits and shows the check view for a player that exists, and the 201 is dropped; with the old fixture it showed the empty form instead. Both are finding 1.

### Steps

- [x] Plan approved (owner decisions relayed by the coordinator, 2026-12-05) and committed
- [x] Implementation, tests and gate
- [x] Review, verification and docs (docs done: `app/README.md`, `plans/name-from-signup/plan.md`, the mock store header; criterion 10's grep of the auth screens found no copy about details after verifying)
- [x] Privacy Policy (done by the coordinator in `c6b7c80`, after the backend `PRIVACY_POLICY_VERSION` check)
- [ ] PR open and green

### Decisions

- **Never confirm details the player has not seen (owner, 2026-12-05).** `MyCode.load()` sends no `POST me/player`. When the backend holds details that verification did not use (the password changed first), the app shows them read-only from `GET me/signup-details` with "These are my details" (sends `{}`) and "Change details" (the details form, pre-filled; its submit sends the values). This supersedes the issue's "never sees the details form" for the password-reset path: ADR 0094 requires the player to confirm those details, because they may be a stranger's.
- **Change drops the stored place.** The details form has no place field, and a replacing body that leaves out city and region creates the player without them. The player can add the place in Profile details. Carrying the stored place over would apply details the player said were not theirs.
- **The Privacy Policy changes in this PR (owner, 2026-12-05)**, as Version 10, with the effective date set to the PR date and moved to the merge date before merging. It also takes the three passkey wording gaps from frontend#440.
- **Copy for the check (coordinator, 2026-12-05).** Section "Check your details". Intro: "You gave these details when you signed up. Check that they are yours before we create your player profile. We ask when, for example, your password changed before you confirmed your email. You can't change your name, birth month and year or gender division later." (changed in review round 1, finding 4: the backend also leaves details waiting when the create at verification fails, the password marker stops matching without a change, or the address was verified outside the link, so the intro gives the password change only as an example) A read-only list: Name, Birth month and year, Gender division (Man or Woman), and Where you play only when a city or region is set. Buttons "These are my details" and "Change details". The filled-in form says "Correct anything that isn't yours. You can't change these details later." The empty form says "We need your first and last name, birth month and year and gender to create your player profile." A failed confirm with no field to show it on uses the form's problem line.
- **Focus after Change details goes to the form's first field (Month).** The buttons that had focus are gone. The Section component has no focusable heading, and the field sits in the "Birth month and year" group, which names it.
- **`not-created` is gone.** It meant a create on load refused for its values. Nothing creates on load now, and a confirm refused for its values keeps the check on screen with a problem line, where Change details can fix it.
- **The read-only list stays in the gate**, not a separate `signup-details-summary.svelte`: it is one `<dl>` and two helpers.
- **The mock's password marker is a stamp**, a new counter value each time a password is set, so a reset to the same password still counts as a change, as the backend's `get_session_auth_hash` does with a new salt. The seeded `waiting@example.com` has details stored under stamp 0, which no password set in the mock gets.
- **The e2e spec checks which calls are made, not their bodies.** The mock service worker answers them, so Playwright sees no request body. The unit and service tests check that a confirm sends `{}` and a change sends the five form values.
- **After a reload, an age refusal shows again only on the next send.** Under #205, the load's `POST me/player` with `{}` met the session's refusal, so the refusal showed again after a reload. A load never posts now (criterion 1), and nothing else tells the app about the session's flag, so after a reload the empty form shows, and any details sent get the refusal again. The backend still refuses the whole session. `e2e/profile.spec.ts` checks this.
- **A confirm reads the details again before it sends `{}` (review round 1, finding 2).** Two tabs: tab A shows account X's details to check; in tab B, X signs out and Y, with details waiting too, signs in. Tab A's confirm would send `{}` on Y's session and confirm details nobody saw. `confirmDetails()` now reads `GET me/signup-details` just before the POST and sends only when the answer equals the details on screen. Other details are shown to check, with "Your details changed. Check them again before you confirm." A 404 ends as a load would. A failed read is a failed confirm (review round 2, finding 4): offline or a 5xx keeps the details with a problem line, and a 401, 403, `mfa_required` or `agreements_required` changes the status.
- **The frozen in-flight test's fixture changed once (owner approval relayed by the orchestrator, 2026-12-05).** Only its setup line, `reads > 1` to `reads > 2`, no assertion: the confirm's own re-read is now read 2, and the fake held it back until a commit that could only follow the POST. The test stays frozen; the proof is under Proof.
- **`handlers/allauth.ts` needed only a comment change (review round 1, finding 6).** The sign-up handler already passed the details to `store.signup`, which stores them with the new account; only its description of the hold was out of date.
- **A load during a send waits for the whole send and keeps its outcome (review round 2, finding 5).** Waiting only for the create let the load move the run on, so the confirm or submit dropped its own result (an age refusal, a missing detail, a problem line). `load()` now waits for the send (`#pending`) and keeps its outcome when it is an answer about the details: the code, the age refusal, the empty form for a missing detail, a 422 problem line, or details that changed. After a send that failed (`#failSend`: agreements, two-factor, signed out, unverified, or no answer from the server) it reads again, since the accept or sign-in the load was started for may have lifted it (review round 3, finding 1). After a reset, or a read of the confirm's own, that began after the load was called, it returns: that one decides. A read that began before the load was called does not count, since the load waits for the send first. A confirm that finds no details waiting reads with `#read()`, not `load()`, so it never waits for itself.
- **A failed re-read is a failed confirm (review round 2, finding 4).** Offline or a 5xx keeps the details on screen with a problem line, through `#failSend`; a 401, 403, `mfa_required` or `agreements_required` still changes the status.
