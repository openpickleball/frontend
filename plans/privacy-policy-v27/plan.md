# Plan: Privacy Policy version 27 and Terms version 9 (issue #778)

**Status:** done

Risk tier: Medium. Static text only, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging. This was an autonomous run: Brad has not reviewed this plan or the text.

Domain skills: humanizer, invoke on the new text. chrome-devtools-mcp, invoke for the live drive. impeccable and frontend-design, not applicable because no layout, token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

The weekly policy pull request after version 26. It holds what #778 collected since then: a player's season recap, the pictures made from it, and the fix to the Terms on two matches that look the same.

## Acceptance criteria

1. The policy describes the season recap: what it holds, that OPEN works it out when asked, that only the player can ask for it, and that it never says who the partner is.
2. It describes the pictures made from the recap, by the same rules as the other pictures.
3. It doesn't say that the recap, or any stat next to it, covers only matches that count toward ratings.
4. The Terms say "usually" for two matches that look like the same match, as version 26 of the policy does.
5. The three gaps under Found while checking are fixed.
6. The pages show Privacy Policy version 27 and Terms version 9, both effective January 2, 2027.
7. Nothing that isn't live is described as live. Text about something the app doesn't have yet starts with a condition ("Once ...") that stays true when it goes live.
8. The reset wording doesn't change. It waits for the reset (backend#711).
9. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.
10. `plans/legal-pages/plan.md` records both versions.

## Sources

Checked on 2026-12-22 against backend `main` at 2ce26ed1 and frontend `main` at 3079b200. openpb.org showed 26 and 8. Backend `main` asks for 25 and 8, and the latest backend release is v0.2.0.

| Text | Source |
| --- | --- |
| Season recap | #778 comments of 2026-12-22, backend#737 (`apps/insights/recap.py`, `apps/ratings/year_ratings.py`), on backend `main`, not released |
| Pictures from the recap | #778 comment of 2026-12-22 19:14 UTC, frontend#807 (PR 883, open) |
| Which matches the stats count | `Match.objects.counted()` in `apps/matches/models.py`: confirmed, and not held. Used by the stats, the partner and head-to-head records, and the insights |
| Two matches that look the same | backend ADR 0148 |
| An event's results files and labels | backend PR 772, `docs/privacy/personal-data-inventory.md` |
| The list kept for the rankings | frontend PR 878 (`kept-rankings.ts`, `rankings-page.svelte`) |

### Found while checking

- **Which matches the stats count.** The policy says that stats come from "your matches that count toward ratings". They also hold a player's own report that an organizer confirmed, which isn't rated until a player on each team confirms it. An app's match used to confirm a report too, until backend ADR 0148, so the text names nobody. #778 asks not to say this of the recap, and the recap sits in the same item, so the item's own sentence changes.
- **An event's results files.** Since backend PR 772, everyone who can manage an event's matches can list its results files, without who uploaded them, and sees each match's label. The policy names neither.
- **Where you scrolled.** Since frontend PR 878, the same session storage also holds a key for the rankings list a player left. The key is a time and a number, and the rows stay in memory. No storage name is new.

### Already covered by version 26

- The summary of a player's own matches (backend#725): close games, share of points, streaks, partners and opponents.
- The share cards for close games and streaks (frontend PR 850): "Once the app offers pictures of your other stats".
- Match predictions (frontend PR 855): the page keeps nothing in the address or the browser.

### Changes nothing in the policy

- How our predictions turned out (frontend PR 848): the chart counts no OPEN player or match.
- The shared parts of Google and Facebook sign-in (frontend PR 851): no provider is on, and there is no new cookie or storage name. frontend#766 and frontend#767 carry that text.

## The text

### Privacy Policy

**Version line:** "Version 27 · Effective January 2, 2027".

**What OPEN records, Stats.** The second sentence, "It works them out from your matches that count toward ratings each time they are asked for.", becomes three sentences:

> It works them out from your confirmed matches each time they are asked for, and leaves out matches that are disputed, held as a possible repeat or voided. A match that a player reported can be confirmed, and in your stats, before a player on each team has confirmed it. It doesn't count toward ratings until then.

The next sentence's "For each format they show matches played" becomes "For each format, your stats show matches played".

A new last paragraph in the item:

> OPEN can also work out a recap of one calendar year of your matches, singles and doubles together: how many matches and days you played, your longest run of wins, your close games, and how many of your doubles matches were with your most frequent partner. It never says who that partner is. From 5 matches, the recap also shows your singles and doubles ratings from around that year, if OPEN has ones that still fit your matches. Only you can ask OPEN for your recap.

**If you run events, CSV results files.** "Only you see it in the app." becomes "Only you see that report in the app." At the end:

> Everyone who can manage the event's matches can also get a list of its files from OPEN: when each one was uploaded and processed, whether that worked, and how many rows were recorded, were repeats or failed. The list doesn't name who uploaded a file.

**Sharing a picture of your rating.** At the end:

> Once the app shows your recap of a year, you will also be able to make pictures from it in the same way, if you are 18 or older. A picture will show one figure from your year, such as how many matches you played or how often you played with your most frequent partner, or your ratings in one format around that year, with how reliable each one is. It will never name your partner.

**Who can see what, Matches from an event.** "They see the display names and OPEN Codes of its players, and the date and scores." becomes:

> They see the display names and OPEN Codes of its players, the date and scores, any label it has, such as a round, and the code of the results file it came from, if any.

**Who can see what, Stats.** "your streaks, and how many partners and opponents you have had: only you can ask OPEN for these." becomes:

> your streaks, how many partners and opponents you have had, and your recap of a year: only you can ask OPEN for these.

**Cookies and browser storage, Where you scrolled.** At the end:

> For the rankings, it also holds a code made from the time and a number, so the app can show the same list again. The list itself is never saved in your browser.

### Terms

**Version line:** "Version 9 · Effective January 2, 2027".

**Matches,** the item on two matches that look like the same match:

> If two matches look like the same match, usually neither counts until each one is marked as a real, separate match (by a player on each team, or by the organizer for a match from an event), or until one of them is voided. If neither happens within 14 days and the earlier match is confirmed, the newer one is usually voided and the earlier one can count.

## Files that change

- `site/public/privacy/index.html` and `site/public/terms/index.html`: the text above.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 27 and Terms Version 9" line after version 26.
- `plans/privacy-policy-v27/plan.md`: this plan.

## Order of work

1. Both pages, in one commit.
2. The docs, in one commit, with this plan's status set to done.
3. Review fixes, each round as its own commit.

## Risks

- A false public promise is the main one, so each line is checked against its source.
- **The date.** Version 26 takes effect on December 26, 2026, and there is at most one new version of each page a week, so January 2, 2027 is the earliest date. It has to be right on the day this merges: if the pages go live later, change both dates first.
- Merging doesn't publish the site. This merges only after three things: the steward signs off on the text, the backend release that asks for 27 and 9 is in production, and the app release that contains frontend PR 878 is live, because the policy describes in the present what the rankings keep. `open-sites` is deployed right after the merge.
- The recap page (frontend PR 883) doesn't have to be live first, because the text about it is conditional. The backend release makes the recap's data reachable, so the two belong close together.
- The results file list and the recap's data need the backend release cut from `main` at 2ce26ed1 or later, so the release that asks for 27 and 9 has to be one of those.
- The policy promises an email before a change that matters to a player takes effect, and nothing sends one. The steward confirms at sign-off that OPEN has no real players, or emails them first.

## Proof

- Criteria 1 to 9: `git diff origin/main -- site/public` against The text, and each statement against its source.
- Criterion 9: `grep -nP '\x{2014}'` on the added lines finds nothing.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/`, open `/privacy/` and `/terms/` at 320 and 1280 wide, in black and ivory, and with reduced motion. Nothing overflows, and the links between the two pages and the footer links work.

Measured on `origin/main` at 3079b200: `grep -niE "recap|results file it came from"` on the policy matches only the word reCAPTCHA (three lines about the home page form), and `grep -c "usually neither"` on the Terms gives 0.
