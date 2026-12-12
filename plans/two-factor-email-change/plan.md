# Change the login email with two-factor on

Status: in progress

Issue: frontend#522. Branch `issue-522-two-factor-email-change`. Backend: openpickleball/backend#464, ADR 0105, live since `v0.1.2`.

Risk: high. It is part of signing in. The backend decides when the change is allowed (hard rule 6). The app only stops hiding the form and asks for the right confirmation.

## Goal

A player with two-factor on can change their login email after confirming with a code, a passkey or a recovery code. Today the app shows them a note that says they can't.

## What is true today

- `email-change-form.svelte` shows the note in place of the form when `session.mfaEnrolled` is true, so nothing is ever sent.
- `email-change.svelte.ts` turns `add_email_blocked` into "You can't change your email while two-factor sign-in is on."
- `EmailChangeStore.send` already runs through `withReauth`, which reads the ways to confirm from the backend's 401. With `mfa_reauthenticate` alone it offers a code, and a passkey where the account and the browser have one, and never the password. So no new flow is needed.
- The mock refuses every account with two-factor with a 400 `add_email_blocked`.
- The Privacy Policy and the Terms have no line that says two-factor blocks the change.

## Design

- **The form** is the same for every player. Its copy already says the current address stays the login until the link is opened, that the current address gets a notice, and that we may ask the player to confirm it's them. The note and its Close button go.
- **Confirming.** The prompt opens with the ways the backend's answer lists. After the player confirms, the app sends the same address again. Cancel keeps the form open with the address still typed.
- **A password confirmed just before** does not count for this account. The backend answers the same 401 until the latest confirmation is a two-factor one, so the prompt still opens.
- **A refusal that is left.** `add_email_blocked` gets no words of its own. If it ever comes back, the player sees one plain message under the buttons: "We couldn't change your email. Try again." It never says two-factor is the reason, and never shows allauth's own sentence.
- **The mock** follows the backend's order: the rate limit, a bad address or the player's own address (400), then, for an account with two-factor, a 401 that lists only `mfa_reauthenticate` unless the latest confirmation in this session, still recent, was a two-factor one. A password confirmed after a code does not count. Other accounts are as today.
- **Cancelling a pending change** keeps the rule it has now. Check the backend at `v0.1.2` and match it in the mock.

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
- `app/src/lib/mocks/store.ts`, `mocks/handlers/allauth.ts`.
- Tests: `email-change.test.ts`, `email-change.svelte.test.ts`, `email-change-services.test.ts`, a new mock test, and `e2e/change-email.spec.ts` or a new spec beside it.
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

Filled in by the work.

## Decisions

- 2026-12-12: the project owner approved this plan, the message for a refusal that is left, and updating the five tests above.
