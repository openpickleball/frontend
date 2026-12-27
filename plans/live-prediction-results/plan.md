# Plan: Show live prediction results and the upset rate (issue #803)

**Status:** done

Risk tier: Medium. Low, raised one tier for charts that a unit test cannot fully exercise (SVG layout, 320px, both themes, large text). It touches several files, but it only adds, it only reads, and most of the files are tests, mocks and text, so it is not High.

Domain skills:

- dataviz: invoke (a second predicted against actual chart, and bars of a rate).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the charts use the shared parts, tokens and `Section`.
- claude-api, Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/insights/predictions` now also sends `live_predictions` and `upset_rate` (backend#735, merged in backend PR 861, ADR 0164, not in a backend release yet). The contract is in the backend's `openapi/openapi.json` on `main`. Compared with our snapshot on 2026-12-26, only this path and its schemas differ.
- Each of the two is null, or has `status` (`published` or `sparse`), `released_on`, `methods_version`, `demonstration`, `engine_version`, `parameters_version`, `progress`, `matches`, `method` and `groups`. A group has `chance_from`, `chance_to`, `predicted_chance`, `win_rate` (fractions, rounded to 0.01) and a rounded `matches`. In `upset_rate`, `win_rate` is the share of upsets.
- `live_predictions` always has ten groups (0 to 100%), and `upset_rate` five (0 to 50%). A group under 20 matches has `matches.fewer_than: 20` and null rates, and can hold no match at all.
- The section "How our predictions turned out" (frontend#794, `plans/prediction-results/`) shows the published test from the same address.

## Decisions

- **A section of its own, right after the published test:** "Predictions in OPEN's matches" (`LivePredictions`). It has its own read of the same address, as the three sections on `insights/community` do, so a value one of them can't read never hides the other. The two results also never share a label, a table or a summary, because their engine settings differ.
- **Two groups in it** (`ChartGroup`): "How often predictions came true", then "How often the underdog wins".
- **An intro,** when at least one chart is published: "These are matches recorded in OPEN, not the published test above. The engine settings differ, so don't compare the two."
- **States, for each chart on its own:**
  - Null, or not sent (a backend from before the change): "This chart isn't available right now." (`MATCH_CHART_MISSING`). Never a word about too few matches. When both are null the section says only "These charts aren't available right now."
  - Sparse: "There aren't enough predicted matches for this chart yet.", "It needs 200 predicted matches." (`progress.minimum`), and the progress as sent ("30 or more so far.", or "We're just getting started."). Then "As of 7 Dec 2026." No engine version, because none is sent.
  - Published: the chart. Loading and error are for the section, as in its neighbors.
- **Always the date,** in every state that has one, and no promise of a next one. The note under a published chart: "Based on 200 or more matches, as of 7 Dec 2026. Rating engine 1.0.0." The engine part is left out only if the API sends null there. `parameters_version` and `methods_version` are not shown: they are fingerprints that say nothing to a player.
- **How often predictions came true** is the existing `PredictionChart`: a dot per group on the dashed diagonal. It has no 95% ranges, because none are sent, so the ranges become optional in the chart. A group with null rates has no dot. A line under the chart says so when there is one: "7 of 10 groups have fewer than 20 matches, so they have no dot." The table lists every group.
- **Its summary** is the published test's `predictionSummary` over the groups that have rates, with "of 8 groups" counting only those. It compares the two values sent and works out no rate. `HOW_TO_READ` stands under the chart. No sentence there takes a side.
- **How often the underdog wins** is bars by chance (`CountBars`), on a fixed 0 to 100% scale, so a 30% bar is not drawn as a full one. `CountBars` needs no new option for it: its scale never ends below 1, and a test pins the lengths. A group with no rate has the words "Fewer than 20" and no bar. A line says what they are: '"Fewer than 20" is a number of matches, too few to show a percentage.' (straight quotes, as in the rest of the app) It shows only when there is such a group.
- **Its summary:** "The underdog won 18% of matches when its chance was 10% to 20%, and 46% when it was 40% to 50%.", from the lowest and the highest group with a rate, or one of them when there is only one. Then a line: "The underdog is the team the engine gave the lower chance to win." There is no overall upset rate, because the API sends none and the app may not work one out.
- **If no group has a rate** (the backend's limits make it impossible today): "Every group has fewer than 20 matches.", with the table and no drawing.
- **Tables** behind See the numbers: Chance given, Average chance, Won (or Upsets), Matches. Every group shows, lowest first. A null rate is "Not shown", and the count is "Fewer than 20" or "110 or more".
- **The method** is the API's own sentences, word for word and in order, in a closed `Disclosure` per chart, "How this chart is made", with the chart's title as its hidden `about`. There are 7 or 8 long items per chart and most are in both, so in the open they would bury the charts. What a player needs to read a chart (the date, the count, the engine version, the 20) stays in the open. A sparse chart has none.
- **One label** by the section title, only while a published chart says `demonstration`: "Pilot results", with "These numbers show how chances worked out from pilot ratings turned out in matches recorded in OPEN. They aren't ratings, and they may change as we refine the system." The published test keeps "Test results".
- **Counts are never added up.**
- **Text elsewhere that becomes untrue or incomplete:** the sentences in `community-link.svelte` and `community-stats.svelte` that say predictions are shown "in a published test" become "in a published test and in OPEN's own matches". "What you can't opt out of" on How community stats work also says that the charts of predictions in OPEN's matches count matches whoever played them, and show a percentage only for a group of 20 matches or more. It doesn't say "the same way", because these charts count only matches that counted toward ratings.
- **Policy pages don't change here.** The wording is already collected on frontend#778.
- **No release order.** With an older backend the section says the charts aren't available, which is true.

## Acceptance criteria

1. The Community page shows OPEN's own prediction results in a section right after the published test, which stays as it is.
2. It shows how often the underdog wins, by the chance the engine gave.
3. Each published chart shows its engine version, its match count as "N or more" and its release date.
4. Loading, empty (null), sparse, full and error states each have a component test, also with one chart in one state and the other in another. An answer without the two fields reads as null.
5. A group with fewer than 20 matches says "Fewer than 20" in the table, has no dot and no bar, and never shows as zero. A true 0% shows as "0%".
6. The API's method sentences are there word for word. Nothing adds up counts or works out a hidden value.
7. A poor result shows like any other. No copy calls the engine accurate or proven.
8. One label in the section, only with a published demonstration chart.
9. Works in both themes at 320, 375 and 1280px, by keyboard and with a screen reader, with no sideways scroll, there or at 320 and 390px with 200% text. axe finds nothing.
10. The Community link and How community stats work say what is true with these charts live.
11. The full gate passes.

## Files that change

All under `app/`.

- `src/lib/api/schema/open.json` and `src/lib/api/generated/`: pulled from the backend's `main` (`git show origin/main:openapi/openapi.json`, not from the backend's working tree, which is on another branch), then `pnpm api:gen`.
- `src/lib/features/community/`: new `live-predictions.ts`, `live-predictions.svelte` and their tests. `types.ts` (`LiveChart`, `LiveGroup`), `services.ts` (`fetchLivePredictions`), `prediction-chart.svelte` (optional range), `predictions.ts` (looser parameter types for the shared helpers), `count-bars.svelte` (half a rem more room for the labels, because "40% to 50%" ran into its bar) and a test for it, `community-page.svelte` (one line and its test seam), `community-link.svelte`, `index.ts` if its notes need it, `pilot-rating.svelte.test.ts`, `community-page*.test.ts`.
- `src/lib/features/players/community-stats.svelte` and its test.
- `src/lib/mocks/predictions.ts` and its test: both charts published, released 2026-12-07 (older than the other charts, on purpose), engine `1.0.0`, with the backend's method sentences.
- `e2e/community.spec.ts`, `e2e/large-text.spec.ts` (counts of tables, dots and bars, scoped to a section, and the new section).
- `AGENTS.md` (the Community item and the Demonstration label item).

Mock values, live: 0 to 10% fewer than 20; 10 to 20% 0.16, 0.20, 20; 20 to 30% 0.25, 0.22, 40; 30 to 40% 0.35, 0.36, 70; 40 to 50% 0.45, 0.45, 100; 50 to 60% 0.55, 0.52, 110; 60 to 70% 0.65, 0.62, 60; 70 to 80% 0.74, 0.78, 40; 80 to 90% 0.84, 0.85, 20; 90 to 100% fewer than 20. `matches` 460. Upsets: 0 to 10% fewer than 20; 10 to 20% 0.16, 0.18, 40; 20 to 30% 0.26, 0.22, 80; 30 to 40% 0.35, 0.37, 130; 40 to 50% 0.45, 0.46, 200. `matches` 450.

## Order of work

1. Schema, types, mock, mapping and words, with their unit tests.
2. The `PredictionChart` change, with the published test's tests unchanged and green.
3. The section with every state, the page, the label.
4. The two texts elsewhere, e2e, `AGENTS.md`.
5. Gate and live drive.

## Risks

- **Reading a null as zero.** The mapping keeps null, and every use of a rate has to handle it.
- **Tests that count marks on the whole page** (`prediction-group`, `chart-numbers`, `count-row`, Try again) change with a second section on the same address. Scope them, don't only raise numbers.
- **Overclaiming, or comparing with the published test.** The copy test covers the new files by its glob.
- **Merge conflicts** with open pull requests 981 and 983 in `AGENTS.md` and `e2e/large-text.spec.ts`. Both are additions elsewhere in those files. This branch stays out of `ui/chart/`.

## Proof

- Criteria 1, 9: `e2e/community.spec.ts`, `e2e/large-text.spec.ts`, and the live drive in both themes at 320, 375 and 1280px.
- Criteria 2 to 6, 8: `live-predictions.test.ts`, `live-predictions.svelte.test.ts` (dot and bar places read from the drawn SVG), `pilot-rating.svelte.test.ts`.
- Criterion 7: `copy.test.ts`, and a test where every group misses.
- Criterion 10: `community-link.svelte.test.ts`, `community-stats.svelte.test.ts`.
- Baseline before any change: the Community and prediction mock tests pass (20 files, 327 tests).
