# Plan: Add the summary, number table, and unlock states every chart uses (issue #787)

**Status:** done

Risk tier: High. Low, raised one tier each for interactive UI a unit test cannot fully exercise (a disclosure, keyboard, screen reader, 320px), altering the existing rating history chart, and more than a few files. No forced-High area.

Domain skills:

- dataviz: invoke (summary sentence, data table, empty and sparse states).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, screen reader names, 320px).
- context7 (Svelte 5): invoke only for an API the repo does not already use.
- humanizer: invoke on every new player-facing string.
- frontend-design, impeccable: not applicable, because the parts reuse the existing tokens, `Section`, `Table` and link styles and add no new visual design.
- Django, allauth, Celery, ninja, Expo, email skills: not applicable, nothing outside `app/` changes.

Approval: a backlog run (no human pause). The wording follows the approved Insights plan (backend `docs/insights/03-proposal.md`, "Data reality plan" and "Visual rules"); the one new sentence is the rating history summary below.

## What is already done

- #786 (PR #813) split the rating chart into shared parts under `app/src/lib/ui/chart/`. It has no summary, no table, no unlock state and no "How this works" link.
- #791 (PR #832) added the reliability strip and the level in the caption, tooltip and point names. It has no table, so its data is not yet in a table.
- An older "Show as table" (later a Chart | Table switch) was removed on 2026-12-06 (`plans/profile-insights/plan.md`: "the rating chart alone, no Chart or Table switch"). The Insights plan approved on 2026-12-20 asks for "a table behind See the numbers" under every chart. This is a disclosure under the chart, not a switch: the chart always shows. `app/AGENTS.md` keeps "no Chart or Table switch" and adds the disclosure.

## Acceptance criteria

1. New shared parts in `app/src/lib/ui/chart/`, exported from its `index.ts`, that every chart uses:
   - `ChartSummary`: one plain sentence, the chart's main point in words, shown above the chart (visible, `max-w-md`).
   - `ChartNumbers`: a native `<details>` disclosure whose `<summary>` reads "See the numbers", holding the shadcn `Table` (`#lib/ui/table`) with a caption, column headers (`th scope="col"`), and the first cell of each row as a row header (`th scope="row"`). It takes `caption`, `columns` (key, label, `align` start or end) and `rows` (a key and one string per column). Closed by default. It draws only the strings it is given.
   - `ChartHowLink`: a "How this works" link with an arrow, styled like `SectionLink`. Given an absolute `https://` address, it opens in a new tab with `target="_blank" rel="noopener"` and the shared `NEW_TAB` hidden text from `#lib/ui/legal.js`; given an app path, it is a plain link.
   - `ChartUnlock`: the empty and sparse states (Insights plan, "Data reality plan"). It shows one sentence (`text`), an optional sentence on what unlocks the rest (`unlock`), an optional action link drawn as an outline button (`action: { href, label }`, for "Record a match"), and optional community progress (`progress: { atLeast: number | null }`). No ghost chart.
   - `ChartSection`: a `Section` (title, tag, aside, info passed through) with `state` `'empty' | 'sparse' | 'full'`. Empty and sparse draw `ChartUnlock` from its `unlock` props. Full draws `ChartSummary`, the chart (`children`), `ChartNumbers` and, when given, `ChartHowLink`, in that order. Sparse may also draw the chart when the caller passes it (a chart that shows "what exists, such as one dot").
   - Pure helpers in `app/src/lib/ui/chart/unlock.ts`: `COMMUNITY_START = "We're just getting started."`, `GROUP_WITHHELD = 'Not enough players yet to show this without pointing at someone.'`, and `progressText(atLeast: number | null): string` that returns `COMMUNITY_START` for `null` and `"${atLeast} or more so far."` for a number, with the number written exactly as sent (no rounding, no arithmetic; `String(atLeast)`; whole numbers only come from the API).
2. The table and the chart come from the same values. In the rating history chart, the table's rows are the changes in the shown format and range (`shown.rows`), the same array the points, line, strip and caption are drawn from, newest first. Columns: Date (row header, `formatRecordedAt`), Rating (`formatRating(value)`; empty for a removal), Change (`changeText(row)`), Reliability (`LEVEL_LABELS[reliabilityLevel]`; empty for a removal, like the All changes rows). A change in the range picker changes the table too. The caption is "{Format} rating changes, newest first".
3. The reliability strip's data (#791) is covered: every row's Reliability cell is the level the backend sent with that change, the same value the strip and the point names use. No reliability number anywhere.
4. The rating history chart shows a `ChartSummary` above the plot, from the plotted changes in the shown range, as sent, with no arithmetic: one point, "The Doubles rating was 3.40 on 14 Nov 2026."; more, "The Doubles rating was 3.40 on 3 Aug 2026 and 3.62 on 18 Dec 2026." (first and last plotted change; dates as `formatRecordedAt` writes them, so September is "Sept"). The sr-only figure caption stays as it is.
5. The rating history chart ends with a `ChartHowLink` to `https://openpb.org/#how` (the site's "How it works" section), a new constant `HOW_RATINGS_WORK_URL` next to the other openpb.org addresses in `#lib/ui/legal.ts`. It opens in a new tab.
6. The rating history's empty states (no change at all, nothing in the picked format, only breakdown changes) render through `ChartUnlock`, with their existing text unchanged, and adds the unlock line "The chart starts with the first match that counts." (no "you", so it fits any player's page) only when it is known that nothing has counted: the read was complete (not cut at 500) and the history holds no change at all in what the state is about, removals included (a removal means matches counted before). For a picked format that is any change of that format; otherwise any Singles or Doubles change. One pure helper, `nothingCounted` in `rating-history-chart.ts`, holds the rule. The "in the latest 500." state never adds it. Its sparse state is the chart with what exists (one point), as today.
7. Community progress is shown only as the API sends it: `progressText` and `ChartUnlock` never round, add, or compare the number; `null` says "We're just getting started.". Covered by unit tests with numbers such as 30, 31 and 1234 printed unchanged.
8. The section keeps its one Demonstration label. Nothing new is labeled an OPEN rating.
9. Works in both themes, at 320, 375 and 1280 pixels, with the root font at 200% at 320px (`e2e/large-text.spec.ts` style: no sideways page scroll; a wide table scrolls inside its own box), by keyboard (the disclosure opens with Enter and Space; the link is reachable), and with a screen reader (the table has a caption, column headers and row headers; axe passes with the disclosure open).
10. `app/AGENTS.md` names the new parts and the rule "every chart has a one-sentence summary, a table behind See the numbers built from the same values, an empty or sparse state that says what unlocks it, and, where there is one, a How this works link". The `PlayerRatingHistory` and `RatingHistoryChart` doc comments say the table is a disclosure under the chart, not a switch.

## Files that change

- New: `app/src/lib/ui/chart/chart-summary.svelte`, `chart-numbers.svelte`, `chart-how-link.svelte`, `chart-unlock.svelte`, `chart-section.svelte`, `unlock.ts`, `unlock.test.ts`, a fixture `chart-section-fixture.test.svelte` and `chart-section.svelte.test.ts` (and `chart-numbers.svelte.test.ts` if clearer).
- `app/src/lib/ui/chart/index.ts`: export the new parts, types (`ChartColumn`, `ChartRow`, `ChartState`) and helpers; update its doc comment.
- `app/src/lib/ui/legal.ts`: `HOW_RATINGS_WORK_URL`.
- `app/src/lib/features/players/rating-history-chart.ts`: pure `historySummary(rows, format)` and `historyTable(rows)` (columns and rows for `ChartNumbers`), with tests in `rating-history-chart.test.ts`.
- `app/src/lib/features/players/rating-history-chart.svelte`: summary above the frame, `ChartNumbers` and `ChartHowLink` after the key, empty texts through `ChartUnlock`.
- `app/src/lib/features/players/player-rating-history.svelte`: doc comment.
- Tests: a new `rating-history-chart-numbers.svelte.test.ts` (summary, table rows match the points, range change updates the table, removal row, reliability column, link), plus updates to existing chart tests only where a new element changes a count they assert (never weaken an assertion).
- `app/e2e/insights.spec.ts`: open "See the numbers" on Insights, check rows against the points, both themes, 320, 375, 1280, keyboard, axe; `app/e2e/large-text.spec.ts` if it does not already cover the opened table.
- `app/AGENTS.md`: the chart bullet and the Insights bullet.
- This plan.

## Order of work

1. Plan commit.
2. `unlock.ts` and its unit tests (red, then green).
3. `ChartSummary`, `ChartNumbers`, `ChartHowLink`, `ChartUnlock`, `ChartSection`, with the fixture and component tests (red first).
4. `historySummary` and `historyTable` unit tests, then the helpers.
5. Wire the rating history chart; component tests; fix existing tests only where a count legitimately changed.
6. e2e on Insights and large text.
7. Docs: `app/AGENTS.md`, comments, tick this plan.
8. Full gate: in `app/`, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, then `E2E_PORT=<free port> pnpm e2e`.

## Risks

- Existing tests that count links, tables or text in the rating history section may break (the old table tests are gone, but e2e and component tests may count links inside the section: the new "How this works" link is one more). Update a count only where the new element explains it.
- `players.spec.ts` "shows reliability only inside the rating tiles" scans for reliability text; the closed `<details>` content is in the DOM. Check what it asserts and keep it true (levels are words, never numbers).
- The 500-change cap: the table could hold up to 500 rows. It is closed by default, so it costs DOM only. Accept, and say so.
- Copy: the wording check in `reliability-copy.test.ts` scans files mentioning "reliab"; new copy must not use "accurate", "accuracy", "trust" or "confidence".
- The chart must not compute: the summary and table print values as sent, picked by position only (first and last plotted).

Not chosen: links in the table (the points and All changes already link each match); a Chart | Table switch (the maintainer removed it on 2026-12-06); a shadcn Collapsible (the platform `<details>` does it).

## Proof

- Criterion 1, 7: `unlock.test.ts`; `chart-section.svelte.test.ts` (each state, the disclosure closed then open by keyboard, table roles and headers, the external link's target and hidden text, progress printed as sent).
- Criteria 2, 3, 4: `rating-history-chart.test.ts` for the helpers; `rating-history-chart-numbers.svelte.test.ts` comparing each table row with the matching point's accessible name, after a range change too, and a removal row.
- Criterion 5, 6, 8: component tests (link href and new tab, empty texts unchanged, one Demonstration label).
- Criterion 9: e2e on Insights in both themes at 320, 375 and 1280, keyboard, axe with the table open; large text at 320.
- Live drive (High): `pnpm dev` with mocks, Insights as the mock player and as another player: open and close See the numbers by keyboard, change the range and see the table follow, Singles and Doubles, the empty state, both themes, 320, 375 and 1280, and a failure path (the history load error still shows its alert with no table).
- Measured on the default branch: no "behave alike" or "phrase absent" test asserts a current behavior of `main` (the summary, table and link are new).

## Steps

- [x] Shared parts and helpers
- [x] Rating history wired
- [x] e2e
- [x] Docs

## Decisions

- 2026-12-21: "See the numbers" is a `<details>` under the chart, not a Chart | Table switch, so the 2026-12-06 rule "the rating chart alone, no switch" still holds and the 2026-12-20 Insights plan's table is met.
- 2026-12-21: the rating history's "How this works" goes to openpb.org's "How it works" section, the plain-language explanation that exists today.
- 2026-12-21: the summary names the first and last plotted values with their dates and says nothing about up or down, so the app works nothing out.
- 2026-12-21: progress says "N or more so far." for the API's `progress.so_far.at_least`, which is a floor; "More than N" could be false when the count is exactly N.
