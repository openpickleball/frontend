# Plan: Privacy Policy version 26, which covers Insights (issue #796)

**Status:** done

Risk tier: Medium. Static text only, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging. This was an autonomous run: Brad has not reviewed this plan or the text.

Domain skills: humanizer, invoke on the new text. chrome-devtools-mcp, invoke for the live drive. impeccable and frontend-design, not applicable because no layout, token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

One new version covers everything Insights needs, plus all the wording collected on #778 since version 25, so players accept once. It is the weekly policy pull request due on December 26, 2026.

## Acceptance criteria

1. The policy describes the personal stats in the Insights launch set: matches per day, close games, share of points, streaks, variety of play, and where a player stands.
2. It describes community stats, who is counted, how to opt out and when that takes effect, as backend ADR 0153 decides.
3. It says that totals about matches include every match that counts, whoever played it.
4. It holds the wording collected on #778 after version 25 (see Sources), and the first two gaps found while checking (see Found while checking). The third goes to backend#717.
5. It shows version 26. The Terms stay at version 8.
6. Nothing that isn't live is described as live. Text about a feature that is off or not built is a promise with "will", or starts with a condition ("Once ...", "If ...") that stays true when the feature goes live, so going live needs no new version.
7. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.
8. `plans/legal-pages/plan.md` records the version.

## Sources

Checked on 2026-12-21 against backend `main` at ed35cadf and frontend `main` at 41a78638. openpb.org showed 25 and 8, and backend `main` asks for 25 and 8.

| Text | Source |
| --- | --- |
| Matches per day | #778 comment, backend PR 755 |
| Close games, points, streaks, variety | backend#725 (not built) |
| Where you stand | backend ADR 0109, inventory row `ratings.RatingPercentile`, frontend#366 |
| Community stats | backend ADR 0153. Accepted since backend PR 763 (3063876b); openpickleball/backend#757 records the approval |
| Rounded totals anyone can see | backend ADR 0143 (`GET status/network`) |
| Match predictions | #778 comment, backend ADR 0146. Off (`MATCH_PREDICTIONS_ENABLED`) |
| Rating card on partner websites | backend ADR 0149 on `main`, "Privacy Policy text needed". This card isn't built. An earlier version is on backend `main` (`/embed/v1/`, `public_card`, settable only through the API by an adult), and backend#717 replaces it. The ADR's status line still says Proposed |
| Rating change email and the two email switches | #778 comment (#784), backend ADR 0145. The email is off (`RATING_CHANGE_EMAILS_ENABLED`) |
| `simple-view`, `simple-view-note` | #778 comments (#758, #764), `simple-view.svelte.ts` |
| Codes kept with a waiting match | #778 comment (#783), `features/offline/store.ts` |
| Share card | #778 comment (#797), `share-card.ts`. Pictures of other stats: frontend#805 (not built) |
| Withdrawing a verification request | frontend#752, backend PR 706, ADR 0064 |

### Found while checking

- **Flags on matches:** backend ADR 0148 changed what happens to a likely repeat, so "keeps both from counting" and "the newer match is voided" are no longer always true. A player's answer that a match is another one is also new, and stored (`another_match`).
- **A club's events:** backend ADR 0147 lets any signed-in player list a club's events, those with no match yet included. The policy doesn't say so.
- **The earlier rating card:** an adult can turn on `public_card` through the API, and `/embed/v1/` then shows their card without sign-in. No policy version mentions it, and this one doesn't either. It goes to backend#717, which replaces that card.

### Left out on purpose

- Sign-in with Google or Facebook (backend ADR 0151): no provider is on, and frontend#766 and frontend#767 carry each provider's text.
- Insights that need an expected result (backend#55, backend#735) and peak rating (backend#174): blocked, and not in the launch set.
- The published predictions chart (backend#724): it counts no OPEN player or match.

## The text

Links in brackets are in-page links. Quotes are the visible words.

**Version line:** "Version 26 · Effective December 26, 2026".

### What you give us

- Birth month and year, at the end: "Once OPEN has community stats, we will also use them there (see [Community stats](#community-stats) below)."
- Gender division, at the end: the same sentence with "it" for "them".
- City and region, at the end: "Once OPEN has community stats, we will also use your region there (see [Community stats](#community-stats) below)."

### What OPEN records

After the privacy settings item, a new item:

> Your email settings: whether you get the email about a recorded match, and the summary of your rating changes (see "Emails OPEN sends" below). Once the summary is turned on, OPEN will also keep which rating changes it hasn't told you about yet, and the day it last sent you one.

Stats, at the end of the item:

> OPEN can also work out how many of your matches you played on each day, for up to a year at a time. Once the app has them, it will show you that and more from your own matches: your record in close games (games decided by 2 points or fewer), your share of the points in each match, your current and best streaks, and how many different partners and opponents you have played. Only you can ask OPEN for the stats in this paragraph.

The Stats item becomes two paragraphs, so that "this paragraph" is clear.

After Stats, two new items:

> **Where you stand.** For singles and for doubles, OPEN works out the percentage of other players in rankings whose rating is lower than yours, and stores that number. You have one only while you appear in rankings and your rating has settled, which means that it rests on enough matches and isn't provisional. At least 20 players must be in the comparison. If you leave rankings, OPEN stops showing the number right away and deletes it soon after.

> **Match predictions.** Once predictions are turned on, you can ask OPEN to estimate the chance of winning a match you would play in, from the players' current ratings. OPEN doesn't store the estimate, or who asked. You can ask only about a match you are in, with players whose ratings you can already see. Other players can ask about a match with you in it in the same way, also if you are 13 to 17.

Flags on matches, the first and third sentences change, and one is added at the end:

> If a match looks like a repeat of an earlier one, OPEN usually keeps both from counting toward ratings until [unchanged].

> If the earlier match is confirmed and the hold is not settled within 14 days, the newer match is usually voided.

> If a player already reported a match between the same teams that day, you can say that yours is another match. OPEN keeps that answer and shows it with the match.

### If you run events or act for a club

A request to verify an organizer, at the end:

> If an admin of the organizer withdraws an open request, moderators stop reviewing it. OPEN keeps the closed request, and moderators see how many requests the organizer has withdrawn.

### A new part after Profile pictures: "Sharing a picture of your rating"

> From 18, you can make a picture of one of your ratings in the app, to share or save. Your own device draws the picture, and the app doesn't send it to OPEN. Nobody else gets it unless you share it. It shows the format, your rating, how reliable the rating is, that it is a demonstration rating, and openpb.org. It shows your name only if you turn that on, and never your OPEN Code. Once the app offers pictures of your other stats, they will work the same way. They will never name another player, and you will need to be 18 or older to make one.

### Emails OPEN sends

In the list, after the notice that an organizer or a partner app recorded a match:

> Once this email is turned on: a summary, at most once a day, when matches you played in change your singles or doubles rating.

The start of the paragraph after the list, up to "The app will still show you a notice about that match.", becomes:

> Most of these emails are part of how accounts and matches work, so you can't turn them off. You can turn off two of them in the app, under Settings: the notice that an organizer or a partner app recorded a match you played in, and the summary of your rating changes. The app still shows you a notice about that match, and still shows your ratings.

### Who can see what

In the first paragraph, after "Visitors who are not signed in can't see them.":

> Once there are partner apps, there will be one exception: your rating card. If you link your OPEN account to a partner app and allow it to see your ratings, that app will be able to show your rating card on the websites it registered with OPEN. The app will decide who on those websites can see the card, and they won't need to be signed in to OPEN. The app's own terms and privacy policy will cover that. OPEN won't control it. This includes players aged 13 to 17. See "Your rating card on partner websites" below.

The rest of that paragraph, from "Staff" on, becomes its own paragraph.

Rankings, at the end: "Leaving rankings will also leave you out of community charts about players (see [Community stats](#community-stats) below)."

Stats, at the end:

> How many matches you played on each day, your close games, your share of the points, your streaks, and how many partners and opponents you have had: only you can ask OPEN for these. Others can still work out much of this from your confirmed matches, which every signed-in player can see.

After Stats, a new item:

> **Where you stand:** the app shows it only to you, on your Insights page. Other signed-in players can also get it from OPEN, while you have one.

A club's name, at the end:

> Every signed-in player can also see a list of a club's events, with each one's name, code, kind and dates, even before it has a match. The list doesn't show the organizer.

### A new section after Who can see what: "Community stats" (`h2`, `id="community-stats"`)

> OPEN will show community stats: charts about OPEN as a whole, added one by one as each is ready. Every signed-in player will be able to see them, whether or not they are counted. Partner apps won't get them. A chart will never name a player or link to one.

> - **Charts about players:** how ratings are spread, how they vary by age and by gender division, and how many players each state has. You will be counted if you are 18 or older, you appear in rankings and your rating has settled, unless you opt out. The chart by age uses your age on January 1, so it first counts you the year after you turn 18.
> - **The details we will use:** a chart by age, gender division or state will count you only while other signed-in players can see that detail about you. If you hide it, that chart leaves you out. To keep players under 18 out, OPEN may check your age even if you hide it, and will use that check for nothing else in these charts.
> - **How to opt out:** in the app, under Settings, then Profile visibility. Turn off "Appear in rankings", and you will be left out of every chart about players. To be left out of one kind of chart, set your age, your gender division or your city and region to "only you". Turning off "Appear in rankings for my area" also leaves you out of the chart by state. There is no separate setting for community stats, so you can't stay in rankings and be left out of all of them.
> - **When that takes effect:** at the chart's next update. The chart of how ratings are spread will be updated once a week, and charts by age, gender division or state once a month. The same goes for deleting your account.
> - **Players under 18:** never counted in a chart about players.
> - **Totals about matches:** how many matches are played, when, and whether they are singles or doubles. These will include every match that counts toward ratings, whoever played it. That includes matches of players aged 13 to 17 and of players who left rankings. You can't opt out of these totals. They say nothing about who played. OPEN also shows anyone, signed in or not, a few rounded totals, such as how many matches count and how many players have a rating. Those include every player with a rating and an active account, whatever their age or settings, and name nobody.
> - **Small groups:** we will show a group of players by age, gender division or state only if it has at least 20 players, and a range of ratings only if it has at least 10. We will round the numbers. This lowers the risk that a chart says something about one person, but doesn't remove it: someone who already knows most of a small group could still learn a little about the rest.
> - **What we will keep:** only the latest version of each chart, with rounded numbers and no names of players.

### Partner apps

After "Your age and gender division", the item from ADR 0149, word for word, with "Your rating card on partner websites:" in bold. At the end of "Apps you allow" and of "Removing an app", the ADR's sentences for them, word for word.

### Cookies and browser storage, In the OPEN app

After Theme, two new items:

> **Simple view**, named `simple-view`, in local storage. It remembers that you turned on Simple view on this device, so the app opens in it. It is saved only when you turn Simple view on, and removed when you turn it off. It is never sent to us.

> **Simple view note closed**, named `simple-view-note`, in local storage. It remembers that you closed the note about Simple view on Home, or turned Simple view on, so the note doesn't show again on this device. It stays until you clear your browser's data for the app, and it is never sent to us.

Matches waiting to send: "and, if OPEN turned the match down, OPEN's reasons." becomes "if OPEN turned the match down, OPEN's reasons, and, if OPEN already has matches between the same teams that day, those matches' OPEN Codes."

After the app's list, a new part, "On partner websites": ADR 0149's passage, word for word, with `__cf_bm` as code.

### Ages

A new item after the one about privacy settings: "Players under 18 will never be counted in a community chart about players. Totals will include them and their matches (see [Community stats](#community-stats) above)."

### Deleting your account

What goes: "the number that says where you stand in rankings, the record of which rating changes are waiting for an email and when we last sent you one," goes in after "your notices in the app,".

### Getting a copy of your data

What it holds: "your privacy settings" becomes "your privacy and email settings".

What it leaves out: "the number that says where you stand in rankings, the record of which rating changes are waiting for an email and when we last sent you one," goes in after "invites you sent,".

### Your choices

- Rankings, at the end: "Turning off the first will also leave you out of community charts about players (see [Community stats](#community-stats) above)."
- After the rankings item, a new one: "In the app, under Settings, you can turn off two emails: the notice that a match was recorded for you, and the summary of your rating changes."

## Files that change

- `site/public/privacy/index.html`: the text above.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 26" line after version 25.
- `plans/privacy-policy-v26/plan.md`: this plan.

## Order of work

1. The policy page, in one commit.
2. The docs, in one commit, with this plan's status set to done.

## Risks

- A false public promise is the main one, so each line is checked against its source.
- **ADR 0149's first passage is changed here to the future tense.** Read as written, it says that an app can show the card today. No partner app exists, and the card the ADR describes isn't built. Only the earlier version is (see Found while checking). The facts are the same.
- The rating card's five passages can come out on their own if Brad doesn't want them in this version.
- The policy describes what the next app release adds (Simple view, the email switches, the share picture, the same-teams question, Where you stand). v1.4.0 has none of these. So that app release has to be live before this merges. The new storage names and the matches per day endpoint are then live without policy text until `open-sites` is deployed, so both releases, the merge and the deploy happen close together, on one day if possible.
- Merging doesn't publish the site. This merges only after the steward's sign-off, and once the backend release that asks for 26 is in production and the app release is live. `open-sites` is deployed right after the merge. The reviewer sets the effective date to that day if it isn't December 26, 2026.
- The policy promises an email before a change that matters to a player takes effect, and nothing sends one. The steward confirms at sign-off that OPEN has no real players, or emails them first.
- The Terms (`site/public/terms/index.html`, the likely-repeat item under Matches) say flatly what this version now says with "usually" (backend ADR 0148). The Terms stay at 8 here, so that wording goes to #778 for the next Terms version, unless the steward wants it now.
- Not done: the reset wording. It changes when the reset is done (backend#711, #778).

## Proof

- Criteria 1 to 6: `git diff origin/main -- site/public` against The text, and each statement against its source.
- Criterion 7: `grep -nP '\x{2014}'` on the added lines finds nothing.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/`, open the page at 320 and 1280 wide, in black and ivory, and with reduced motion. Nothing overflows, and every new in-page link lands on its heading.

Measured on `origin/main` at 41a78638: `grep -niE "community stat|predict|percent|simple view|rating card|streak|withdraws"` on the policy finds nothing.
