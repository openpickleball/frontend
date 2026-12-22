# Plan: Tell players how to reconnect a provider after a password reset (issue #849)

**Status:** in progress

Risk tier: Medium. It changes words on pages of the auth feature and no auth logic: no request, session or permission changes. It changes text that already exists, and a wrong claim there would mislead a player about how they can sign in. No provider is on in production, so no player sees any of it yet.

This plan was written in an autonomous run. Brad has not reviewed it.

Skills: test-driven-development, invoke. frontend-design and impeccable, not applicable because no layout or style changes. Django and allauth skills, not applicable because the backend does not change.

## Background

Today every reset from an emailed link disconnects every provider account (backend ADR 0151, `disconnect_providers_after_reset` on the backend's `main`, checked 2026-12-22). backend#768 is open, with no pull request. It will keep one provider account in one case: an account with no password, reset in the browser where the player is signed in with that provider. So the words here have to be true before and after it.

## Acceptance criteria

1. With a provider offered, "Password changed" shows the note and names the provider. With two, it names both. With none, or when the read of the providers fails or never answers, it shows nothing new.
2. The note is the same for every account and never claims that an account was connected or removed.
3. "Sign in with your new password." stays the first thing under the heading, and the note about verifying the email stays.
4. The settings page is called "Password and security", as #765 does.
5. Every line about sign-in accounts and a reset is true with the backend as it is now, and stays true once backend#768 ships.

## Words

- `reset-form.svelte`, "Password changed", in place of "Any accounts you connected to sign in with are disconnected...":
  - One: "Do you also sign in with Google? Sign in with your new password first. If Google is no longer connected, you can connect it again in Password and security."
  - Two: "Do you also sign in with Google or Facebook? Sign in with your new password first. If Google or Facebook is no longer connected, you can connect it again in Password and security."
- `reset-form.svelte`, before saving: "It may also disconnect accounts you connected to sign in with. You can connect them again after."
- `set-password.svelte`: "Using the link signs you out on every device, this one too, and may disconnect your sign-in accounts. After that, sign in with your new password. If a sign-in account is no longer connected, you can connect it again here."

## Files that change

- `app/src/lib/features/auth/components/reset-form.svelte`: keep the offered providers' names instead of a yes or no, join them with `Intl.ListFormat('en', { type: 'disjunction' })`, and the words above.
- `app/src/lib/features/auth/components/set-password.svelte`: the words above.
- `app/src/lib/features/auth/components/reset-form-effects.svelte.test.ts`, `set-password.svelte.test.ts`: the tests below.
- `app/e2e/large-text.spec.ts`: the new words on both steps, so the note is on the page when its width is checked.
- `app/AGENTS.md`: the bullet on sign-in with a provider says how to word a reset.
- `plans/provider-sign-in/plan.md`: a pointer here from the parts on the reset page and on setting a password by email.

## Order of work

1. Change the tests and see them fail for the missing words.
2. Change the two components.
3. Change the docs. Set this plan's status to done.
4. Run the gate, then look at the page with the mocks' provider on, and with none.

## Risks

- A name from the backend's config is shown as text, as the provider buttons do. It is never HTML.
- A long note at 200% text on a 320px phone. `large-text.spec.ts` checks it.
- "May" is weaker than what happens today, which is always. It is still true, and it doesn't promise that an account stays connected.

Not done here: which accounts a reset removes (backend#768), and the mocks, which copy the backend as it is now.

## Proof

- Criteria 1, 2 and 4: `reset-form-effects.svelte.test.ts`, the full text for one and two providers, and nothing for none, a failed read and a read that never answers.
- Criterion 3: the same file checks that the note comes after "Sign in with your new password." and that the note about verifying is there.
- Criterion 5: the tests check the exact words before saving and on Set a password. The claim itself was read in the backend.
- Live drive: both steps with the mocks' provider on and off, at 320px, in both themes.
