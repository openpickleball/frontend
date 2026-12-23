# Plan: Show how ratings are spread on the Community page (issue #792)

**Status:** done

Risk tier: High. Low, raised for stateful interaction (the format switcher, Try again, two reads that settle in any order), for async reads, and for touching more than a few files and texts that say who OPEN counts. No forced trigger applies: the backend rounds, withholds and enforces sign-in, and the page only reads.

Domain skills:

- dataviz: invoke (a histogram with bars of different widths and a marker).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the chart uses the shared parts, tokens and `Section`, and adds no new visual language.
- Django, allauth, Celery, ninja, Expo, email and React skills: not applicable, nothing outside `app/` and `plans/` changes, and the app is Svelte.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: the pull request waits for a backend release whose `get_community_insights` has `rating_spread`, live in production (on 2026-12-22 the latest release is v0.2.0, which has none). The Insights plan's decision 9 also puts community charts after the pilot opens, so it waits for that too.

## Background

- The page (frontend#794) and the match charts (frontend#793) are on `main`. What is left of the issue is the spread, "You are here", and the state for a player with no settled rating.
- `GET /api/v1/insights/community` takes no parameters. `rating_spread` comes up to twice in `charts`, told apart by `rating_format` (`singles` or `doubles`, null on a match chart). Each group has `name` ("3.0 to 3.5"), `rating_from`, `rating_to` and `count`. Every published band has at least 10 players, and there are at least three.
- Bands are 0.5 wide, and a band with too few players is merged with its neighbor, so widths differ and can change each week. The first starts at 2.0 and the last ends at 8.0. A band holds its lower end, and the last one also holds 8.0.
- The rating to compare is the one the API gives, before rounding: 3.496 is in 3.0 to 3.5, though the app shows it as 3.50.
- `at_least: 40` means "40 or more". Counts are never added up or turned into shares (hard rule 2, ADR 0153 CS18 and CS19).
- Sparse: `progress` has the count so far out of 50. It is null when OPEN has enough players, but in fewer than three bands.
- Missing: the chart has no release now. That is not "too few players", and right after a deploy it can last until the next Monday.
- Counted: players in rankings, 18 or older, whose rating is `established` and not `provisional`. So a player can be marked on a chart that does not count them.
- `established` needs enough reliability and enough matches from a tournament, a league or verified rec play. Self-reported matches count toward the rating, but never make it established on their own.
- `demonstration` is true on both spreads.

## Decisions

- **One section, "How ratings are spread", first on the page,** one new line in `community-page.svelte` above the predictions. The title is the name `/community-stats` already uses for this chart. The Insights plan's "Where you sit" is too close to "Where you stand" on Insights, and is wrong for a player with no rating.
- **A Doubles and Singles switcher under the page's header,** as the Insights plan's page structure has it: the shared `FormatPicker` after How community stats work, with `addressPick` from the route, so the pick stays in `?format=` and the trail keeps it. Only the spread follows it. The predictions and match sections already say which format they cover. `CommunityPage` takes `pick` (a `FormatPick`) instead of `format`.
- **Two reads that settle together.** The section reads the charts, and the player's own ratings (`fetchRatings` with their own code), each through its own `StatRead`. It shows `LoadingState` until both have settled, so nothing moves when the second one arrives, except while the player is leaving (below). A failure of the ratings never hides the chart. The answers hold both formats, so a pick reads nothing again. The matches section keeps its own read of the same address, so that a failure of one stat never hides another.
- **The section reads the own code itself, on each load.** `ownPlayerCode(null)` asks the backend, whose session says whose code it is, and never creates a player. The section doesn't use the page's code for the trail, nor `myCode`: when the account changes on the open page, `myCode` still holds the player before at that moment. The cost is one more `GET me/player`.
- **The ratings belong to who was signed in when they were asked for.** The own read takes `session.mark()` first. Once the code is there, it asks for the ratings only if the section is still mounted, somebody is signed in, the mark is current and nobody is leaving (a sign out or an account deletion). It keeps the mark with the ratings, and a place shows only while it is current.
- **Leaving is waiting, not a failure.** While the player is leaving, or nobody is signed in, the section asks for nothing about them and has no alert. The chart shows as soon as the charts are read. If the ratings for the current mark are loaded already, the place stays. If not, "Loading your rating…" is in its spot, and the ratings are read by themselves when the sign out or deletion fails, or somebody signs in. The same player signing in again has a new mark.
- **A histogram drawn by the bands' ends.** Across: the rating, 2.0 to 8.0 (the first and last ends as sent). Up: the rounded count as sent, on an axis from 0. A bar's width is its band, so a merged band is a wide bar. The height is the count, not a count per unit of rating: that would be a number the API doesn't send, and the axis would no longer match the table. Because a wide bar can then look like more players than it is, one line says how to read it, right above the chart since frontend#893.
- **Bars in the `subtle` tone, the marker in `neutral`,** as in Where you stand: a 4px `ChartBar` at the player's exact place, as high as the plot, with "You are here" above it, lined up with the marker near an edge so that it stays inside. The words carry it, not the tone.
- **Axis labels.** Whole ratings across ("2.0", "3.0", up to "8.0"), every second one when they don't fit. Room follows the root font size, read from an invisible one rem wide element, as in the other charts. The count axis uses `valueAxis` with whole steps. Two short lines say what each direction is: "Up: players, rounded down" and "Across: doubles rating", hidden from screen readers.
- **No tooltip and no tab stops on the bars,** as in the other charts on this page: the drawing is hidden behind a caption, and the table one key press away has every value.
- **Words.** `{format}` is "doubles" or "singles".
  - Summary (replaced by frontend#893, see the end): "The most common range of doubles ratings is 3.0 to 3.5, with 120 or more OPEN players." A tie: "The most common ranges of doubles ratings are 3.0 to 3.5 and 3.5 to 4.0, with 90 or more OPEN players each." All the same: "Each range of doubles ratings has 20 or more OPEN players."
  - Your place, a second sentence of its own right under the summary: "Your doubles rating is in the 3.5 to 4.0 range, which has 80 or more OPEN players. Only you see where you are on this chart." The rating's own number is not printed, because 3.496 would read as "3.50" in "3.0 to 3.5".
  - How to read: "A taller bar has more players. A wider bar covers a wider range of ratings, because a range with too few players is joined with the one next to it."
  - Note: "As of 21 Dec 2026. Numbers are rounded down and updated once a week. The chart counts players aged 18 or older who appear in rankings and have a settled rating. A rating that just changed may not be counted until a later update."
  - The table: Rating, Players. "3.5 to 4.0 (you are here)", "80 or more". Caption: "OPEN players by doubles rating".
- **Settled means `established`,** as the API sent it. A provisional rating that is established still has a marker, as the backend's note on the issue expects. The app compares no reliability number.
- **A player with no settled rating** gets the chart with no marker, and in place of the marker's sentence:
  - No rating in the format, or an account with no player: "You don't have a doubles rating yet, so the chart doesn't show where you are."
  - A rating that is not established: "Your doubles rating is still settling, so the chart doesn't show where you are."
  - Both then say how to get one: "To get a settled doubles rating, play doubles matches in a tournament, a league or verified recreational play. Matches you record yourself can count toward your rating too, once a player on each team confirms them, but they can't settle it on their own." There is no Record a match button: pressing it is not how a rating settles.
  - The sparse state shows the same help, without ", so the chart doesn't show where you are", because it is what brings the chart closer. The missing state does not.
- **The ratings didn't load:** the chart shows with no marker, and `StatsAlert` with "Your rating didn't load, so the chart can't show where you are." and Try again, which reads only the ratings again. The marker then appears, and focus goes to the section. While they load again the chart stays, with "Loading your rating…" in place of the alert. Offline, the alert says "Your rating needs a connection." With no chart to mark (a sparse or missing one), a failure of the ratings shows nothing.
- **A rating outside the bands** (it can't happen today: ratings run from 2.0 to 8.0) has no marker and no sentence.
- **States.**
  - Loading: `LoadingState`, "Loading how ratings are spread…".
  - Error: `StatsAlert`, "How ratings are spread didn't load." and "How ratings are spread needs a connection.", with Try again, which reads both again, then focus to the section. Focus stays where it is if the player went on to something else meanwhile, such as the format switcher.
  - Missing for the picked format: `ChartUnlock`, "This chart isn't available right now." Never "too few players". No notes.
  - Sparse: "There aren't enough OPEN players with a settled doubles rating for this chart yet.", "It opens at 50 players." from `minimum`, and `progressText` ("30 or more so far.", or "We're just getting started."). With `progress: null`: "There isn't enough variety in doubles ratings to show this chart yet." only.
  - Full: the summary, your place, how to read it, the chart, See the numbers, the note.
- **Exactly one Demonstration label,** by the section title, when the shown spread is published and the API says `demonstration`. A sparse or missing chart shows no rating, so it has none.
- **A broken answer is an error,** never a guess: a spread with no `rating_format`, a group with no `rating_from` or `rating_to`, or a count with neither value or both. A published spread with no groups is taken as one that was not sent. A broken match chart must not break this section, nor the reverse.
- **Texts that are no longer true:**
  - Page intro: "Charts about OPEN as a whole. No chart names a player. Some count OPEN's players, and some count matches."
  - Community link on Insights: "See how ratings are spread among OPEN players, how many matches are played, and how OPEN's predictions turned out in a published test."
  - `/community-stats`, first lines: "One chart counts OPEN's players today: how ratings are spread. Charts by age, gender and state will come later. This page says how all of them work, so you can choose now." Then: "The Community page shows how ratings are spread, how many matches are played in OPEN, and how OPEN's predictions turned out in a published test. Only the first counts players."
  - `/community-stats`, the rest: present tense for what the rating spread does now (who is counted, no players under 18, the opt-out by "Appear in rankings", at least 10 players in a range, rounded numbers, the weekly update), "will" for the charts by age, gender and state and for the totals that anyone can see. "Who will be counted" becomes "Who is counted".
  - Profile visibility: "Some of these settings also decide whether community stats count you. Those are charts about OPEN as a whole. One counts players so far: how ratings are spread." For a player aged 13 to 17: "Community stats are charts about OPEN as a whole. Charts about players never count anyone under 18."
  - The note on Appear in rankings: "While this is off, every community chart about players leaves you out, from its next update." The notes on the other four settings are about charts that don't exist yet, so they keep "will".
  - The comments beside these texts that say no chart counts players yet.
- **The policy pages do not change** (frontend#778 collects their wording).
- **The API snapshot** is the backend's `main` at the commit named under Proof, copied whole, as earlier refreshes did. It can bring operations that no screen uses. The mocks get only what the type check needs. frontend#838's local branch refreshes the same files, so whichever merges second pulls the snapshot again.

## Acceptance criteria

1. The Community page has the section "How ratings are spread" first, for the picked format, and a Doubles and Singles switcher that keeps the pick in `?format=` and in the trail.
2. Each bar runs from its band's `rating_from` to its `rating_to`, so a merged band is wider, and is as high as its count as sent.
3. "You are here" is at the player's own rating as the API gave it. 3.496 is in 3.0 to 3.5, 3.5 is in 3.5 to 4.0, and 8.0 is in the last band. The summary's second sentence and the table name the same band.
4. A player with no rating, one with a rating that is not established, and an account with no player each see the chart, no marker, and how to get a settled rating.
5. Loading, missing, sparse (progress `at_least`, `fewer_than` and null), full and error states each have a component test. So do a failed read of the player's own ratings, and its retry.
6. No total, share, percentage or hidden count is shown anywhere. The text says "OPEN players", never "pickleball players", and never calls the number an OPEN rating.
7. Exactly one Demonstration label in the section when the spread shows, none otherwise.
8. A failure of the spread never hides the match charts or the predictions, and the reverse.
9. Signed-out visitors are sent to sign in (from frontend#794, still covered). Nothing about the player is read during a sign out.
10. Works in both themes at 320, 375 and 1280px, and at 320 and 390px with 200% text: no sideways scroll, no label that overlaps another or leaves the chart. The table opens by keyboard, axe finds nothing, and a screen reader gets the summary, the place and the table.
11. The page intro, the Community link, `/community-stats` and Profile visibility say only what is true with this chart live.
12. The full gate passes.

## Files that change

All under `app/` unless named.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts` (generated).
- `src/lib/mocks/community.ts` and `community.test.ts`: `rating_format` and the band ends on every chart, a published doubles spread with merged ends (Tamsin's 3.41 falls inside), and a sparse singles spread. Other mocks only where the new types need it.
- New in `src/lib/features/community/`: `rating-spread.ts` (pure: mapping, the band of a rating, words, rows, states), `rating-spread.svelte` (the section), `spread-chart.svelte` (the drawing), with `rating-spread.test.ts` and `rating-spread.svelte.test.ts`. From the review: `community-page-account-switch.svelte.test.ts`, `rating-spread-leaving.svelte.test.ts`, `rating-spread-left.svelte.test.ts` and `rating-spread-failed-narrow.svelte.test.ts`.
- `match-charts.ts` (export `toRoundedCount`, `countLabel`, `list` and the date format for reuse, and narrow the chart names) and `match-charts.test.ts`, `types.ts`, `services.ts` (`fetchRatingSpreads`), `index.ts` (the how-to-add note).
- `community-page.svelte` (`pick`, the switcher, the line, and the seams `fetchSpreads`, `fetchOwnCode` and `fetchOwnRatings`), `community-link.svelte`, with their tests, and `src/routes/insights/community/+page.svelte` (`addressPick`) and `+page.ts` (its comment).
- `src/lib/features/players/community-stats.svelte` with its test, `privacy-settings.svelte` and `settings.ts`.
- `src/lib/features/players/stats-alert.svelte`: the Try again label may wrap, so that a failure stays in the column at 320px with 200% text. Nothing changes at the default text size.
- `e2e/community.spec.ts`, `e2e/large-text.spec.ts`, and any e2e that quotes a changed text.
- `AGENTS.md`: the Community, How community stats work and Demonstration label bullets, and the sentence on which pages have the switcher.
- `plans/community-rating-spread/plan.md` (this file, repository root).

`src/lib/features/players/index.ts` gains one line, the export of `FormatPicker`, which no other feature used before. Everything else the section needs is exported already. The open pull request 887 changes that file too.

## Order of work

1. The API snapshot (`BACKEND_DIR=<scratch>/backend pnpm api:pull`, then `pnpm api:gen`), the mock types, and the mock spreads, test first.
2. `rating-spread.ts` and `fetchRatingSpreads`, test first.
3. The drawing and the section with every state, test first.
4. The page: the switcher, the line. Then the texts. Test first.
5. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- **The wrong band.** Comparing a rounded rating puts a player in the band above. Tests cover 3.496, an exact edge, and 8.0.
- **Words that promise too much.** Self-reported matches can't settle a rating alone. A missing chart is not "too few players". "You are here" does not mean "you are counted".
- **The two reads.** They can settle in either order, fail apart, and land after the page is left or the player signs out. Tests hold each one back with a promise.
- **Labels at 200% text on a 320px phone,** and "You are here" near either edge. A browser test checks the boxes of the texts, and e2e checks that the page doesn't scroll sideways.
- **Wide bars look bigger than they are.** Hence the how to read line. Open to Brad's review.
- **Pull request 887** changes how pages load their code. If it merges first, rebase and follow its rules.

## Proof

- Criteria 2, 3 and 6: `rating-spread.test.ts`, and `rating-spread.svelte.test.ts` for the boxes drawn.
- Criteria 4, 5, 7: `rating-spread.svelte.test.ts`.
- Criteria 1, 8, 9: `community-page*.svelte.test.ts` and `e2e/community.spec.ts`.
- Criterion 10: the box checks, `rating-spread-failed-narrow.svelte.test.ts` for the two failed reads at 200% text, `e2e/community.spec.ts`, `e2e/large-text.spec.ts`, `e2e/a11y.test.ts`, and the live drive at each width in both themes, with screenshots looked at.
- Criterion 11: `community-stats.svelte.test.ts`, the page's and the link's tests, and a read of the texts beside the policy.
- The live drive also covers failure and edge paths: a failed charts read, a failed own ratings read, a missing chart, singles (sparse, no rating), and a rating at an edge.
- Each new test file passes the type check and about ten runs, some with every core busy, before it is called done. A frozen test gets the same before it is frozen.
- Baseline on `main` at 7685bff3: `pnpm test`, 991 files and 9292 tests passed (Node 26.13.1).
- No planned test says that two inputs behave alike or that a phrase is absent on `main`, so there is nothing to measure there first.
- API snapshot taken from backend commit: 068417e1d748f46f36984d241aafca3ddaeab197 (`origin/main`, 2026-12-22).

## Change: don't call a wide range the most common one (issue #893)

Risk tier: Low. It changes the words of one pure function and the order of two elements, which tests cover fully. No read, state, contract or number changes.

Domain skills: superpowers:test-driven-development, invoke. humanizer, invoke on the new sentences only, without changing the approved ones. Others: not applicable, because no visual language, library use or backend code changes.

Approval: Brad approved the first two sentences of the first two cases below, and the move of the how to read line. The other sentences are open to his review on the pull request.

### Why

The API joins a range that has too few players with its neighbor, so ranges differ in width. The summary compared only the counts, so a range could be "the most common" only because it is wide. With 20 players from 2.0 to 3.5, 20 from 3.5 to 4.0 and 30 from 4.0 to 8.0 (made-up numbers), it named 4.0 to 8.0.

### Decisions

- The summary says which bar is tallest, which is true of the drawing, and adds a sentence when a tallest bar is wider than another bar or the tied bars differ in width. "Tallest" is the highest count as sent.
- The sentence names the chart ("in the doubles chart"), added after frontend#905 with Brad's approval: it gives the format again, and tells a screen reader that there is a chart before it hears about a bar.

| Tallest bars | Summary |
| --- | --- |
| One, wider than every other | "The tallest bar in the doubles chart is 4.0 to 8.0, with 30 or more OPEN players. It covers a wider range than the others." With one other bar: "than the other one." |
| One, wider than no other | "The tallest bar in the doubles chart is 3.0 to 3.5, with 120 or more OPEN players." |
| One, wider than some but not all | "The tallest bar in the doubles chart is 3.0 to 4.0, with 90 or more OPEN players. It covers a wider range than some of the others." |
| Several, not all, of different widths | "The tallest bars in the doubles chart are 3.0 to 3.5 and 3.5 to 8.0, with 90 or more OPEN players each. These ranges are not equally wide." |
| Several, not all, equally wide, wider than every other | "The tallest bars in the doubles chart are 3.0 to 4.0 and 4.0 to 5.0, with 90 or more OPEN players each. They cover wider ranges than the others." With one other bar: "than the other one." |
| Several, not all, equally wide, wider than some but not all | "The tallest bars in the doubles chart are ..., with 90 or more OPEN players each. They cover wider ranges than some of the others." |
| Several, not all, equally wide, wider than no other | "The tallest bars in the doubles chart are ..., with 90 or more OPEN players each." |
| All, equally wide | "Each range of doubles ratings has 20 or more OPEN players." (as before) |
| All, of different widths | "Each range of doubles ratings has 20 or more OPEN players. These ranges are not equally wide." |

- Widths come from `from` and `to`, and are compared in whole hundredths, so floating point never makes two equal ranges differ. No width is shown. No share, total or density is worked out from the counts (hard rule 2).
- `SPREAD_HOW_TO_READ` keeps its words and moves to right above the chart, after the summary and the player's place.
- The drawing, its height by count, the title and the format switcher stay.

### Acceptance criteria

1. No sentence calls a range the most common one.
2. Tests cover a tallest bar that is wide, one that is narrow, one between, each kind of tie, and all bars the same height, with equal and different widths, and widths whose floating point difference is not exact.
3. The how to read line comes before the chart, on screen and in the document's order.
4. The section still fits at 320px with 200% text, in both themes, with the longest of the new summaries.

### Files that change

`app/src/lib/features/community/rating-spread.ts`, `rating-spread.svelte`, `rating-spread.test.ts`, `rating-spread.svelte.test.ts`, `app/e2e/community.spec.ts`, and this plan. `app/AGENTS.md` says nothing about the summary's words or where the how to read line is, so it stays.

### Order of work

1. The failing unit tests for each row of the table, and a failing component test that the how to read line precedes the chart. Update the old summary sentence in the component test and in `e2e/community.spec.ts`.
2. `spreadSummary`, then the move in `rating-spread.svelte`.
3. The full gate and the live drive.

### Risks

- A second sentence that is false for some mix of widths. Each case has a test.
- "Tallest bar" says little to a screen reader, which gets no drawing. The sentence names the chart, and the caption and the table carry the values.

### Proof

- Criteria 1 and 2: `rating-spread.test.ts`. Criterion 3: `rating-spread.svelte.test.ts`.
- Criterion 4: `e2e/large-text.spec.ts` for the page, and a live drive with the wide tallest bar at 320px and 200% text in both themes.
