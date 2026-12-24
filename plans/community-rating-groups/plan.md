# Plan: Show ratings by age and by gender on the Community page (issue #801)

**Status:** done

Risk tier: Medium. Low, raised once for touching more than a few files and for texts that say who OPEN counts. No forced trigger applies: the backend rounds, withholds and enforces sign-in, and the page only reads.

Domain skills:

- dataviz: invoke (a range bar with a median mark).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the charts use the shared parts, tokens and `Section`, and add no new visual language.
- Django, allauth, Celery, ninja, Expo, React and email skills: not applicable. Only `app/` and `plans/` change, and the app is Svelte.

Approval: this was an autonomous run. Brad has not reviewed this plan or the wording. Both are open to Brad's review on the pull request.

## Background

- `GET /api/v1/insights/community` sends `ratings_by_age` and `ratings_by_division`, each once for singles and once for doubles (backend#733, merged in backend#781). The schema on `main` already has them, and equals `openapi/openapi.json` on the backend's `main` at 20f8c5f8, so it needs no refresh.
- Each group has `name`, `size` ("20 to 49"), `median`, `middle_low` and `middle_high` (rounded to 0.1), and `count: null`. Age names are text such as "18 to 29" or "60 and over", and merge, so there is no fixed list. Divisions are `mens` and `womens`.
- `note` is set on a published `ratings_by_division`. `progress` is always null on both charts, and a sparse one never says which group was short.
- They are released once a month, so `released_on` differs from the other charts.
- Production may not send them yet (latest backend release v0.2.0, 2026-12-19). After this and the backend release are live, they can be missing until their first monthly release.

## Decisions

- **One section, "Ratings by age and gender",** right after "How ratings are spread", because both follow the Doubles and Singles switcher. It holds two `ChartGroup`s, "By age" and "By gender", from one read of its own (`fetchRatingGroups`, `StatRead`), as `match-charts.svelte` does. So it has at most one Demonstration label, and a failure of it hides no other stat, nor the reverse.
- **"Gender" in the titles, "Men's division" and "Women's division" on the rows.** The setting that leaves a player out is named Gender, and How community stats work says "the chart by gender" (`AGENTS.md`).
- **The format pick chooses the charts** and reads nothing again, because the answer holds both formats.
- **The drawing** (`rating-groups-chart.svelte`): one row per group, in the order sent. The group's name on a line of its own, and under it a bar from `middle_low` to `middle_high` in the `subtle` tone, with a 4px `neutral` mark at the median, higher than the bar. The name is always above the bar, so it fits at 320px with 200% text with no second layout. Across the bottom, a rating axis from `valueAxis` with the steps 0.5, 1 and 2, `toFixed(1)`, grid lines beside the bars only, so none runs through a name, and "Across: doubles rating". It doesn't start at 0, because a position is read, not a length. When both ends of the middle half are equal, only the mark is drawn. Room for words follows the root font size, read from an invisible one rem wide element, as in the other charts here. The drawing is hidden from screen readers and has no tab stop: the summary, the caption and the table say the same.
- **A broken answer is an error,** never a guess: a chart with no `rating_format`, or a group without `size`, `median`, `middle_low` or `middle_high`. A published chart with no groups counts as one that was not sent. Only these two charts are looked at, so another broken chart doesn't break this section.
- **Nothing is worked out:** no difference, no share, no total, no overlap (hard rule 2).
- **No player's own place.** That is "Standing in my group", a later item in the Insights plan.
- **States.** The Insights plan's table hides these charts from the page while they are empty. The API's own document, written later, asks to say that a missing chart is not available, which the other charts here do too. This follows the API.
  - Loading: `LoadingState`, "Loading ratings by age and gender…".
  - Error: `StatsAlert`, "Ratings by age and gender didn't load.", "Ratings by age and gender need a connection.", with Try again, then focus to the section, as in `match-charts.svelte`.
  - Neither chart for the picked format: `ChartUnlock`, "These charts aren't available right now.", with no groups under it.
  - One missing: its group with `MATCH_CHART_MISSING`, "This chart isn't available right now."
  - Sparse: `GROUP_WITHHELD`, "Not enough players yet to show this without pointing at someone.", which the Insights plan gives for these charts, and the note "As of 1 Dec 2026." No progress, and nothing about which group.
- **Words.** `{format}` is "doubles" or "singles".
  - How to read, once above the two groups, when at least one is full: "The line in each bar is the median: about half of the group's players are rated at or under it. The bar covers the middle half of the group's players. A difference between groups doesn't mean that age or gender causes it."
  - Summary by age: "The median doubles rating runs from 3.1 (60 and over) to 3.6 (30 to 39)." Ties are listed with `list`: "to 3.6 (18 to 29 and 30 to 39)". All equal: "The median doubles rating is 3.4 in every age group."
  - Summary by gender: "The median doubles rating is 3.6 in the men's division and 3.3 in the women's division." With any name the page doesn't know, the form for age, with that name as sent and the names of the rows for the others, and "in every group" when all are equal.
  - Note by age: "As of 1 Dec 2026. Age is as of January 1, 2026. Players who hide their age are left out." The year is the year of `released_on`.
  - Note by gender: "As of 1 Dec 2026." and then the API's `note`, as sent.
  - Section note, last, when at least one is full: "Numbers are rounded and updated once a month. The charts count players aged 18 or older who appear in rankings and have a settled rating. An age group with too few players is joined with the one next to it, so the age groups can change."
  - Table columns: "Age" or "Division", "Players" (`size` as sent), "Median", "Middle half" ("3.0 to 3.9"), each rating with one decimal. Captions: "OPEN players' doubles ratings by age", "OPEN players' doubles ratings by gender".
- **Texts that change with it.** Present tense for age and gender, "will" for state and for the totals that anyone can see.
  - Community link on Insights: "See how ratings are spread among OPEN players, how they vary by age and gender, how many matches are played, and how OPEN's predictions turned out in a published test."
  - How community stats work, first lines: "Three charts count OPEN's players today: how ratings are spread, ratings by age and ratings by gender. A chart by state will come later. This page says how all of them work, so you can choose now." Then: "The Community page shows how ratings are spread, how they vary by age and gender, how many matches are played in OPEN, and how OPEN's predictions turned out in a published test. Only the charts of ratings count players."
  - Who is counted: "The chart by age uses your age on January 1, so it first counts you the year after you turn 18." and "A chart by age or gender counts you only while other signed-in players can see that detail about you. A chart by state will work the same way."
  - When it takes effect: "Charts by age and by gender: updated once a month. A chart by state will be too."
  - Small groups: "A range of ratings shows only with at least 10 players. A group by age or gender shows only with at least 20, and a group by state will need at least 20 too. Numbers are rounded."
  - Profile visibility, intro for an adult: "Some of these settings also decide whether community stats count you. Those are charts about OPEN as a whole. Three count players so far: how ratings are spread, ratings by age and ratings by gender."
  - Notes on Gender and Age: "While this is hidden, the community chart by gender leaves you out, from its next update." and the same "by age". The two notes about state keep "will".
- **The policy pages do not change** (frontend#778 collects their wording, and gets a comment).
- **No cookie, storage name or third-party script is added.**

## Acceptance criteria

1. The Community page has the section "Ratings by age and gender" second, with a median and a middle half for each group of the picked format, as sent.
2. Divisions read "Men's division" and "Women's division".
3. The text says that players who hide their age or gender division are left out.
4. Merged age bands read as sent ("18 to 39", "60 and over"), with no fixed list in the code.
5. The text says that a difference doesn't mean that age or gender causes it, and nothing says or suggests a cause.
6. Loading, missing (both, and one), sparse, full and error states each have a component test. The sparse text gives no progress and doesn't say which group is short.
7. A failure of this section hides no other stat, and the reverse. An answer with neither chart shows "These charts aren't available right now." and leaves the rest of the page as it is.
8. Exactly one Demonstration label in the section when a chart shown is a demonstration, none otherwise.
9. Works in both themes at 320, 375 and 1280px, and at 320px with 200% text: no sideways scroll, no label that overlaps another or leaves the chart. The tables open by keyboard, axe finds nothing, and a screen reader gets the summaries and the tables.
10. The Community link, How community stats work and Profile visibility say only what is true with these charts live.
11. Home's first download does not grow, and the full gate passes.

## Files that change

All under `app/` unless named.

- New in `src/lib/features/community/`: `rating-groups.ts` (pure: mapping, words, tables), `rating-groups.svelte` (the section), `rating-groups-chart.svelte` (the drawing), `rating-groups.test.ts`, `rating-groups.svelte.test.ts`.
- `src/lib/features/community/`: `types.ts` (`RatingGroups`, and `MatchChartName` leaves out the two charts), `services.ts` (`fetchRatingGroups`), `community-page.svelte` (one line, a `fetchGroups` seam, comments), `community-link.svelte`, `index.ts` (its comment), `match-charts.ts` (the comment on `toRoundedCount`), and the tests of these. Tests that render `CommunityPage` pass the new seam.
- `src/lib/mocks/community.ts` and its test: the four charts after the spreads, singles then doubles for each, `released_on: '2026-12-01'`. Doubles is published, with a merged "60 and over". Singles is sparse with `progress: null`.
- `src/lib/features/players/`: `community-stats.svelte`, `privacy-settings.svelte`, `settings.ts`, with `community-stats.svelte.test.ts`, `settings.test.ts` and `privacy-gender-age.svelte.test.ts`.
- `e2e/community.spec.ts` (the new section, the counts of tables and Try again), `e2e/large-text.spec.ts`, `e2e/profile.spec.ts`, and any e2e that quotes a changed text.
- `AGENTS.md`: small edits only, in the Community and How community stats work bullets, the Demonstration label list, the sentence on which stats follow the switcher and the sentence on the community notes. frontend#918 edits this file at the same time.
- `plans/community-rating-groups/plan.md` (this file, repository root).

## Order of work

1. The mock charts and `rating-groups.ts` with `fetchRatingGroups`, test first.
2. The drawing and the section with every state, test first.
3. The page's line, then the texts, test first.
4. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- **Words that suggest a cause, or a ranking of people.** Summaries only name medians. No "better", "best", "stronger" or "highest".
- **A merged or unknown name.** It is printed as sent. A test uses names that appear nowhere in the code.
- **Labels at 200% text on a 320px phone.** A browser test checks the boxes of the texts.
- **Production without the charts.** Covered by criterion 7. How community stats work names the charts then, though they show as not available for a while. The planned order is to put both releases live together.

## Proof

- Criteria 2, 3, 4, 5: `rating-groups.test.ts`. Criteria 1, 6, 8: `rating-groups.svelte.test.ts`, with the boxes drawn. Criterion 7: `community-page.svelte.test.ts` and `e2e/community.spec.ts`.
- Criterion 9: a component test of the text boxes at 320px and 200% text, `e2e/community.spec.ts`, `e2e/large-text.spec.ts`, `e2e/a11y.test.ts`, and the live drive in both themes at each width, with screenshots looked at.
- Criterion 10: the players tests. Criterion 11: `pnpm check:size`, compared with `main`.
- The live drive also covers: singles (sparse), an answer with neither chart, one with one chart, a failed read and Try again.
- No planned test says that two inputs behave alike or that a phrase is absent on `main`, so there is nothing to measure there first.
