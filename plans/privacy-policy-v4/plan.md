# Plan: Describe the remaining personal data in the Privacy Policy (issue #314)

**Status:** done

Risk tier: Medium. Static HTML only, no code, but the page makes legal promises to players, changes live text, and merging deploys to openpb.org. The owner reviews the wording before merging.

Domain skills: humanizer: invoke, for every new or rewritten sentence. chrome-devtools-mcp:a11y-debugging: invoke during the live drive, because the page gains headings and lists. frontend-design, impeccable: not applicable because no styles or layout change. Backend and framework skills (django, allauth, Svelte): not applicable because nothing outside `site/public/privacy/` and this plan changes.

## Goal

The Privacy Policy describes the items #266 left out, checked against the backend's `docs/privacy/personal-data-inventory.md` and ADRs 0009, 0026, 0034, 0036, 0037, 0041, 0047, 0049, 0051, 0052, 0054, 0055, 0057, 0059, 0062 and 0064 at backend origin/main `f8669b7`, and the app as built (frontend #344 data export, #351 organizer reports).

## Decisions

- Project owner, on the issue and in the run brief, data export: describe the real download from #344 (Profile > Copy of your data, the emailed link to `/account/export/{key}`, signed-in only) with no "email us" fallback. Known conflict: the app is not deployed (frontend#22), and the site rule is "only say what is true today". The text is written as the owner asked. The PR puts the conflict first, with the alternative wording that keeps the fallback, for the owner to choose before merging.
- Organizer reports match #351 word for word: "The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified." Five fixed reasons, no free text, nothing kept on the device.
- The email logo (ADR 0044) is left out. The logo is not built (backend#306 is open: no `<img>` in `templates/emails/`, no `BACKEND_URL` in settings). ADR 0044's Consequences say a logo request puts the reader's IP address and the time in the access logs, while ADR 0009 says logs hold no personal data. That is a real conflict, so it goes to backend#306 as a comment and to the PR as an open question.
- Logs and error reports: the policy states ADR 0009's commitment (kept 30 days, built to leave personal data out), as v3 did for backups. #65 and #66 are open.
- Verification requests: since backend #372 (ADR 0064) the request is a form (website, event links, platform, counts, clubs, three promises, a note of at most 1000 characters). The old free-text statement stays only on old closed requests. The policy describes the form, and the deletion item says the request's text and links are blanked, not "statements".
- Possible duplicate holds: who vouches depends on the match and on an organizer's trial (ADR 0034, ADR 0064), so the policy says "the people who can vouch for each match", not a list.
- Version: "Version 4 · Effective November 28, 2026". If the PR merges later, the reviewer updates the date. Backend `PRIVACY_POLICY_VERSION` is 3 (`config/settings.py:1358`); a comment on backend#237 says it must move to 4 when this merges.
- Humanizer pass on every new sentence: no change kept. It found no AI patterns beyond a few passives ("is deleted", "are blanked"). Making them active would name who does the deleting, which the sources don't always say, so the text is as written above.
- Review round 1, 2026-11-28: fixed export reauth (password or code only in the app), the seven privacy settings (name format), the agreement re-acceptance sentence (#237 not built), the email list (all admin notices, the policy-change email), report audit record, invite deletion wording, engine copy contents, flags wording, invite address at Resend, and two now-false lines on the same page (home club, 'the copy of your data we send you').
- Review round 2, 2026-11-28: (1) the invite address is seen through OPEN only by the person invited, and Resend keeps a copy staff can see; (2) the two-factor removal notice is about anyone who acts for the organizer or club, not only another admin; (3) players aged 13 to 17 can't switch to the full last name before 18; (4) the engine copy also lists processed matches and the self-reported match history, by OPEN Code; (5) home club is emptied when a profile is cleared at deletion; (6) the flags example is only many matches sent in at once; (7) a "Home club" item in "Who can see what". The Order of work now holds the page text as it stands, and acceptance criterion 2 no longer promises a record per new version (backend#237).
- Verifier round 1, 2026-11-28: the app keeps an organizer report answer in memory for the whole visit, until a reload (`app/src/lib/features/organizer-reports/state.svelte.ts`), not only while the report page is open. The report item now says "only until you reload or close it".
- Verifier round 2, 2026-11-28: (1) the export asks you to confirm it's you only without a recent reauthentication (`reauth.svelte.ts`), so the page says the app "may first ask"; (2) the notice about being removed, or no longer an admin, goes only when someone else did it (`apps/clubs/notices.py` skips the actor); (3) a cleared profile also loses its first and last name (inventory `players.Player.first_name` and `last_name`), so the deletion item lists them.
- Verifier round 3, 2026-11-28: the verification form asks for public event listings, past or upcoming (`apps/clubs/schemas.py`, ADR 0064), not only past events, so the request item says "links to its public event listings, past or upcoming".
- Also fixed (same page, now false since ADR 0062): "You can change your display name later." The player can't type a display name. From 18 they can switch between "First Last" and "First L.".

## Acceptance criteria

1. Data export: Profile > Copy of your data, reauthentication first, an emailed link to a signed-in page, 24 hours, works once, deleted on download, a new request replaces the old one, three requests a day, encrypted while stored, what it holds and leaves out. "A button to download it is not built yet" is gone.
2. Agreement records: one per agreement, version and time, who sees them, deleted at account deletion. Re-acceptance of a new version is backend#237, not built, so the page says nothing about it.
3. Organizer reports: one of five fixed reasons, no free text, the #351 sentences word for word, moderators see the reporter by OPEN Code only, nothing saved on the device, kept while the account exists.
4. Invites: an admin stores another person's email, OPEN sends that person one email, nobody sees the address through OPEN afterward (Resend keeps its 30-day copy), 7 days, when it is deleted.
5. Verification requests: what the form holds, the 1000-character note, who sees it, blanked when the only member deletes their account.
6. Emails: the list of emails OPEN sends, and that there is no setting to turn them off.
7. Logs and error reports: kept 30 days, personal data kept out.
8. CSV results files: the raw file holds players' names and IDs, nobody opens it through OPEN, emptied when processing ends or after about three days; the row report holds no names.
9. Engine copy: players by OPEN Code only, partners and opponents never removed, kept after account deletion.
10. Match flags: unusual submission flags change no match or rating; possible duplicate holds keep both matches out until each is vouched for; the 14-day rule.
11. Ages: a moderator's removal of an under-13 player who has a profile works like account deletion.
12. Version line is "Version 4 · Effective November 28, 2026". No em dashes, emojis, "user", competing rating system, or claim an OPEN rating is live. `pnpm build` in `site/` passes; the page reads clearly in black and ivory and with reduced motion.

## Files that change

- `site/public/privacy/index.html`: version line; "What you give us" (your name, new home club item); "What OPEN records" (privacy settings item, agreements item, two new items); "If you run events or act for a club" (three new items); new h3 "Reporting an organizer" and "Emails OPEN sends" under "Player accounts"; "Who can see what" (three new items, audit record item); "Ages" (one new item); "How long we keep it" (one new item, three deletion items changed); "Getting a copy of your data" (rewritten); "Your choices" (privacy settings item, new name format item, stats item).
- `plans/privacy-policy-v4/plan.md`: this plan.

## Order of work

Keep the page's structure, classes and link pattern. Paste the text below as written (wrap lines at about 120 characters like the rest of the file). Straight quotes, as the page uses. The text here is the page as it stands after review rounds 1 and 2.

1. **Proof script, red first.** `<scratch>/proof.sh` checks the Proof list by `grep -cF`. Run it on the unchanged page and keep the red output.
2. **Version line:** `Version 4 · Effective November 28, 2026`.
3. **"What you give us"**, replace the whole item text after `<strong>Your name.</strong>` with:
   > Signup asks for your first and last name. We store them, and also together as your legal name. Your display name is made from them: your first and last name, or your first name and last initial. It starts as your first and last name if you are 18 or older, or your first name and last initial if you are 13 to 17. Other signed-in players see your display name, so it shows your name, or part of it. You can't type a different display name. From 18, you can switch between the two. We use your legal name only for identity checks and to verify organizers.

   And add a last item, after "City and region":
   > `<strong>Home club</strong>`, if you name one: the club you say you play at. Other signed-in players see it while your privacy setting allows it.
4. **"What OPEN records"**, replace the "Your privacy settings" item with:
   > Your privacy settings. Six choose who sees your match history, stats, rating history, current ratings, home club, and city and region. One more chooses whether your display name shows your last name in full or as an initial.

   Add after it:
   > Which version of the Terms of Service and of this policy you accepted, and when. There is one record for each agreement.

   And add at the end of the list, after "Test ratings":
   > `<strong>Flags on matches.</strong>` If a match looks like a repeat of an earlier one, OPEN keeps both from counting toward ratings until the people who can vouch for each match say it is not a repeat, or one of the matches is voided. A vouch records who vouched and when, with no text. If the earlier match is confirmed and the hold is not settled within 14 days, the newer match is voided. OPEN also flags some matches that organizers record, such as many matches sent in at once. Unlike a hold, these flags change no match or rating. Moderators see only how many there are, when they review an organizer.

   > `<strong>The rating engine's working copy.</strong>` To calculate test ratings, OPEN keeps a copy of the rating engine's state. It names players only by OPEN Code. For each player it holds their ratings, how many matches they played and when they last played, and the OPEN Code of every partner and opponent, with the last date they played together. It also lists the matches it has processed and the self-reported match history, by OPEN Code. It holds no name, email address or birth date. Only staff whose role needs it can see it. Past partners and opponents are never removed from it.
5. **"If you run events or act for a club"**, add at the end of the list:
   > `<strong>Invites.</strong>` An admin of an organizer or a club can invite someone by email address. OPEN stores that address and sends it one email, with the organizer's or club's OPEN Code and a link to accept. After that, nobody can see the address through OPEN, not even the admin who sent it, and it never goes in a log or the audit record. An invite expires after 7 days and is deleted within a day after that. It can be deleted sooner, for example when it is accepted, when the organizer or club is deleted, or when the person invited, or the admin who sent it, deletes their account.

   > `<strong>A request to verify an organizer.</strong>` An organizer's admin can ask OPEN Moderators to verify it, on a form. The form holds a website and links to its public event listings, past or upcoming (public links, which may name a person), the platform the organizer uses, how many events and matches it expects, how it will send in results, the clubs it names, three promises the admin makes, and a note of up to 1000 characters. Older requests hold a written statement instead. OPEN Moderators see the request, except any moderator who acts for that organizer. The organizer's other people see only that a request is open, and its admins also see the results of OPEN's automatic checks. The admin who sent it gets it in their copy of their data, without an older written statement. It is kept with the organizer.

   > `<strong>CSV results files.</strong>` If you upload a results file for an event, it holds the names and IDs of the players in it. Nobody can open the raw file through OPEN, and OPEN's logs never hold what is in it. OPEN empties the raw file when processing ends, or after about three days if it never finishes. The report on each row holds row numbers, results, match codes and fixed messages, never a player's name or ID. Only you see it in the app.
6. **New h3 "Reporting an organizer"**, after "If you run events or act for a club", as a `<ul>`:
   > You can report a verified organizer to OPEN Moderators. You pick one of five fixed reasons, and you can't write anything else. OPEN records who reported, the reason, when you reported it, and when the report was closed. The app keeps your answer only until you reload or close it, and saves nothing on your device.

   > The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified.

   > Moderators see who reported only by OPEN Code, which they can look up to see a display name and city and region. A moderator who acts for that organizer doesn't see the report at all. Staff who can read the audit record see the email address of the account that reported.

   > You get your own reports, without the reason they were closed, in your copy of your data. A report is kept while your account exists, and deleted when you delete your account. The audit record that a report was made stays, like the rest of the audit record.
7. **New h3 "Emails OPEN sends"**, after "Reporting an organizer": a `<p>` "OPEN sends these emails:", then a `<ul>`:
   > Confirming your email address, resetting your password, and telling you when someone tries to sign up with an address that already has an account.
   > A sign-in alert when you sign in from a new browser or app.
   > A request to confirm a match you played in.
   > A notice when an organizer or a partner app records a match you played in, so you can dispute it if it is wrong.
   > A notice when a match you played in, or one from an event you act for, is disputed or held as a possible repeat.
   > If you are an admin of an organizer or a club, a notice when someone is added or removed or a role changes, when a club allows an organizer to name it or stops, when a partner app is allowed to act for an organizer or stops, when its verification changes, or when someone who acts for it removes their last two-factor method. If someone else removes you, or makes you no longer an admin, you get a notice too.
   > The link to your copy of your data, when you ask for one.
   > An invite, sent once to the address an admin entered.
   > Before a change to this policy that matters to you takes effect (see "Changes to this policy" below).

   Then a `<p>`: "These emails are part of how accounts and matches work, so there is no setting to turn them off. When they mention a match, an organizer or a club, they use its OPEN Code. They never name another player or quote what another person wrote."
8. **"Who can see what"**, add after the "City and region" item:
   > `<strong>Home club:</strong>` whoever your privacy setting allows, either other signed-in players or only you. A match still shows the club it was played at, whatever your setting.

   Replace the second sentence of "The audit record of changes" item with "You get the records about you in your copy of your data."

   Add before the "Ratings" item:
   > `<strong>Which agreements you accepted:</strong>` you, in your copy of your data, and staff whose role needs it.

   > `<strong>An email address in an invite:</strong>` through OPEN, only the person invited, in the invite email. Resend, which sends OPEN's email, keeps a copy for up to 30 days, and staff with access to OPEN's Resend account can see it.
9. **"Ages"**, add at the end of the list:
   > If we learn that a player with a player profile is under 13, an OPEN Moderator removes their personal data. It works the same way as deleting an account (see "Deleting your account" below): the matches stay, the player shows as "Deleted player" in OPEN's records, and the account can't sign in again.
10. **"How long we keep it"**, add to the first list:
    > OPEN's server logs and error reports are kept for 30 days. We keep personal data, such as your name or email address, out of them.

    In "Deleting your account":
    - "Your player profile" item: the emptied list reads "Your legal name, first and last name, gender division, city and region, home club, and birth month and year are emptied,".
    - Organizers item: replace "and its verification statements are blanked" with "and the text and links in its verification requests are blanked".
    - "What stays" item: add at the end: "The rating engine's working copy keeps your entries under your OPEN Code, so ratings come out the same when OPEN calculates them again."
11. **"Getting a copy of your data"**, replace the `<p>` with:
    > `<p>` This applies once player accounts open. You can always get a copy of your data. In the app, go to Profile, then Copy of your data, and ask for a copy. The app may first ask you to confirm it's you, with your password or a two-factor code. OPEN then emails a link to the address you sign in with. The link opens a page in the app where you save the copy as one file. You must be signed in to the same account to use it. `</p>`

    Then a `<ul>`:
    > The link lasts 24 hours and works once. Downloading the copy deletes it from OPEN. A new request replaces an earlier copy, and the earlier link stops working.
    > You can ask for a copy up to three times a day.
    > Until you download it, the copy is stored encrypted.
    > `<strong>What it holds:</strong>` your account (email addresses, when you joined and when you last signed in), your sessions with their IP address and browser or app, which two-factor methods and passkeys you have and their dates, your player profile with your legal name, birth month and year and gender division, your privacy settings, your matches, confirmations and disputes, your test ratings and their history, your organizer memberships and club roles, the organizer reports, verification requests, vouches, matches and results files you sent in, partner apps you own, which agreements you accepted, and the audit records about you.
    > `<strong>What it leaves out:</strong>` your password hash, your two-factor secrets and recovery codes, session keys, what was in the results files you uploaded, invites you sent, and other players' private details. Other players appear only as a match shows them to you. In the audit records, whoever made a change shows only as you, staff, another account or app, or the system, and no reason is shown.
12. **"Your choices"**, replace the first item with:
    > Six of your privacy settings choose who sees your details. Five cover your match history, stats, rating history, home club, and city and region: other signed-in players, or only you. They start at "signed-in players", or at "only you" for players aged 13 to 17. The sixth covers your current ratings. Adults can't set it to "only you". For players aged 13 to 17 it starts at "only you", and they can't widen it before they turn 18.

    Add after it:
    > From 18, you can choose whether your display name shows your last name in full or as an initial. Players aged 13 to 17 show it as an initial, and can't switch to showing it in full before they turn 18.

    Replace the stats and home club item's first two sentences with: "OPEN doesn't keep stats for you yet. That setting is saved, but it doesn't change anything today."
13. Run the humanizer skill over every new sentence; keep any change it suggests only if the fact stays the same, and record wording changes in this plan. Then the proof script (green), `pnpm build` in `site/`, and the live drive.
14. Commit the page and the plan together, signed off.

## Risks

- A promise that isn't true. Each sentence traces to the inventory, an ADR above, the app source or a decision here.
- The export text describes an app that isn't deployed. The owner decides (Decisions).
- Implying a live rating (hard rule 3): every rating mention says "test ratings".
- The page gets long. Only h2 and h3 inside the existing `legal` body; no new styles.

## Proof

- Proof script, red on the unchanged page and green after (round 1 and round 2 checks were added red first, then made green). Present: "Version 4 · Effective November 28, 2026", "Copy of your data", "24 hours", "three times a day", "The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified.", "five fixed reasons", "Reporting an organizer", "Emails OPEN sends", "no setting to turn them off", "expires after 7 days", "1000 characters", "about three days", "working copy", "14 days", "change no match or rating", "OPEN Moderator removes", "kept for 30 days", "accepted, and when", "You can't type a different display name", "One more chooses whether your display name shows your last name in full or as an initial", "the club you say you play at", "removes their last two-factor method", "OPEN sends these emails:", "The audit record that a report was made stays", "It can be deleted sooner, for example", "the matches it has processed and the self-reported match history", "Unlike a hold, these flags change no match or rating.", "in the invite email. Resend, which sends OPEN's email, keeps a copy for up to 30 days, and staff", "another account or app, or the system", "with your password or a two-factor code.", "From 18, you can choose whether your display name shows your last name in full or as an initial.", "Before a change to this policy that matters to you takes effect", "through OPEN, only the person invited", "and staff with access to OPEN's Resend account can see it.", "or when someone who acts for it removes their last two-factor method.", "show it as an initial, and can't switch to showing it in full before they turn 18.", "It also lists the matches it has processed and the self-reported match history, by OPEN Code.", "city and region, home club, and birth month and year", "such as many matches sent in at once.", "A match still shows the club it was played at", "only until you reload or close it", "The app may first ask you to confirm", "If someone else removes you, or makes you no longer an admin, you get a notice too.", "Your legal name, first and last name,", "links to its public event listings, past or upcoming". Absent: "A button to download it is not built yet", "You can change your display name later", "verification statements are blanked", "OPEN rating is live", "published OPEN rating", "a two-factor code or a passkey. OPEN then", "There are six:", "You have six privacy settings", "doesn't keep stats or a home club", "When you accept a new version, it gets a record of its own.", "OPEN sends email only about", "copy of your data we send you", "when another admin removes", "show it as an initial until they turn 18", "first matches after it is verified", ", and the matches it has processed, by OPEN Code", "only while the page is open", "The app first asks you to confirm", "If you are removed, or are no longer an admin", "links to past events". Page: no U+2014, no whole word "user" or "users".
- Measured on origin/main `622c6a7` with `grep -cF` on `site/public/privacy/index.html`: "Version 4" 0, "Reporting an organizer" 0, "Emails OPEN sends" 0, "1000 characters" 0, "about three days" 0, "You can change your display name later" 1, "verification statements are blanked" 1. So the checks fail before the change.
- Criteria 1 to 11: the verifier walks each against the backend at `f8669b7` and the app source.
- Criterion 12: `pnpm build` output. Live drive: serve `site/public/` on port 4173, open `/privacy/` in black and ivory and with reduced motion emulated; the new headings and lists render, heading levels don't skip, and the footer links work.
