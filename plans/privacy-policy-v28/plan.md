# Plan: Privacy Policy version 28 (issue #778)

**Status:** done

Risk tier: Medium. Static text and one list of links, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging. This is an autonomous run: Brad approved plans in advance and has not reviewed this one or the text.

Domain skills: humanizer, invoke on the new text. chrome-devtools-mcp and its a11y-debugging skill, invoke for the live drive. impeccable and frontend-design, not applicable because no token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

The weekly policy pull request after version 27. It holds what #778 collected since then, and the list of contents that #778 asks for. The Terms stay at version 9: nothing collected changes them.

## Acceptance criteria

1. Community stats, and every other place that mentions them, use the present for what the backend and app on `main` do (the rating spread, the match totals, the monthly charts by age and gender division in the backend), and the future for the chart by state.
2. The text doesn't say that the app shows the charts by age and gender division. It doesn't yet (#801).
3. "Totals about matches" says which matches are counted: confirmed, and not disputed or held as a possible repeat.
4. CSV results files covers checking a file before it is recorded.
5. The section on share pictures covers the player card (#922) in the future tense, with a condition.
6. The gaps under Found while checking are fixed.
7. After "The short version", a `nav` named "Contents" has a plain link to every section below it, with no script. Every `h2` has an `id`. The ids that exist (`notifications`, `community-stats`, `cookies`, `pilot-reset`, `data-copy`) stay. Each section in the list ends with a "Back to contents" link. All of it works with a keyboard and at 200% text at 320px.
8. The page shows "Version 28 · Effective January 9, 2027". The Terms page is unchanged.
9. The reset wording doesn't change. It waits for the reset (backend#711).
10. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.
11. `plans/legal-pages/plan.md` records the version, and `site/AGENTS.md` says that a new section needs an `id` and a link in Contents.

## Sources

Checked on 2026-12-23 against backend `main` at 668d78f6 and frontend `main` at 5c28aea0. openpb.org shows 27 and 9. Backend `main` asks for 25 and 8. Production runs backend v0.2.0, which asks for 20 and 6, and app v1.4.0. So none of the features below is live yet.

| Text | Source | State |
| --- | --- | --- |
| Rating spread, tense | #778 comment of 2026-12-23 02:11 UTC, #792 (PR 891), backend#723, ADR 0153 | merged in both, not released |
| Match totals | #778 comment of 2026-12-22 19:51 UTC, #793 (PR 886), backend#722 (PR 773), ADR 0153 CS4 and CS6 | merged in both, not released |
| Charts by age and gender division | #778 comment of 2026-12-23 12:35 UTC, backend#733 (PR 781) | backend merged, not released. The app part (#801) is not built |
| Chart by state | backend#734 | not built |
| Checking a results file | #778 comment of 2026-12-23 14:21 UTC, #838 (PR 914), backend#760 (PR 777), ADR 0155 | merged in both, not released |
| Player card | #778 comment of 2026-12-23 15:07 UTC, #922 | not built |
| List of contents | #778, "Also in a weekly policy update" | this pull request |

### Found while checking

- **City and region.** "Once OPEN has community stats, we will also use your region there" stops being true, because OPEN has community stats and none uses the region yet. It now waits for the chart by state.
- **What we keep.** A release also keeps the names of the groups that were large enough, with no count (`CommunityRelease.large_enough`, ADR 0153 CS12 and CS22). The policy said "only the latest version of each chart".
- **Voiding a whole results file** (backend#761, ADR 0154, #902). Any member who can manage the event's matches can do it. Members see its progress and counts, never who asked or why. During the trial it voids the matches that still wait for confirmation, and the policy says that nobody can void one then.
- **Rounded totals that anyone can see.** "How many matches count" has the same fault as the totals in criterion 3.

### Changes nothing in the policy

- No cookie, storage name or third-party script was added in the app since version 27 (checked in the diff from a6837efb).
- The text on pictures of other stats and of the recap, on match predictions, and on the stats only you can ask for starts with "Once ...". It stays true after the release, so it can change to the present in a later batch.

## The text

**Version line:** "Version 28 · Effective January 9, 2027".

**What you give us.** Birth month and year: "Once OPEN has community stats, we will also use them there (see Community stats below)." becomes "We also use them for community stats (see Community stats below)." Gender division: the same, with "it". City and region: "Once OPEN has a community chart by state, we will also use your region for it (see Community stats below)."

**If you run events, CSV results files.** After the first sentence:

> You can check the file before anything is recorded. OPEN then reads the file to answer you, records no match and keeps nothing from it. The names you see in the check are read from the file by your own browser and are not saved there.

"Nobody can open the raw file through OPEN" becomes "When you upload the file to be recorded, nobody can open the raw file through OPEN". At the end:

> Anyone who can manage the event's matches can also void all of a file's matches at once. The others can then see how far that is and how many matches were voided, but not who did it or why.

**Sharing a picture of your rating** becomes **Sharing a picture of your ratings and stats**, with a second paragraph:

> Once the app offers a player card, you will also be able to make one picture that sums you up as a player, if you are 18 or older. It will show your ratings, how reliable each one is, and that they are demonstration ratings. It will also show your name, your profile picture or initials, and your main stats, such as matches played, won and lost, unless you turn them off. It will show your city and region only if you turn that on. It will never show your OPEN Code or name another player. Your own device will draw it, and the app won't send it to OPEN. Once you share a picture, OPEN can't take it back.

**Who can see what, Matches from an event.** After "The same goes for a match recorded during that trial, even after the trial ends.":

> One exception: they can void all the matches of a results file at once, and that voids the ones still waiting for confirmation.

**Who can see what, Rankings.** "Leaving rankings will also leave you out" becomes "Leaving rankings also leaves you out". **Your choices:** "Turning off the first will also leave you out" becomes "Turning off the first also leaves you out".

**Community stats:**

> OPEN shows community stats: charts about OPEN as a whole, added one by one as each is ready. Every signed-in player can see them, whether or not they are counted. Partner apps don't get them. A chart never names a player or links to one. The app can mark where your own rating is on a chart. Only you see that.
>
> - **Charts about players:** how ratings are spread, how they vary by age, and how they vary by gender division. The app shows each one once it is ready there. We also plan a chart of how many players each state has. You are counted if you are 18 or older, you appear in rankings and your rating has settled, unless you opt out. The chart by age uses your age on January 1, so it first counts you the year after you turn 18.
> - **The details we use:** a chart by age or gender division counts you only while other signed-in players can see that detail about you. A chart by state will work the same way. If you hide the detail, that chart leaves you out. To keep players under 18 out, OPEN may check your age even if you hide it, and uses that check for nothing else in these charts.
> - **How to opt out:** in the app, under Settings, then Profile visibility. Turn off "Appear in rankings", and you are left out of every chart about players. To be left out of one kind of chart, set your age, your gender division or your city and region to "only you". Turning off "Appear in rankings for my area" will also leave you out of the chart by state. There is no separate setting for community stats, so you can't stay in rankings and be left out of all of them.
> - **When that takes effect:** at the chart's next update. The chart of how ratings are spread is updated once a week, and the charts by age and by gender division once a month. A chart by state will be updated once a month too. The same goes for deleting your account.
> - **Players under 18:** never counted in a chart about players.
> - **Totals about matches:** how many matches are played, when, and whether they are singles or doubles. These include every confirmed match that isn't disputed or held as a possible repeat, whoever played it. That includes matches of players aged 13 to 17 and of players who left rankings. You can't opt out of these totals. They say nothing about who played. OPEN also shows anyone, signed in or not, a few rounded totals, such as how many of these matches there are and how many players have a rating. Those include every player with a rating and an active account, whatever their age or settings, and name nobody.
> - **Small groups:** we show a range of ratings only if it has at least 10 players, and a group of players by age or gender division only if it has at least 20. A chart by state will also need at least 20 players in a group. We round the numbers. This lowers the risk (the rest stays).
> - **What we keep:** only the latest version of each chart, with rounded numbers and no names of players, and a list of which groups were large enough. The list doesn't say how many players are in a group.

**Ages.** "Players under 18 will never be counted in a community chart about players. Totals will include them and their matches" becomes "Players under 18 are never counted in a community chart about players. Totals include them and their matches".

**Contents.** After "The short version": `<nav aria-labelledby="contents">` with `<h2 id="contents">Contents</h2>` and a list, in page order, of the text of each `h2` below it, plus "Deleting your account" after "How long we keep it", because a player looks for that and its section's title doesn't say it. Every section in the list ends with `<p><a href="#contents">Back to contents</a></p>`.

New ids: `short-version`, `who-we-are`, `this-website`, `player-accounts`, `who-can-see-what`, `partner-apps`, `rating-engine`, `services`, `ages`, `never-ask`, `how-long`, `deleting-your-account` (an `h3`), `safety`, `your-choices`, `changes`, `contact`.

## Files that change

- `site/public/privacy/index.html`: the text above.
- `site/AGENTS.md`: one sentence on Contents.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 28" line after version 27.
- `plans/privacy-policy-v28/plan.md`: this plan.

## Order of work

1. The wording, in one commit.
2. Contents, ids and back links, in one commit.
3. The docs, in one commit, with this plan's status set to done.
4. Review fixes, each round as its own commit.

## Risks

- A false public promise is the main one, so each line is checked against its source.
- **The date.** Version 27 takes effect on January 2, 2027, and there is at most one new version a week, so January 9, 2027 is the earliest date by that rule. If the steward would rather have players skip version 27, the date can be earlier. It has to be right on the day this merges.
- **What has to be in production first,** because the text describes it in the present: a backend release from `main` at 668d78f6 or later that asks for 28 and 9, and the app release that contains PRs 886, 891, 902 and 914. `open-sites` is deployed right after the merge.
- The policy promises an email before a change that matters to a player takes effect, and nothing sends one. The steward confirms at sign-off that OPEN has no real players, or emails them first.

## Not done

- No change to the "Once ..." text listed above, and none to the Terms.
- No script, highlight of the current section or sticky list. Plain links do the job.

## Proof

- Criteria 1 to 6, 9 and 10: `git diff origin/main -- site/public` against The text, and each statement against its source.
- Criterion 7: a script that parses the page finds no duplicate id, no in-page link without a target, no `h2` without an id, and the Contents text equal to its headings in the same order.
- Criterion 8: `git diff --stat origin/main -- site/public/terms` is empty.
- Criterion 10: `grep -nP '\x{2014}'` on the added lines finds nothing.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/`, open `/privacy/` at 320 and 1280 wide, in black and ivory, with reduced motion, and at 320 with the root font size at 200%. Nothing scrolls sideways. With the keyboard, a Contents link goes to its section, the next Tab continues from there, and Back to contents returns. `/privacy/#cookies` and `/privacy/#pilot-reset` still land on their sections, and `/terms/` still links there.

Measured on `origin/main` at 5c28aea0: the policy has no `<nav`, 15 `h2` elements without an id out of 18, and no "player card".
