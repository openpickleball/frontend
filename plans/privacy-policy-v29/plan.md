# Plan: Privacy Policy version 29 (issue #778)

**Status:** done

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging. This is an autonomous run: Brad set the scope and asked for no stop for plan approval, and has not reviewed this plan or the text.

Domain skills: humanizer, invoke on the new text. chrome-devtools-mcp, invoke for the live drive. impeccable and frontend-design, not applicable because no token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

The weekly policy pull request after version 28. It covers what the Insights and Community features merged since then do (#917, #918, #919, #801), the rating change on each match (#921), and sharing a profile link or an invite (#898, #899). The Terms stay at version 9.

## Acceptance criteria

1. The page says that signed-in players see how most matches changed a player's rating, and that this can reveal a gender division the player hides, also for players aged 13 to 17.
2. It covers the opponents a player meets most, comebacks, deciding games and milestones, and says that only the player can ask for them.
3. "The app shows each one once it is ready there." is gone from Community stats.
4. It covers sharing a profile by link or QR code, and inviting a friend.
5. Each changed statement is true of `main` in both repositories.
6. The page shows "Version 29 · Effective January 16, 2027". The Terms page is unchanged.
7. Nothing under Not done changes.
8. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.
9. `plans/legal-pages/plan.md` records the version.

## Sources

Checked on 2026-12-24 against backend `main` at 350408cd and frontend `main` at f4e7b095. openpb.org shows 28 and 9. Backend `main` asks for 25 and 8, and production (v0.2.0) asks for 20 and 6. App production is v1.4.0, so none of this is live yet.

| Text | Source |
| --- | --- |
| Rating change on each match | #778 comment of 2026-12-24 02:18 UTC, #921 (PRs 929 and 939), backend#787 (PR 793), ADR 0156, `apps/ratings/match_changes.py` |
| Opponents met most | comment of 08:08 UTC, #917 (PR 948), backend#783 (PR 799), `apps/insights/opponents.py` |
| Comebacks and deciding games | comment of 06:01 UTC, #918 (PR 952), backend#784 (PR 797), `apps/insights/personal.py` |
| Milestones | comment of 07:03 UTC, #919 (PR 953), backend#785 (PR 798), `apps/insights/milestones.py` |
| Charts by age and gender division | comment of 16:38 UTC, #801 (PR 951), backend#733 (PR 781) |
| Profile link and QR code | comment of 2026-12-23 17:35 UTC, #898 (PR 924), `share-profile.ts` |
| Invites | comment of 2026-12-23 19:49 UTC, #899 (PR 931), `invite.svelte.ts` |

The Terms need no change: they don't describe who sees a rating change, stats, sharing or invites. No cookie, storage name or third-party script was added in the app since version 28 (checked in the diff from 5c28aea0).

### Where the text differs from what was collected

- **Rating change.** The collected text left out only matches with a player whose account is inactive. The backend's check (`rating_shown_to`) leaves out deleted accounts too. The text also says that no setting hides the change.
- **Gender division.** The collected text gave one way to work it out, from how a match changed "your rating". ADR 0156 says that it takes the ratings of the player who shows their division, and in a mixed match that gives only that player's partner. ADR 0073 says that the players in the match can tell without that, from their own rating history. The text says both, with "often" and "may". The sentence on staff after it names the gender division, because "it" is now too far from it.
- **Summary.** The collected sentence left out what each count means. The text keeps the explanation of a close game and adds one for comebacks and deciding games. The sentence it replaces began "Once the app has them", so it moves to the present. The matches per day are in the same sentence, and the app on `main` shows them too (#790).
- **Opponents.** Added: whatever their settings, and players aged 13 to 17, as the policy says elsewhere.
- **Profile link.** Added: anyone who gets the link can see the OPEN Code in it, and players aged 13 to 17 can share one too.
- **Invites.** "A friend who isn't on OPEN yet" becomes "a search for a friend's name finds nobody", because a friend can be hidden from search. "Your device sends it" becomes "You send it yourself", because the app copies the invite where the device can't share. The link is "usually" to the player's profile: it goes to Create account while the app doesn't know the player's OPEN Code.

## The text

**1. Version line.** Old: "Version 28 · Effective January 9, 2027". New:

> Version 29 · Effective January 16, 2027

**2. What OPEN records, Stats, second paragraph.** Old:

> OPEN can also work out how many of your matches you played on each day, for up to a year at a time. Once the app has them, it will show you that and more from your own matches: your record in close games (games decided by 2 points or fewer), your share of the points in each match, your current and best streaks, and how many different partners and opponents you have played. Only you can ask OPEN for the stats in this paragraph.

New:

> OPEN can also work out how many of your matches you played on each day, for up to a year at a time, and a summary of your matches in singles or doubles. The summary has your record in close games (games decided by 2 points or fewer), your comebacks (matches you won after losing the first game), your record in deciding games (the last game of a best of 3 or best of 5 match, when both teams had won as many games before it), your share of the points in each match, your current and best streaks, and how many different partners and opponents you have played. The app shows you these stats on your Insights page. Only you can ask OPEN for the stats in this paragraph.

**3. The same item, two new paragraphs after the one on the recap.** New:

> OPEN can also work out the milestones you reached in your own matches, singles and doubles together, such as your tenth match or your fifth partner. Each has the date of the match that reached it. OPEN also works out which ones come next. Your milestones never say who your partners or opponents were. Only you can ask OPEN for your milestones.

> OPEN can also list the opponents you have met most, with your record against each and the date you last met. It names them by display name and OPEN Code, as your matches do, whatever their settings. This includes players aged 13 to 17. Opponents whose accounts are inactive or deleted are added together, with no names and no date. Only you can ask OPEN for your list, but you can be on the list of someone you played.

**4. A new `h3` after "Sharing a picture of your ratings and stats".** New:

> **Sharing a link to your profile**
>
> You can share a link or a QR code to your profile. It holds your OPEN Code and nothing else about you. Your own device makes the QR code, and the app doesn't tell OPEN when you share it. Only signed-in players can open your profile, but anyone who gets the link can see your OPEN Code in it. Players aged 13 to 17 can share one too.
>
> If a search for a friend's name finds nobody, you can invite them to OPEN. The invite holds a short message and a link, usually the one to your profile. You send it yourself, from your own device. OPEN doesn't send it. The app doesn't ask for your friend's contact details, and doesn't tell OPEN that you invited someone.

**5. Who can see what, Your matches.** After "No setting hides them, because a rating can only be trusted if others can see the matches behind it.", new:

> With most of these matches, they also see how the match changed your singles or doubles rating. No setting hides that either. They don't see the change when another player in the match has an inactive or deleted account.

**6. Who can see what, Gender division.** After "Players aged 13 to 17 start with it hidden and can't show it before they turn 18.", new:

> Hiding your gender division doesn't always keep it secret. Someone who knows whether a doubles match was a mixed, men's or women's match can often tell the gender division of its players. The players in the match can find that out from their own rating history. Others may be able to work it out if one player in the match shows their gender division, because they can see how the match changed that player's rating. All of this is also true for players aged 13 to 17.

Old, right after it: "Staff with access to personal data can see it, and each time they look, OPEN records it." New:

> Staff with access to personal data can see your gender division, and each time they look, OPEN records it.

**7. Who can see what, Ratings.** At the end, new:

> The list of your matches also shows how most matches changed your rating, doubles included (see "Your matches" above).

**8. Who can see what, Stats.** Old: "How many matches you played on each day, your close games, your share of the points, your streaks, how many partners and opponents you have had, and your recap of a year: only you can ask OPEN for these." New:

> How many matches you played on each day, your close games, comebacks and deciding games, your share of the points, your streaks, how many partners and opponents you have had, your milestones, the opponents you have met most, and your recap of a year: only you can ask OPEN for these.

**9. Community stats, Charts about players.** Removed: "The app shows each one once it is ready there."

**10. Ages.** After "Their ratings in mixed, men's and women's doubles stay hidden from others while their gender division is hidden.", new:

> Someone could still work out their gender division from a doubles match (see "Gender division" under [Who can see what](#who-can-see-what) above).

## Files that change

- `site/public/privacy/index.html`: the text above.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 29" line after version 28.
- `plans/privacy-policy-v29/plan.md`: this plan.

## Order of work

1. The wording, in one commit.
2. The version line in `plans/legal-pages/plan.md` and this plan's status set to done, in one commit.
3. Review fixes, each round as its own commit.

## Risks

- A false public promise is the main one, so each line is checked against its source.
- **The date.** There is at most one new version a week. Version 28 was published on 2026-12-23, so version 29 is not published before 2026-12-30. Version 28 takes effect on January 9, 2027, so January 16, 2027 is the earliest effective date by the same rule version 28 used. It has to be right on the day this merges.
- **What has to be in production first:** a backend release from `main` at 08419641 or later that asks for 29 and 9, and an app release from `main` at f4e7b095 or later. `open-sites` is deployed right after the merge.
- The policy promises an email before a change that matters to a player takes effect, and nothing sends one. The steward confirms at sign-off that OPEN has no real players, or emails them first.

## Not done

- The reset wording (backend#711) and the "pilot rating" words (#911). Both wait for the pilot.
- The evaluation export (backend#789). Its wording is ready, but it is not in the scope Brad set for this version. The pull request asks.
- The other "Once ..." text whose features are merged: the player card, pictures of other stats, and pictures from the recap. It stays true.
- The sentence on who sees which clubs allow an organizer (#895). Nothing in the policy is false without it.

## Proof

- Criteria 1 to 5, 7 and 8: `git diff origin/main -- site/public` against The text, and each statement against its source.
- Criterion 6: `git diff --stat origin/main -- site/public/terms` is empty.
- Criterion 8: `grep -nP '\x{2014}'` on the added lines finds nothing.
- A script that parses the page finds balanced tags, no duplicate id, no in-page link without a target, and the Contents text equal to its headings in the same order.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/`, open `/privacy/` at 320 and 1280 wide, in black and ivory, with reduced motion, and at 320 with the root font size at 200%. Nothing scrolls sideways that doesn't on `main`. The new link in Ages goes to Who can see what, and `/privacy/#cookies` and `/privacy/#pilot-reset` still land on their sections.
