# Change the login email with two-factor on

Status: done

Issue: frontend#522. Branch `issue-522-two-factor-email-change`. Backend: openpickleball/backend#464, ADR 0105, live since `v0.1.2`.

Risk: high. It is part of signing in. The backend decides when the change is allowed (hard rule 6). The app only stops hiding the form and asks for the right confirmation.

## Goal

A player with two-factor on can change their login email after confirming with a code, a passkey or a recovery code. Today the app shows them a note that says they can't.

## What is true today

- `email-change-form.svelte` shows the note in place of the form when `session.mfaEnrolled` is true, so nothing is ever sent.
- `email-change.svelte.ts` turns `add_email_blocked` into "You can't change your email while two-factor sign-in is on."
- `EmailChangeStore.send` already runs through `withReauth`, which reads the ways to confirm from the backend's 401. For an account with two-factor that 401 lists every way the account has: `reauthenticate` (the password) and `mfa_reauthenticate` with its types. Only the two-factor step is enough, so `send` has to leave the password out. `withReauth` has an option for that, `only`, so no new flow is needed.
- The mock refuses every account with two-factor with a 400 `add_email_blocked`.
- The Privacy Policy and the Terms have no line that says two-factor blocks the change.

## Design

- **The form** is the same for every player. Its copy already says the current address stays the login until the link is opened, that the current address gets a notice, and that we may ask the player to confirm it's them. The note and its Close button go.
- **Confirming.** `send` passes `{ only: ['passkey', 'code'] }` to `withReauth`, so the prompt offers a passkey and a code where the backend's answer lists them, and not the password. An account whose answer lists only the password still gets the password. An account whose only two-factor is a passkey, in a browser without passkeys, is asked for a recovery code when the answer lists one, and otherwise sees the prompt's message that this browser can't use a passkey. Cancelling a pending change is not narrowed. After the player confirms, the app sends the same address again. Cancel keeps the form open with the address still typed.
- **A password confirmed just before** does not count for this account. The backend answers the same 401 until the latest confirmation is a two-factor one, so the prompt still opens.
- **A refusal that is left.** `add_email_blocked` gets no words of its own. If it ever comes back, the player sees one plain message under the buttons: "We couldn't change your email. Try again." It never says two-factor is the reason, and never shows allauth's own sentence.
- **Confirming again, for every call** (`reauth.svelte.ts`, shared by every `withReauth` caller):
  - The ways and code types in allauth's 401 are the account's state now, so the prompt offers the code it lists even when this tab still thinks two-factor is off, for example after another tab or device turned it on. The OPEN API's 403 lists nothing of the account, so there this tab's state still decides.
  - A confirmation belongs to the account that made the call. When that account has left by the time the 401 arrives, or between the confirmation and the second call, nothing opens, nothing is sent again, and the caller gets `ReauthCancelled`, as for Cancel. The same player signing out and in again counts as having left.
- **The mock** follows the backend's order: the rate limit, a bad address or the player's own address (400), then, for an account with two-factor, a 401 that lists `reauthenticate` and `mfa_reauthenticate`, unless the latest confirmation in this session, still recent, was a two-factor one. A password confirmed after a code does not count, so the session keeps the method of its latest confirmation. The player's own address includes the one already pending (`duplicate_email`). Other accounts are as today.
- **Cancelling a pending change** keeps the rule it has now. At `v0.1.2` any recent confirmation is enough, the password included, also with two-factor on. An address that is not on the account is a 400 `unknown_email`, which the mock gets wrong today.

## Acceptance criteria

1. With two-factor on, Change email opens the same form as for any player, and no text in the app says two-factor blocks a change.
2. Sending a new address opens the confirmation with a code, and a passkey where there is one, and without the password. After the player confirms, the link is sent and the pending address shows. A recovery code works too.
3. A wrong code says so in the prompt and sends nothing. Cancel sends nothing and keeps the form and the address.
4. With a password confirmed just before, the player is still asked for a two-factor step.
5. A player without two-factor sees what they see today.
6. `add_email_blocked`, as a top-level or a field code, shows the plain message and not a word about two-factor.
7. The mock answers as the backend at `v0.1.2` does, for the change and for cancelling it.
8. The form, the prompt and the pending state have no WCAG 2.1 AA violations at 320px and on a Pixel 7, in both themes, and work with the keyboard alone.

## Files that change

- `app/src/lib/features/players/email-change-form.svelte`, `email-change.svelte.ts`.
- `app/src/lib/features/auth/services.ts`: the comment on `requestEmailChange`.
- `app/src/lib/features/auth/reauth.svelte.ts`, and its note in `auth/index.ts`.
- `app/src/lib/mocks/store.ts`, `mocks/handlers/allauth.ts`.
- `plans/two-factor/plan.md`: a pointer to this plan.
- Tests: `email-change.test.ts`, `email-change-confirm.test.ts`, `reauth-stale-two-factor.test.ts`, `reauth-account-left.test.ts`, `email-change.svelte.test.ts`, `email-change-services.test.ts`, a new mock test, and `e2e/change-email.spec.ts` or a new spec beside it.
- `app/README.md` or `app/AGENTS.md`, only where a line becomes wrong.

## Existing tests that change

These four pin the block this issue removes: the two `add_email_blocked` tests in `email-change.test.ts`, and "says two-factor blocks it" and "shows a note with a link" in `email-change.svelte.test.ts`. So does "refuses an account with two-factor" in `email-change-services.test.ts`.

## Order of work

1. Failing tests for criteria 1 to 7, committed red, with the tests above updated.
2. The mock, then the store and the form.
3. The end-to-end paths, then the full gate and a drive.

## Risks

- A prompt that offered the password would loop: the backend refuses it every time. Criterion 4 covers it.
- The player's address must not be lost or logged while the prompt is open.
- The answer can arrive after a sign-out or after another account signs in. The store already drops it, and that must stay true through the prompt.

## Not in this PR

- The other two-factor settings calls, which the backend's ADR 0105 changed too. If the mock differs from the backend there, report it.

## Proof

- **Red first.** 26 unit and component tests and 9 end-to-end tests failed before the code: the mock answered 400 `add_email_blocked`, the prompt offered the password, and the form was not there.
- **Criteria 1, 5 and 6:** `email-change.svelte.test.ts`, `email-change.test.ts` and the unchanged `e2e/change-email.spec.ts`.
- **Criteria 2, 3 and 4:** `email-change-confirm.test.ts` (which ways the prompt offers, for each kind of account and browser, and a sign-out or another account while it is open) and `e2e/change-email-two-factor.spec.ts`.
- **Criterion 7:** `mocks/email-change-two-factor.test.ts`, written from the backend at `v0.1.2` and allauth 65.22.1. It was not run against a real backend.
- **Criterion 8:** axe on the form, the prompt, a wrong code and the pending state, at 320px and on a Pixel 7, in both themes, and one path with the keyboard alone.
- **Confirming again, for every call:** `reauth-stale-two-factor.test.ts` and `reauth-account-left.test.ts`. 9 of their 13 tests failed before the fix. The other 4 pin what stays the same. No existing test changed. An account that leaves between the confirmation and the second call is covered by unit tests only, since nothing in the browser can be pressed in that moment.
- **Gate:** format, lint, check, 5077 unit and component tests, both builds, `check:build` and 480 end-to-end tests pass.
- **Drive:** the mock build in Chromium on a Pixel 7, at 320px (both by touch) and at 1280x720 (by keyboard), in both themes, with an app, a passkey, both and neither. No page scrolled sideways. At 1280px opening the account menu closes the prompt, so a sign-out with the prompt still open was seen only at the phone widths.
- **Second drive, for the two review findings:** same widths and themes, with the first answer held back. On the code before the fix, the prompt left the code out, and it opened after a sign-out, for another player and for the same player signed in again. On the fixed code the prompt offers the code and it works, and in the three other cases there was one request, no prompt and no link. Changing the password, ending another session, turning off the app and deleting the account work as before. Axe found nothing on the prompt's passkey step, its recovery code step and "This browser can't use a passkey". The form and the prompt can be reached and used with Tab and Enter alone.
- **Still different in the mock:** it counts a confirmation at exactly 300 seconds, where allauth stops just before. It answers `unknown_email` for cancelling a malformed address, where allauth answers `invalid`. `guardMfaChange` still takes a password for two-factor settings changes, where the backend asks for a two-factor step.

## Decisions

- 2026-12-12: the project owner approved this plan, the message for a refusal that is left, and updating the five tests above.
- 2026-12-12: corrected what the backend's 401 lists. The plan said the 401 for adding an address lists only `mfa_reauthenticate`. It lists every way the account has, the password included, and a password gets the same 401 again. Found before any code was written, in the backend's ADR 0105 (Consequences), `lift_add_email_block` in `apps/accounts/receivers.py` and allauth 65.22.1's `get_reauthentication_flows`. Only the two-factor settings views list `mfa_reauthenticate` alone. What the owner approved does not change: a code, a passkey or a recovery code, never just the password.
- 2026-12-12: the mock also answers `unknown_email` for cancelling an address that is not on the account, and `duplicate_email` for asking again for the pending address. allauth's `AddEmailForm.clean_email` looks the address up among all of the account's addresses, the unverified one included, before the two-factor check.
- 2026-12-12: asking again for the pending address shows allauth's own sentence under the field, "This email address is already associated with this account." It is also true when the change was confirmed in another tab. The form is hidden while a change is pending, so a player sees it only when the app doesn't know of the pending change.
- 2026-12-12: the project owner approved one change to a committed test: the accessibility checks in `e2e/change-email-two-factor.spec.ts` wait only for animations that end, since the "Sending" spinner turns behind the prompt until the player answers.
- 2026-12-12: two review findings are fixed here in `reauth.svelte.ts`, which every call that may need a confirmation shares. (1) A code that the backend's 401 listed was dropped when this tab thought two-factor was off, so a passkey was the only way left. (2) A 401 that arrived after a sign-out opened the prompt over the sign-in page or for the next player, whose confirmation repeated the first player's call on their own account. The check counts departures instead of comparing addresses, since the same player can sign out and in again.
