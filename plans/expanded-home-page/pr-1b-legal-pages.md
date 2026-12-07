# Plan: Bring the Privacy Policy and Terms in line with the live app (issue #503)

Step PR 1b of `plans/expanded-home-page/plan.md`.

Risk tier: Medium. Only two static HTML pages change, with no code. But the text makes legal promises to players, it goes live on openpb.org when merged, no automated test covers it, and it changes text that is already live.

Domain skills: humanizer, invoke on every new or changed sentence before it is final. chrome-devtools-mcp, invoke for the live drive (both themes, 320 and 1440 wide, links). impeccable and frontend-design, not applicable because the layout does not change. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because the change is static HTML only.

## Acceptance criteria

From #503:

1. Each "not open yet", "applies once" and "will be at app.openpb.org" line in `site/public/privacy/index.html` and `site/public/terms/index.html` is checked against the app and the backend's `docs/privacy/personal-data-inventory.md`, and changed only where the app now does it.
2. "Deleting your account" describes the button in the app.
3. Partner apps stay worded as future: no partner app sends results yet.
4. Both pages get a new version and effective date, as `plans/legal-pages/` describes.
5. The Privacy Policy's "test ratings" wording matches the app, which labels ratings "Demonstration". The export path matches where the app puts it now.
6. Whichever of this PR and #497 merges first sets the status of `plans/expanded-home-page/plan.md` to `active`. Already done by #497 (PR #507): the status is `active` on `main` at 1d6e9b64.
7. No change to what OPEN collects, who sees it or how long it is kept, unless the inventory already says so.
8. `pnpm build` in `site/` passes, checked in both themes.

Added by this plan:

9. No line on either page says accounts or the app are still to come: `grep -niE "once (the |player )?(accounts|app|button)|will be at|not open|applies once|not built|test rating|Profile, then|Once the app is out|This part applies today|will run the servers|will send account email|so will the OPEN app|Rankings page"` over both pages finds nothing.
10. No em dashes, no emojis, and no new "OPEN rating" claim that one is live.

## Facts checked (December 7, 2026)

The pages were checked against the app and the backend for the lines this plan changes, not against every inventory row. Against frontend `main` at 1d6e9b64 and backend `main` at 4aac28a:

- **Delete button.** `app/src/routes/settings/+page.svelte`: Settings, section "Your data", row "Delete your account". The dialog (`app/src/lib/features/auth/components/delete-account-dialog.svelte`) says what goes and what stays, asks the player to type `delete`, then deletes through `withReauth`, which may ask the player to confirm it's them. If the account must have two-factor sign-in and has none, it sends the player to set it up. A staff account can't be deleted there and is told to email info@openpb.org. Backend: `DELETE` in `apps/accounts/api.py` calls `apps/accounts/deletion.py` `delete_account`. Staff can also delete an account through the admin (`apps/accounts/admin.py`), so "email us and we will delete it" stays true.
- **Export path.** Settings, section "Your data", row "Copy of your data" (`/profile/data`). Profile no longer holds it.
- **Sessions, two-factor and passkeys.** Settings, row "Password and security" ("Password, two-factor and signed-in devices").
- **Ratings.** The app labels every rating "Demonstration" (`ratings-card.svelte`, `rating-history.svelte`, `rankings-page.svelte` and others). No OPEN rating is published.
- **Partner apps.** The backend can register partner apps, but no partner app sends results today.
- **Backend agreement versions.** `config/settings.py`: `TERMS_OF_SERVICE_VERSION` 3, `PRIVACY_POLICY_VERSION` 10. A new page version needs the matching backend setting in the same release (backend ADR 0026, ADR 0082). That is a separate backend PR after this merges, as for Versions 9 and 10.

## Files that change

- `site/public/privacy/index.html`: the changes in "Privacy Policy" below.
- `site/public/terms/index.html`: the changes in "Terms of Service" below.
- `plans/legal-pages/plan.md`: a Decision for Privacy Policy Version 11 and Terms Version 4. It notes that criterion 5's "note that player accounts are not open yet" no longer applies.
- `plans/expanded-home-page/plan.md`: tick the PR 1b step.
- `plans/expanded-home-page/pr-1b-legal-pages.md`: this plan.

No change to `site/src/input.css`, `site/AGENTS.md` or any other page. `site/AGENTS.md` already says each legal page shows a version and effective date, and nothing it says becomes false.

## Privacy Policy

Only these changes. Everything else stays word for word.

1. Version line: `Version 11 · Effective December 7, 2026`. The effective date is the release date (owner's decision for Version 9): the PR sets the date it opens, and the reviewer sets it to the merge date before merging.
2. Remove the whole `role="note"` box ("Player accounts are not open yet...").
3. "Who we are": "the OPEN app, which will be at app.openpb.org" becomes "the OPEN app at app.openpb.org".
4. "This website, openpb.org": remove "This part applies today." It only set the website apart from the parts that did not apply yet.
5. Remove each `<p>This applies once player accounts open.</p>` (Player accounts, Ages, How long we keep it, Your choices) and `<p>This applies once the app opens at app.openpb.org.</p>` (In the OPEN app).
6. "Who can see what" and "Getting a copy of your data": remove the opening sentence "This applies once player accounts open." and keep the rest of each paragraph.
7. The "Test ratings." item under "What OPEN records" becomes: "Demonstration ratings. OPEN calculates ratings from matches. It keeps your current ratings and a history of each change, marked as demonstration ratings. With each rating it keeps how many matches you played in that format and when you last played. No OPEN rating is published yet."
8. Stats: "the average current test rating of your partners and of your opponents" becomes "the average current rating of your partners and of your opponents".
9. The rating engine's working copy: "To calculate test ratings" becomes "To calculate demonstration ratings".
10. Ratings under "Who can see what": "OPEN's test ratings follow these rules" becomes "OPEN's demonstration ratings follow these rules".
11. Rankings: "Every rating there is one of OPEN's test ratings, and the app marks each rating and rank as a demonstration" becomes "Every rating there is one of OPEN's demonstration ratings, and the app marks each rating and rank as a demonstration".
12. Partner apps: the paragraph becomes: "Approved partner apps, such as club or tournament software, will be able to send in match results for an organizer that has allowed them to. No partner app sends results yet. We don't share player data with partners today. We will update this policy before we do. We will never share the identity or rating of a player aged 13 to 17 with a partner."
13. Deleting your account, first item, becomes: "You can delete your account in the app. Go to Settings, then Delete your account, type the word delete and press Delete account. The app may then ask you to confirm it's you, with your password, a two-factor code or a passkey. If OPEN requires two-factor sign-in for your account, you need to set it up first. A staff account can't be deleted in the app. You can also email info@openpb.org (as a `mailto:` link) and we will delete your account for you."
14. Getting a copy of your data: "In the app, go to Profile, then Copy of your data" becomes "In the app, go to Settings, then Copy of your data".
15. What the copy holds: "your test ratings and their history" becomes "your demonstration ratings and their history".
16. Your choices: "Once the app is out, you can see and end your sessions, and add two-factor sign-in or passkeys, in your account settings." becomes "In the app, under Settings, then Password and security, you can see and end your sessions, and add two-factor sign-in or passkeys."

17. Services we use: "DigitalOcean will run the servers and the database behind player accounts." becomes "DigitalOcean runs the servers and the database behind player accounts." It runs them today.
18. Services we use: "Resend will send account email." becomes "Resend sends account email." It sends account email today.
19. Keeping your data safe: "openpb.org uses HTTPS, and so will the OPEN app." becomes "openpb.org and the OPEN app use HTTPS." The app is live on HTTPS.
20. Cookies and browser storage, On openpb.org: remove "This part applies today.", for the same reason as item 4.
21. Cookies and browser storage, In the OPEN app: "An OPEN app installed on a phone sends the same session and device marker as tokens in its requests, instead of cookies." becomes "OPEN has no app in an app store yet. When it does, that app will send the same session and device marker as tokens in its requests, instead of cookies." No native app exists, and the installed web app uses the cookies. The Sign-in alerts paragraph ("whether it was a web browser or the OPEN app", "reinstalling the app counts as a new device") stays as it is.
22. Rankings under "Who can see what": "on the Rankings page in the app" becomes "on the Players page in the app". `app/src/routes/rankings/+page.ts` redirects to `/players`, where rankings now live.

## Terms of Service

1. Version line: `Version 4 · Effective December 7, 2026`, with the same date rule.
2. Remove the whole `role="note"` box.
3. "What OPEN is": "the OPEN app, which will be at app.openpb.org" becomes "the OPEN app at app.openpb.org".
4. Remove each `<p>This applies once player accounts open.</p>` (Who can use OPEN, Your account, Matches, Your information, Ending your use).
5. Ending your use, delete item, becomes: "You can delete your account in the app, under Settings, or email info@openpb.org (as a `mailto:` link) and we will delete it for you. Your matches stay in the Ledger, and your player is shown as "Deleted player" in OPEN's records and as "Private player" to other players. The Privacy Policy (link `/privacy/`) explains what stays."

Ratings ("No OPEN rating is published yet. Once ratings are published, ...") stays: it is true today.

## Order of work

1. Edit `site/public/privacy/index.html` (Privacy Policy 1 to 22).
2. Edit `site/public/terms/index.html` (Terms 1 to 5).
3. Run humanizer on the changed sentences. A wording change it suggests must keep the facts above, and is recorded under Decisions here.
4. Add the Decision to `plans/legal-pages/plan.md`, and tick PR 1b in `plans/expanded-home-page/plan.md`.
5. `pnpm build` in `site/`, the greps in Proof, then the live drive.

## Risks

- **Over-reach.** Removing "applies once" could turn a future promise into a present claim. Each section was read: Player accounts, Who can see what, Ages, How long we keep it, Deleting your account, Getting a copy of your data, Your choices and In the OPEN app describe what the backend and app do today (inventory and the checks above). Partner apps is the one section that is still future, so it is reworded as future (Privacy 12).
- **Re-acceptance.** A new version number, once the backend setting matches it, asks every account to accept again (ADR 0082). The PR says so and names the follow-up backend PR. Until that backend PR ships, signed-in players have accepted Version 10 and Terms Version 3, as after earlier versions.
- **The effective date.** It is the date the PR opens. The reviewer sets the merge date before merging.
- **Not legal advice.** The PR asks for a human read of both pages before merge.

What this plan doesn't do: no change to what OPEN collects, who sees it or how long it is kept. No new section. "Change your details in your profile" and the Cookies section stay as they are.

## Proof

- Criteria 1, 3, 5 and 9: the grep in criterion 9 over both pages. On `main` at 1d6e9b64, `grep -ciE` with the original pattern counted 21 lines in the Privacy Policy and 9 in the Terms, and the widened pattern (review round) counts 27 and 9 there. At 459833d4 the widened pattern still found 5 lines in the Privacy Policy and none in the Terms. After the fixes it finds none on either page. `grep -n "Partner apps" -A4 site/public/privacy/index.html` shows the future wording.
- Criterion 2: the Deleting your account item names Settings, Delete your account, typing delete and the confirm step.
- Criterion 4: `grep -n "Version" site/public/{privacy,terms}/index.html` shows Version 11 and Version 4 with December 7, 2026.
- Criterion 7: `git diff` touches only the lines listed above. A reviewer reads the diff for any change to what is collected, who sees it or how long it is kept.
- Criteria 8 and 10: `pnpm build` in `site/`. `grep -nP '\x{2014}'` over both pages finds nothing. `grep -n "OPEN rating"` hits read by hand.
- Live drive (Medium, drive the changed path): serve `site/public/` (the `site` entry, port 4173), open `/privacy/` and `/terms/` at 320 and 1440 wide in black and ivory. Screenshots of the top of each page (version line, no note box), and of the Deleting your account and Partner apps parts. Every link in the changed lines works: `mailto:info@openpb.org`, `/privacy/` from the Terms. `scrollWidth` never exceeds the window. `/` still loads and links to both pages.

## Decisions

- The review round added Privacy items 17 to 22 and changed items 12 and 13 (source: review finders, confirmed against the code). Items 17 to 20 are future wording the first grep missed, so criterion 9's pattern now covers them. Item 21: there is no app in an app store. Item 22: rankings moved into Players. Item 12: an organizer, not a club, allows a partner app (backend `OrganizerApplicationGrant`). Item 13: the identity check comes after the player types delete and presses Delete account (`delete-account-dialog.svelte` calls `withReauth` only then).
- Humanizer suggested no wording change. Every changed sentence uses the wording above.
