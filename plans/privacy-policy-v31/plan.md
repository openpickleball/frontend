# Plan: Privacy Policy version 31 (issue #778)

**Status:** active

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging. This is an autonomous run: Brad asked for the draft, and the run doesn't stop for plan approval.

Domain skills: chrome-devtools-mcp, invoke for the live drive. humanizer, not applicable because the text is fixed below and follows the wording collected on the issue. impeccable and frontend-design, not applicable because no token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

Name Google in the policy, so that sign-in with Google (#766) can be turned on after this version is published. The backend keeps `GOOGLE_LOGIN_ENABLED` off until then (its `docs/social-login.md`).

## Sign-off

**Brad has not signed off on this wording.** It is a draft for them to read.

## Acceptance criteria

1. The page has a part, "Signing in with Google", that says what Google will learn, what OPEN will get and store, who will see it and how long OPEN will keep it.
2. Every other line that sign-in with Google would make false or incomplete is changed (items 3 to 15 under The text).
3. Each new statement is true on the day the page is published, with Google still off, and stays true once Google is on. So the text says "once sign-in with Google is turned on" and "will", as the page does for other things that aren't on yet.
4. Each statement matches backend `main` and frontend `main`.
5. The page shows "Version 31 · Effective January 30, 2027". The Terms page is unchanged, at version 9.
6. Facebook is not named, and nothing under Not done changes. Nothing else on the page changes.
7. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.
8. `plans/legal-pages/plan.md` records the version.

## Sources

Checked on 2026-12-25 against backend `main` at e306aac9 and frontend `main` at 1ff25df0. openpb.org shows 30 and 9. Backend `main` asks for 30 and 9. The backend's v0.2.0 tag asks for 20 and 6 by default.

- The wording: the #778 comment of 2026-12-24 21:11 UTC (https://github.com/openpickleball/frontend/issues/778#issuecomment-8046479601).
- What OPEN gets, stores and deletes: the backend's `docs/privacy/personal-data-inventory.md` (the `socialaccount.SocialAccount` row), ADR 0151, `docs/social-login.md`, `apps/accounts/social_adapter.py`, `apps/accounts/deletion.py`, `apps/exports/builder.py` (`_connected_providers`).
- What the app asks and shows: `app/src/lib/features/auth/components/finish-signup.svelte`, `provider-buttons.svelte`, `plans/google-sign-in/plan.md`.

The Terms need no change: they never say how a player signs in. No cookie, storage name or third-party script is added, so Cookies and browser storage doesn't change.

### Where the text differs from what was collected

- **Tense.** The collected text says "You can use a Google account". Google is off, and can only be turned on after this is published, so the text is a condition with "will".
- **Added: no confirmation email** when Google has verified the address and the player keeps it. The page says elsewhere that a player confirms their address (ADR 0151).
- **Added: the audit record** keeps that the player signed up with, connected or disconnected Google, also after the account is deleted, and never the ID or the address.
- **Added: Ages, the account with no player profile.** The page says that it has a password hash. An account made with Google has none.
- **Added: What the copy leaves out.** The export has the ID and when it was connected, not the last sign-in with it.
- **Added: a player with no password.** Deleting your account and Getting a copy of your data say that the app may ask for a password, a two-factor code or a passkey. An account made with Google may have none of these, and a sign-in with Google doesn't count as a confirmation, so the app asks the player to set a password first (`NO_WAY_TO_CONFIRM`).
- **Added: an unfinished sign-up or sign-in** holds the ID too, and stays in the session when the player leaves. The app's age check (`SignupAgeCheckView` in the backend's `apps/accounts/headless_views.py`) refuses a signup without ending the waiting login, so the session of a refused player keeps it as well. The inventory says that it ends then. If the backend changes that before Google is on, take the words on age out of both places.
- **Added: disconnecting needs a password** when Google is the only connected account and the player has no password (`lastWay` in `connected-accounts.svelte`).
- **Added: the player profile is made right away** when Google verified the address (ADR 0151).
- **Added: staff** whose role needs it can see the audit record (`apps/audit/admin.py`). They can't see the ID: the admin for connected accounts is unregistered.

## The text

`[x](y)` is a link, and `**x**` is `<strong>`. The Google link opens in a new tab, with the same markup as the other outside links.

**1. Version line.** Old: "Version 30 · Effective January 23, 2027". New:

> Version 31 · Effective January 30, 2027

**2. Player accounts, a new `h3` with the id `google-sign-in`, after the list under "Two-factor sign-in and passkeys" and before "Sign-in alerts".** New:

> **Signing in with Google**
>
> Once sign-in with Google is turned on, you will be able to use a Google account to create your OPEN account or to sign in. You won't have to: an email address and a password will still work.
>
> - **What Google will learn:** that you sign in to OPEN, and when. If you press "Continue with Google", or connect Google in Password and security, your browser will open Google's own page. [Google's privacy policy](https://policies.google.com/privacy) covers what happens there. The button itself will load nothing from Google.
> - **What OPEN will get from Google:** the ID of your Google account, its email address, and whether Google has verified that address. OPEN will never ask Google for your name or your picture.
> - **What OPEN will store:** that ID, when you connected the account, and when you last signed in with it. If you sign up with Google, OPEN will suggest its email address, which you can change, and will store the address you sign up with. If Google has verified that address, OPEN won't email you to confirm it. OPEN will keep no key to your Google account.
> - **If you don't finish:** while a sign-up or sign-in with Google isn't finished, your sign-in session will hold the ID, the email address and whether Google has verified it, until you finish in that browser, log out, or that session ends. This is also true if you leave the page, or if we refuse a signup because of age.
> - **Who will see it:** you will see in the app that Google is connected. Other players won't. Staff whose role needs it will be able to see in the audit record that you signed up with, connected or disconnected Google.
> - **How long:** until you disconnect Google in Password and security, or delete your OPEN account. A password reset will usually disconnect it too. The one exception is a player with no password who opens the reset link in the browser where they are signed in with Google. A session you signed in to with Google will also hold the ID until that session ends. The audit record will keep that you signed up with, connected or disconnected Google, and when, even after you delete your account. It will never hold the ID or the address.
> - **If you have no password:** the app may ask you to set one, or to use a two-factor code or a passkey, before it deletes your account or makes a copy of your data. That is how it will check that it's you. If Google is the only account you connected, you will also need a password before you can disconnect it.

**3. What you give us, Email address.** After "such as the message that confirms your address.", new:

> If you sign up with Google, once that is turned on, you will sign in with Google, and we will use the address for account email.

**4. What you give us, Password.** After "never the password itself.", new:

> If you sign up with Google, once that is turned on, you will have no password until you set one.

**5. Services we use, a new paragraph after the one on Pwned Passwords.** New:

> Google is not on the list either. Once sign-in with Google is turned on, and if you choose to use it, Google will handle that under its own privacy policy, not for us. See [Signing in with Google](#google-sign-in) above.

**6. Ages, second item.** Old: "Signup asks for your email address and password first, then your birth month and year." New:

> Signup asks for your email address and password first, then your birth month and year. If you sign up with Google, once that is turned on, it will ask for no password.

Also, after "It stays if you log out, and lasts until the session ends.", new:

> If you started with Google, the session will also still hold what Google sent, until you log out or it ends (see [Signing in with Google](#google-sign-in) above).

**7. Ages, third item.** Old: "Your account, with its email address and password hash, already exists at that point." New:

> Your account, with its email address, any password hash and any connected Google account, already exists at that point.

**8. How long we keep it, a new item after the one that starts "Signup details waiting for your player profile".** New:

> Once sign-in with Google is turned on, the ID of a connected Google account will be deleted when you disconnect it or delete your account, and usually when you reset your password (see [Signing in with Google](#google-sign-in) above).

**9. Deleting your account, What goes.** Old: "your email addresses, password, sessions, two-factor methods and passkeys," New:

> your email addresses, password, sessions, two-factor methods and passkeys, any Google account you connected to sign in with,

**10. Getting a copy of your data, first paragraph.** Old: "OPEN then emails a link to the address you sign in with." New:

> OPEN then emails a link to your account's email address.

**11. Getting a copy of your data, What it holds.** Old: "which two-factor methods and passkeys you have and their dates," New:

> which two-factor methods and passkeys you have and their dates, any Google account you connected, with its ID and when you connected it,

**12. Getting a copy of your data, What it leaves out.** Old: "your two-factor secrets and recovery codes, session keys," New:

> your two-factor secrets and recovery codes, session keys, when you last signed in with a connected Google account,

**13. Your choices.** After "you can see and end your sessions, and add two-factor sign-in or passkeys.", new:

> Once sign-in with Google is turned on, you will also be able to connect or disconnect Google there.

**14. What OPEN records, the item that starts "Your signup details, kept with your account".** After "When you confirm your email, OPEN uses them to create your player profile, on any device.", new:

> If you sign up with Google, once that is turned on, and don't need to confirm your email, OPEN will create it right away.

**15. What OPEN records, the item that starts "Your sign-in session."** After "it holds a one-time challenge.", new:

> For what it will hold if you use Google, see [Signing in with Google](#google-sign-in) below.

## Files that change

- `site/public/privacy/index.html`: the text above.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 31" line after version 30.
- `plans/privacy-policy-v31/plan.md`: this plan.

## Order of work

1. The wording, in one commit: "Write Privacy Policy version 31". Lines wrap at about 120 characters, as in the file.
2. The version line in `plans/legal-pages/plan.md`, in one commit: "Record Privacy Policy version 31". It says what version 31 covers, that the Terms stay at version 9, where the text and sources are, that Brad has not signed off yet, and what has to come first (Merge order).

## Merge order

`open-sites` deploys each push to frontend `main`: the live app has `deploy_on_push` on (read on 2026-12-25, and its last deployments were caused by pushes). So the merge publishes this page at once, although `site/AGENTS.md` and `CLAUDE.md` say that somebody has to deploy it.

1. The steward signs off on the wording.
2. It is January 2, 2027 or later. Version 30 was published on December 25, 2026, and at most one new version is published a week.
3. The backend's `PRIVACY_POLICY_VERSION` default moves from 30 to 31, and that release is in production. The Terms stay at 9.
4. This merges right after that release, because until then players are asked to accept a version they can't read. Check that openpb.org shows 31, and deploy `open-sites` by hand if it doesn't: the backend's `.do/sites.yaml` still describes a source that never deploys on push.
5. "Agreement versions" is run by hand on backend `main`.
6. Only then can `GOOGLE_LOGIN_ENABLED` be turned on in production, once the app release with the button is out too.

## Risks

- A false public promise is the main one, so each line is checked against its source.
- **The date.** Version 30 takes effect on January 23, 2027, so January 30, 2027 is the earliest date by the rule that versions 28 to 30 used, one week apart. If this is published after January 30, 2027, change the date first.
- The policy promises an email before a change that matters to a player takes effect, and nothing sends one. The steward confirms at sign-off that OPEN has no real players, or emails them first.

## Not done

- Sign-in with Facebook (#767, collected on 2026-12-25). It is parked, and stays off until a published version names it.
- The reset wording (backend#711) and the "pilot rating" words (#911). Both wait for the pilot.
- "No file has been made yet", until the first evaluation export.
- The other "Once ..." text whose features are merged: the player card, pictures of other stats, and pictures from the recaps. It stays true.
- The optional sentence on who sees which clubs allow an organizer (#895).
- Changing the Google text to the present, once Google is on.

## Proof

- Criteria 1, 2, 5 and 6: `git diff origin/main -- site/public` against The text, and nothing in it but these changes.
- Criteria 3 and 4: each statement against its source.
- Criterion 7: `grep -nP '\x{2014}'` on the added lines finds nothing.
- A script that parses the page finds balanced tags, no duplicate id, and no in-page link without a target.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/` on port 4278, open `/privacy/` at 320 and 1280 wide, in black and ivory, with reduced motion, and at 320 with the root font size at 200%. Nothing scrolls sideways. Every link to `#google-sign-in` lands on the new part, and `/privacy/#deleting-your-account` and `/privacy/#cookies` still land on theirs.
