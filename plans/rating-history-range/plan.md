# Plan: Add a time range picker to the rating history chart (issue #566)

**Status:** done

Risk tier: Medium. Low, raised one tier for stateful UI a unit test cannot fully cover (a select whose pick lives in the address next to `?format=` and `?preview=1`, and whose options change with the format and the data). It adds behavior rather than changing it (All time is the default and shows what the chart shows today), touches no API contract, auth or storage, and filters points by date only.

Domain skills:

- dataviz: invoke for the range control and the filtered chart (axis, empty state).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (label, keyboard, 320px).
- frontend-design, impeccable: not applicable because the control is the existing `NativeSelect` with existing tokens, no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because no backend change.

## Goal

A player who has played for a while can narrow the Insights page's Rating history chart to All time, 1 year, 6 months, 3 months or 1 month, and the pick stays in the address.

## Acceptance criteria

1. A `NativeSelect` (`src/lib/ui/native-select/`) with a visible label "Time range" sits above the chart in the Rating history section on Insights, with the options All time, 1 year, 6 months, 3 months and 1 month, in that order. It opens on All time, which shows exactly what the chart shows today.
2. A range keeps only the changes the backend sent whose `recordedAt` is on or after the cutoff: now minus 12, 6, 3 or 1 calendar months, in the device's time zone, with the day clamped to the end of a shorter month (31 March minus 1 month is 28 or 29 February). All time has no cutoff. Nothing works out a rating or any other figure (hard rule 2): the chart plots the kept changes' `value` and `delta` as sent. The y axis, the first and last date labels, the points, the tooltip, the roving tab stop and the figcaption count follow the kept changes.
3. Ranges are compared on the plotted points (live updates and recounts) of the format the chart shows. All time is always offered. A shorter range is offered only when it keeps fewer plotted points than the next longer range (1 month against 3 months, 3 months against 6 months, 6 months against 1 year, 1 year against All time), so a range that would show the same as a longer one is hidden. When only All time is offered, the select is not shown at all.
4. The pick is kept in the address as `?range=1y`, `6m`, `3m` or `1m`. All time leaves it out, and any other value reads as All time. It lives with `?format=` and `?preview=1` (order: `format`, `range`, `preview`). A pick replaces the history entry, as the format pick does. It survives a reload, a shared link, Back and Forward, and a format pick (picking Singles keeps `?range=`). Links to other pages (All changes, Partner stats, the breadcrumb) do not carry it.
5. The address may name a range that is not offered for the data shown (it shows the same as a longer one, or the format changed). Then the chart and the select show the shortest offered range longer than it, which keeps the same plotted points, and the address keeps the player's pick until they pick again, so it comes back for a format where that range is offered.
6. The empty case: an offered range with no plotted point in the shown format shows a line in place of the chart, and the select stays so the player can pick a longer range. When the range holds no change of any kind in the format, the line is "No Doubles rating changes in the last month." (or "Singles", and "last 3 months", "last 6 months", "last year"). When it holds changes but none is plotted (only a removal), the line is "Nothing to chart in the last month." (or "last 3 months", "last 6 months", "last year"), since saying no change was recorded would be false. The "All matches were counted again" note (newest change removed) still reads the whole history, not the range.
7. A range pick clears a hovered or focused point, as a format pick does, so no point kept from the last range shows.
8. Tests cover each range, the offered rule, the fallback, the empty case and the address: units for the helpers, browser tests for the chart, and an e2e on the mocks with a fixed clock (pick, address, reload, format pick keeps the range, empty case).
9. The select fits a 320px screen with no horizontal scroll, works by keyboard, and reads well in both themes.

## Files that change

- `app/src/lib/features/players/chart-range.ts` (new) and `chart-range.test.ts` (new): `ChartRange` (`'all' | '1y' | '6m' | '3m' | '1m'`), `CHART_RANGES` (order and labels), `RANGE_PARAM = 'range'`, `parseRange`, `withRange(query, range)` (adds `range=` to a query that may be empty or start with `?format=`), `rangeCutoff(range, now)`, `inRange(changes, range, now)`, `offeredRanges(plotted, now)`, `shownRange(picked, offered)`, and the two empty texts (`rangeEmptyText(format, range)` for a range with no change, `rangeNothingText(range)` for one with only a removal). Pure, no runes.
- `app/src/lib/features/players/rating-history-chart.svelte`: props `range?: ChartRange` (default `'all'`), `onrange?: (range: ChartRange) => void`, `now?: () => Date` (default `() => new Date()`, a seam for tests). Filters `shown` by the shown range, draws the labelled select above the figure when more than one range is offered, shows the empty text, and resets focus and hover on a range change. The select only shows with `onrange`.
- `app/src/lib/features/players/player-rating-history.svelte`: passes `range` and `onrange` through.
- `app/src/lib/features/players/index.ts`: exports and header lines for the new pieces.
- `app/src/routes/players/[code]/insights/+page.ts`: returns `range: url.searchParams.get(RANGE_PARAM)`.
- `app/src/routes/players/[code]/insights/+page.svelte`: holds the range as `$state` from `data.range`, follows the address after any navigation (the same pattern as `addressPick`'s first effect), and passes `(query) => owner.query(withRange(query, range))` to `addressPick`, so the one existing goto writes both picks and a format pick never drops the range. Passes `range` and `onrange` to `PlayerRatingHistory`.
- Browser tests (new): `app/src/lib/features/players/rating-history-chart-range.svelte.test.ts`, `rating-history-chart-range-empty.svelte.test.ts` (the two empty texts) and `rating-history-chart-range-now.svelte.test.ts` (one reading of now).
- e2e: `app/e2e/insights.spec.ts`, new test(s) with `page.clock.setFixedTime` (see Proof).
- Docs: `app/AGENTS.md` (the Insights line says Rating history is "the chart alone": add the range select and `?range=`; the "Two ways to narrow a page" item: name the range select as its one exception), `plans/rating-history-range/plan.md`.

## Order of work

1. Red unit tests for `chart-range.ts`, then the module.
2. Red browser tests for the chart's range, then the chart and `PlayerRatingHistory`.
3. Route: `+page.ts` and `+page.svelte`, then the e2e.
4. Full gate, live drive, docs.

## Risks

- Two writers of the address. Keeping the range inside `addressPick`'s query function leaves one goto, so a quick format pick after a range pick cannot drop the range. Riskiest step: test it in e2e (pick a range, then Singles, then check the address).
- Time. "Now" moves, so every test fixes it: `now` prop in browser tests, a fixed date in units, `page.clock.setFixedTime` in e2e. Month arithmetic at month ends is unit tested.
- Indices into `points` (focus, hover, roving stop) change with the range: reset them, as for a format pick.
- Not done: a range on the All changes page, carrying `?range=` across pages, a custom date range, x axis spanning the whole window (the axis spans the kept points, as today).

## Proof

- Criteria 2, 3, 5, 6 (helpers): `chart-range.test.ts`, each range's cutoff with a fixed now, month-end clamping, `offeredRanges` with nested equal counts, all-empty and only-All-time, `shownRange` fallback, `withRange` with an empty query and with `?format=singles`, `parseRange` of junk.
- Criteria 1, 2, 3, 5, 6, 7: `rating-history-chart-range.svelte.test.ts`, with `now` fixed: option labels and order, default All time, each range's point count, the select hidden when only All time is offered, the fallback option selected, the empty text with the select kept, `onrange` called with the pick, and a hovered or focused point cleared on a range change. `rating-history-chart-range-empty.svelte.test.ts`: the two empty texts. `rating-history-chart-range-now.svelte.test.ts`: one reading of now for the ranges on offer and the points kept.
- Criterion 4, 6, 8: e2e on the mocks with the clock at 2026-12-12T12:00:00Z. Tamsin's Doubles has 5 plotted points from 10 to 17 November, so the select offers All time and 1 month only, and 1 month keeps 3. Pick 1 month: the address has `?range=1m`, the chart has 3 points. Reload: still 1 month. Pick Singles: the address has `?format=singles&range=1m`, and "Nothing to chart in the last month." shows: her singles points are 7 and 9 November, and the only Singles change in the month is the 16 November removal. Pick All time: `range` leaves the address.
- Criterion 9: live drive at 320px and 1280px in both themes, by keyboard.
- Measured on the default branch: no "behave alike" or "phrase absent" test is planned beyond All time keeping today's chart, which the existing chart tests already cover unchanged.

## Decisions

1. Hidden, not disabled: a range that shows the same as a longer one is left out, and the select is left out when only All time remains, since one option is no choice.
2. An empty range is offered when the next longer one is not empty, so a player sees that nothing changed lately instead of the choice vanishing.
3. The address keeps the player's pick even when the data shows a longer range for it, so a shared link or a format switch keeps their intent.
4. The range stays on the Insights address only. Other pages' links do not carry it.
5. The chart's `range` prop is `$bindable` as well as controlled by `onrange`, so the chart can follow a pick at once when the page does not bind it (as in the component tests). The Insights page still owns the pick through `onrange` and the address.
6. "Now" is read when the history, format or range changes, not on a timer. A page left open past midnight keeps its cutoff until the next pick or reload, which is fine for ranges counted in months.
7. The select sits right above the chart, not in a Filter popover in the section header as `app/AGENTS.md`'s "Two ways to narrow a page" would have it, because issue #566 asks for it there and the range that is on should show without opening anything. The guide names it as the one exception.
