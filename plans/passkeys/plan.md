# Plan: Add passkeys to the PWA (issue #440)

**Status:** active

Risk tier: High. Auth is a forced High: this adds a sign-in method, a second-factor method and a reauthentication method, changes what "two-factor is on" means in the session store, and adds a post-sign-in offer.

Domain skills:

- superpowers:test-driven-development: invoke.
- django-allauth: invoke, read only, to check the headless WebAuthn request and response shapes against the backend's allauth (65.x) and OPEN's overrides. The backend is not changed.
- chrome-devtools-mcp:a11y-debugging: not applicable because e2e checks axe, focus and keyboard use in Chromium, as the other auth specs do.
- frontend-design, impeccable: not applicable because the screens reuse `Section`, `Item`, `Alert`, `Button`, `TextField`, the dialog and the existing tokens. No new visual direction.
- django, django-ninja-api, django-celery: not applicable because the backend is not touched.

Backend: backend#117 (closed), ADR 0056, `apps/accounts/mfa_views.py`, `apps/accounts/passkeys.py` on backend `origin/main` (3816f15). Read only.

## Goal

A player can add a passkey in Settings, sign in with it alone, use it as the second factor after a password, and confirm it is them with it. Passwords, TOTP and recovery codes keep working exactly as they do. After a sign-in, a player with no passkey is offered one, can say not now, and is never blocked.

## Acceptance criteria

1. **Schema.** `src/lib/api/schema/allauth.json` and `src/lib/api/generated/allauth.d.ts` come from the backend at 3816f15 with the repo's scripts (`pnpm api:pull:allauth` against a local backend, then `pnpm api:gen`). They list `auth/webauthn/login`, `auth/webauthn/authenticate`, `auth/webauthn/reauthenticate` and `account/authenticators/webauthn`, and `AuthenticatorID` is a string. No generated file is edited by hand.
2. **Support check.** Passkey options render only when the browser has `PublicKeyCredential`, `navigator.credentials`, `PublicKeyCredential.parseCreationOptionsFromJSON` and `PublicKeyCredential.parseRequestOptionsFromJSON` (Chrome and Android Chrome 129, Firefox 119, Safari and iOS 18.4). Elsewhere every passkey button, section and offer is hidden, and password, TOTP and recovery code flows are unchanged. The check is one function, `passkeysSupported()`, so tests can stub it.
3. **Settings, Passkeys.** `/profile/two-factor` gets a "Passkeys" section (the `Section` pattern, id `passkeys`) after the Authenticator app section. It says in one or two plain sentences what a passkey is and why OPEN recommends it (the help entry, criterion 10). It lists each passkey from `GET account/authenticators` (type `webauthn`): its name, when it was added and when it was last used (or "Not used yet"), keyed by its string id. Add a passkey: an optional name field (max 100 characters, empty is fine), then `GET account/authenticators/webauthn?passwordless` for creation options, `navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })`, then `POST account/authenticators/webauthn` with `{ name, credential: credential.toJSON() }`. When the answer's `meta.recovery_codes_generated` is true, read `GET account/authenticators/recovery-codes` and show the new codes once with the existing `RecoveryCodes` component, as turning on TOTP does. Rename: `PUT` with `{ id, name }`. Remove: a confirm step, then `DELETE` with `{ authenticators: [id] }`. Every one of these calls goes through `withReauth`, so a 401 asks the player to confirm and then sends the call once more.
4. **Errors as the backend says them.** `incorrect_code` and any other allauth field or form error show the backend's message on the form. 409 `last_mfa_admin` on remove shows the backend's message and keeps the passkey in the list. A 429 lockout shows the existing lockout message with its wait. A player who cancels the browser's passkey sheet (`NotAllowedError`, `AbortError`) sees a short "No passkey was used" message and nothing changes. `InvalidStateError` on add (this authenticator already holds a passkey for OPEN) says so. Any other `DOMException` shows a generic "Your device couldn't use a passkey" message. No credential, challenge, public key or user handle is logged or shown.
5. **Sign in with a passkey.** On `/account/login`, when supported, a "Sign in with a passkey" button comes first, then a divider, then the email and password form as today. It runs `GET auth/webauthn/login`, `navigator.credentials.get({ publicKey: parseRequestOptionsFromJSON(options) })`, then `POST auth/webauthn/login` with `{ credential: credential.toJSON() }`. The answer goes through the same `stateOf` and `applyState` as a password login, so `signed_in`, `pending_verification`, the agreements hold, `next` and `loadAccountState` behave as they do after a password. A wrong or unknown passkey shows `incorrect_code`'s message. A 429 shows the lockout message.
6. **Two-factor stage.** The session store's `MfaType` gains `webauthn`. When the pending `mfa_authenticate` flow's `types` include `webauthn` and passkeys are supported, the code step shows "Use a passkey" first, above the code field, which stays available below it. It runs `GET auth/webauthn/authenticate`, `navigator.credentials.get`, then `POST auth/webauthn/authenticate` with `{ credential }`, and handles 200, 401 and 409 the way `authenticateMfa` does (a timed-out stage sets `mfaTimedOut`). When `types` are only `webauthn` (and recovery codes), the TOTP field is not offered, only what the flow lists.
7. **Reauthentication.** `ReauthMethod` gains `passkey`. `reauthFlowsOf` adds `passkey` when the `mfa_reauthenticate` flow's `types` include `webauthn`, and `requestReauth` drops it when passkeys are not supported (see Decisions). `reauthCodeTypesOf` keeps returning only `totp` and `recovery_codes`, and the code method is offered only when at least one of those is in the flow (a flow with only `webauthn` offers the passkey alone). The prompt shows "Use a passkey" first when offered, with a switch to the password or code. It runs `GET auth/webauthn/reauthenticate`, `navigator.credentials.get`, then `POST auth/webauthn/reauthenticate`, and settles true on 200, as the code step does. The `mfa_required` toast's action (root layout) opens the prompt with the methods the account has (passkey and code as known from `session`), labelled "Confirm it's you".
8. **Two-factor is on with a passkey.** The backend's `has_mfa` counts a passkey (ADR 0056). `session.mfaEnrolled` becomes "the account has TOTP or a passkey". New `session.passkeys` (`number | null`, null while unknown) is kept current by `listAuthenticators`, `loadAccountState`, add and remove. `getTotpSetup` keeps its 200 means `mfaEnrolled = true`, but a 404 sets `mfaEnrolled = false` only when `session.passkeys === 0`. The organizer two-factor prompt, the profile's two-factor status line and `requestReauth`'s code filter read the new meaning. The profile status line says two-factor is on and names the methods (authenticator app, passkeys).
9. **The offer.** After a sign-in in this tab (password, password plus code or passkey at the MFA stage, or the email verification that signs in), once `session.passkeys === 0` is known and passkeys are supported, the root layout shows a non-modal callout above the page content: "Add a passkey", one sentence on why, an "Add a passkey" button that runs the add flow of criterion 3 (with the default name) and a "Not now" button. It never shows while the agreements notice holds the account, never covers or blocks the page, and is not a dialog. "Not now", an added passkey, a sign out, an expiry or another account clears it. The offer lives only in memory (`session.passkeyOffer`): no cookie, `localStorage`, `sessionStorage`, IndexedDB or Cache Storage, so a reload or a new tab does not show it again until the next sign-in. A sign-in with a passkey never sets it. After the add, the callout shows a short success line, or the new recovery codes when the backend made them, then a Done button.
10. **Help.** The Passkeys section's intro (criterion 3) and the offer each say what a passkey is in plain words. There are no help pages on openpb.org (see `plans/help-links/`), so no new help link is added.
11. **Removing the last method.** Removing the last passkey when the account has no TOTP succeeds (the backend also drops the recovery codes), `mfaEnrolled` becomes false and `passkeys` 0, and the player can still sign in with the password. When the backend answers 409 `last_mfa_admin`, its message shows and nothing changes.
12. **Nothing weaker.** No auth, MFA, session, reauthentication or verification check moves to the client or is skipped. No token, credential or secret is stored in browser storage. The 403 `agreements_required` handling from #459 is unchanged: `pnpm test` runs its tests unchanged and green. The service worker never caches the new paths (they are under `/_allauth/`), and `src/pwa/routing.test.ts` pins each new path.
13. **CSP.** No change to `src/csp.ts`: WebAuthn uses no new origin, script or frame. `pnpm check:build` passes on a `PUBLIC_API_MOCK=off` build.
14. **Mocks.** `PUBLIC_API_MOCK=all` serves every new call with the backend's order: session rule and recent reauthentication first, then input. The mock accepts any credential whose `id` it stored on add and whose client data has the challenge it issued and the page's origin, and refuses others with `incorrect_code`. It does not verify signatures (stated in a comment). `last_mfa_admin` is reachable with a made-up fixture account. `fixtures.ts` gains a made-up `passkey@example.com` with no passkey yet. Mock storage key is bumped if the saved shape changes.
15. **Accessibility.** Every new control is reachable and usable by keyboard in a logical order, has a visible focus ring and an accessible name. A status or error after a passkey attempt is announced (the existing alert or `aria-live` pattern). At 320px wide no new screen scrolls sideways and every button is fully visible. Axe finds no WCAG 2.1 AA violation on `/account/login`, `/profile/two-factor` and the page with the offer.
16. **Tests.** Node tests for the services and the support check; browser-mode component tests for each new state (supported and unsupported, cancel, `incorrect_code`, 429, 409 `last_mfa_admin`, the offer's Not now and add); e2e in Chromium with a CDP virtual authenticator (`WebAuthn.enable`, `WebAuthn.addVirtualAuthenticator` with `ctap2`, `internal`, `hasResidentKey`, `hasUserVerification`, `isUserVerified`) on the mocks: add a passkey in Settings, sign out, sign in with the passkey alone; a password plus TOTP account with a passkey is offered the passkey at the two-factor stage; a player without a passkey sees the offer after sign-in, chooses Not now and uses the app; remove the last passkey and sign in with the password. The offer and Settings at 320px, and keyboard only.
17. **Local dev.** `scripts/dev-stack-env.sh` notes, as it does for `FRONTEND_URL`, when the backend `.env` lacks `WEBAUTHN_RP_ID=localhost`, since the backend's default (`openpb.org`) makes local passkeys fail. It never changes an existing `.env`. `README.md` says so in one line.

## Files that change

Paths are under `app/` unless stated.

- `src/lib/api/schema/allauth.json`, `src/lib/api/generated/allauth.d.ts`: regenerated (criterion 1).
- `src/lib/api/errors.ts`: `ReauthMethod` adds `passkey`; `reauthFlowsOf` and `reauthCodeTypesOf` per criterion 7. Tests in `errors.test.ts` or a new `errors-passkey.test.ts`.
- `src/lib/features/auth/webauthn.ts` (new): `passkeysSupported()`, `createPasskeyCredential(options)` and `getPasskeyCredential(options)` wrapping `navigator.credentials` with the platform JSON helpers, and `passkeyErrorMessage(error)` for the `DOMException` names in criterion 4. No custom base64url code.
- `src/lib/features/auth/passkeys.ts` (new): `listPasskeys` (or extend `listAuthenticators` in `two-factor.ts` to return `passkeys: { id, name, createdAt, lastUsedAt }[]`), `addPasskey(name)`, `renamePasskey(id, name)`, `removePasskey(id)`, each through `withReauth`, each keeping `session.passkeys` and `session.mfaEnrolled` current. zod schemas for the bodies the schema leaves loose, as in `two-factor.ts`.
- `src/lib/features/auth/services.ts`: `loginWithPasskey()`, `authenticateWithPasskey()`, `reauthenticateWithPasskey()`; `mfaTypesOf` keeps `webauthn`; `loadAccountState` sets `passkeys` and the new `mfaEnrolled`; the sign-in paths set `session.passkeyOffer` (criterion 9).
- `src/lib/features/auth/session.svelte.ts`: `MfaType` adds `webauthn`; `passkeys`, `passkeyOffer`; both cleared in `apply` when the account changes or leaves.
- `src/lib/features/auth/two-factor.ts`: `getTotpSetup` and `listAuthenticators` per criterion 8.
- `src/lib/features/auth/reauth.svelte.ts`: method order adds `passkey` first; `requestReauth` drops `passkey` when unsupported.
- `src/lib/features/auth/components/`: `passkey-button.svelte` (new, the shared "Use a passkey" button with its busy and error states), `passkey-settings.svelte` (new), `passkey-offer.svelte` (new), `login-form.svelte`, `mfa-code-form.svelte`, `reauth-prompt.svelte`, `two-factor-settings.svelte` or the route page (to place the section), `two-factor-status.svelte` if the status line lives there.
- `src/lib/features/auth/index.ts`: exports.
- `src/routes/+layout.svelte`: mount `PasskeyOffer`; the `mfa_required` toast action per criterion 7.
- `src/routes/profile/two-factor/+page.svelte`: the Passkeys section.
- `src/pwa/routing.test.ts`: pin the new paths.
- Mocks: `src/lib/mocks/store.ts`, `handlers/allauth.ts`, `responses.ts`, `fixtures.ts`, `browser.ts` (storage key, if needed), with node tests for the mock's rules.
- `e2e/passkeys.spec.ts` (new), with a helper for the virtual authenticator in `e2e/helpers.ts`.
- `scripts/dev-stack-env.sh`, `README.md` (criterion 17).
- This plan.

## Order of work

Each step is TDD (a failing test first) and its own signed-off commit.

1. [x] Regenerate the allauth schema and types from the local backend at 3816f15. Gate: `pnpm check` (fix any type fallout from `AuthenticatorID` becoming a string).
2. [x] Errors and support check: `ReauthMethod` `passkey`, `reauthFlowsOf`, `reauthCodeTypesOf`, `webauthn.ts`.
3. [x] Mocks: passkey store, handlers for the four paths, fixture account, node tests.
4. [x] Session and services: `MfaType` `webauthn`, `passkeys`, the new `mfaEnrolled`, the three passkey auth calls, `passkeyOffer`.
5. [x] Settings: `passkeys.ts`, `PasskeySettings`, the section on `/profile/two-factor`, the status line.
6. [x] Login and the two-factor stage: the passkey button first.
7. [x] Reauthentication prompt: the passkey method; the `mfa_required` toast action.
8. [x] The offer in the root layout.
9. [x] e2e with the virtual authenticator, 320px and keyboard, axe.
10. [x] `dev-stack-env.sh` note and README line. Live drive against the local backend with `WEBAUTHN_RP_ID=localhost` set in the environment of the backend process (never by editing the backend's `.env`), in Chromium with a CDP virtual authenticator: add, sign out, sign in with the passkey alone, the MFA stage, reauthentication, remove.

## Risks

- `mfaEnrolled` changing meaning: every reader must still be right. The riskiest step. Grep every reader and cover each with a test.
- A passkey method offered in a browser that cannot use it would strand the player at the two-factor stage. The code field always stays below the passkey button whenever the flow lists a code type.
- Duplicate request on double click: each passkey button is disabled while its attempt runs.
- The reauthentication window: the backend asks for a reauthentication on `GET` creation options even right after a password or passkey sign-in (seen in the live drive), so the 401 must open the prompt, not an error. It does.
- The browser's own passkey sheet cannot be tested in CI; the virtual authenticator stands in for it.

## Proof

- Criterion 1: `pnpm check` after the regeneration; `git diff --stat` shows only the two generated files.
- Criteria 2, 4, 7, 8: node and component tests named for each state.
- Criteria 3, 5, 6, 9, 11, 15, 16: `e2e/passkeys.spec.ts` on the mocks.
- Criterion 12: the agreements tests unchanged and green; `src/pwa/routing.test.ts`.
- Criterion 13: `pnpm build` with `PUBLIC_API_MOCK=off`, then `pnpm check:build`.
- Live drive: the add, passkey-only sign-in, MFA stage and remove against the real local backend.

## Decisions

- **Platform JSON helpers only (2026-12-05).** `parseCreationOptionsFromJSON`, `parseRequestOptionsFromJSON` and `toJSON` ship in every current engine (Safari and iOS since 18.4). A browser without them is treated as having no WebAuthn: the passkey options are hidden and the password still works. No custom base64url codec, so the credential the backend checks is always the browser's own JSON.
- **The offer lives in memory only.** No browser storage, so the Privacy Policy's "Cookies and browser storage" section is unchanged. It comes back on the next sign-in, as the issue asks.
- **The help entry is in-page text.** There are no help pages yet (`plans/help-links/`).
- **No change to the Privacy Policy.** It already describes passkeys: the name, credential id and public key OPEN keeps, the one-time challenge in the session, and the removal rules. Nothing new is stored in the browser.
- **The support check lives in the auth feature (2026-12-05).** `reauthFlowsOf` is in `src/lib/api/`, which may not import `features/auth` (the layer rules). So it reads only the flow, and `requestReauth` drops `passkey` in a browser without passkeys, keeping the code or the password.
- **The offer after sign-in (2026-12-05).** `login` and the two-factor step (`authenticateMfa`, `authenticateWithPasskey`) set `session.passkeyOffer` on `signed_in`. Verifying an email never signs anyone in on this backend (`verifyEmail` answers 401, or 200 for a login address change in a session already signed in), so no verification sets it; the sign-in after the link does.
- **`session.totp` (2026-12-05).** The status line names the methods, so the session keeps whether the account has an authenticator app next to `passkeys`. Both come from the same reads as `mfaEnrolled` (`setMfaMethods`). `deactivateTotp` leaves two-factor on while `passkeys` is above 0, and treats unknown as none, as before.
- **A code step also offers the passkey (2026-12-05).** OPEN's 403 `reauthentication_required` and the `mfa_required` toast ask for a code, and organizer step-ups narrow to `only: ['code']`. The backend counts a passkey reauthentication as two-factor (it records the method `mfa`), so `requestReauth` adds `passkey` to a code step for an account `session.passkeys` says has one, where the browser can use it. It also drops `totp` from the code types when `session.totp` is false, so an account with only passkeys is asked for a recovery code, and the prompt starts on the first code type it takes.
- **The `mfa_required` toast (2026-12-05).** Its action is labelled "Confirm it's you", and its text says "Confirm with your passkey or a code." for an account with a passkey. The login form's keyboard test now tabs from the email notice to the passkey button, then to Email.
- **Live drive (2026-12-05).** Against the local backend at 3816f15 with `WEBAUTHN_RP_ID=localhost`: the offer's add, the rename and the remove each opened the prompt, on the passkey when the account had one. A passkey added with no name comes back named "Master key" (allauth's default), and the list shows that name. Nothing in the app depends on an empty name.
