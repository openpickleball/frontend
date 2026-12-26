# Plan: Show results compared with what was expected (issue #798)

**Status:** done

Risk tier: Medium. Low, raised for layout, theme, pointer and keyboard behavior that a unit test cannot fully exercise. It adds a section, only reads, and changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- dataviz: invoke before the chart. Our tokens and shared chart parts win over its palette.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on the new strings, without changing a string fixed below unless it is wrong (then edit this plan).
- context7: only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, the section, chart parts and states already exist.
- Django, allauth, Celery, ninja, Expo, React, payment and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/players/{code}/stats/performance?format=singles|doubles` (`get_player_performance`, openpickleball/backend#845, backend ADR 0162) is on backend `main` and waits for the next weekly release. The app's schema snapshot and generated types already have it (`PlayerPerformanceOut`, `MatchPerformanceOut`), so nothing is pulled or generated.
- It answers for the signed-in player's own code only. Any other code gets a 404. With no dates it covers the last year.
- `matches` is oldest first: `code`, `played_on`, `expected_share`, `actual_share`, `difference` (actual minus expected), `provisional`. Then `matches_compared`, `matches_left_out`, `minimum` (5), `needed`, `average_difference` (null under the minimum) and `demonstration`.
- A share is the part of the match's points, from 0 to 1, from the player's team's side. It is not the chance to win. `actual_share` is what the engine rated the team on, so call it "Actual", not "points you won".
- A deployed backend from before the release answers 404.
- The nearest code is "Points won" in How you play (`points-won.svelte`): a dot per match, linked, with one tab stop and a tooltip.

## Decisions

- **A section of its own, "Results against your rating"**, on your own Insights only (`owner.yours`), right after Stats and before How you play. It has a Demonstration badge, and How you play must have none, so it can't be a group in there.
- **It follows the format pick**, with one read per format for as long as the page is open for the same player. It loads apart from the profile.
- **A 404 leaves the section out**, with no word about it. That covers the backend from before the release.
- **Numbers are "points in every 100".** `difference` 0.058 shows as "+5.8", -0.031 as "−3.1" (U+2212, as rating changes have it), and what rounds to zero as "0.0" with no sign. Shares show as "58.1%" with `shareText`. The difference is the API's, rounded for display, never the two shown shares subtracted.
- **Dots around a zero line.** Each match is one dot at its difference, evenly spaced in the order sent. The line at 0 is stronger than the grid. The axis always holds 0. Dots are all in one tone: green and red are for a rating change only, and place says above or below. Each dot links to its match.
- **The latest 30 matches are drawn**, as Points won does, so dots never crowd at 320px. The average is the API's, over all of them, and the note says so when there are more. The table holds the matches drawn.
- **The tooltip never covers its dot.** `ChartTooltip` takes an optional `y` and `height`: the box is at the bottom of the chart for a mark in the upper half, and at the top otherwise. This chart passes them and no other does, so the others stay as they are. The tooltip has two lines, because the two shares are in the dot's name and the table. The chart's height grows with the text from about 109%, so the box fits in half of it at 200%.
- **The average is the summary sentence**, not a second line in the chart, which would sit almost on the zero line.
- **Sparse (1 to 4) draws the dots and the table, with no average**, as the Insights plan has it.
- **Provisional matches are not marked.** Past values can change too, so one note says it for all.
- **Words.** `{Format}` is Doubles or Singles. Numbers as sent.

  | Where | Text |
  | --- | --- |
  | Title | Results against your rating |
  | Full, above | On average, your team won 3.2 more points in every 100 than the ratings predicted, over 12 {Format} matches in the last year. |
  | Full, below | On average, your team won 3.2 fewer points in every 100 than the ratings predicted, over 12 ... |
  | Full, average rounds to 0.0 | On average, your team won about as many points as the ratings predicted, over 12 ... |
  | Sparse | We've compared 3 of your {Format} matches from the last year. ("1 of your") |
  | Sparse, next | Your average shows here after 2 more. |
  | Nothing to compare (0 compared, some left out) | None of your {Format} matches from the last year can be compared with a prediction right now. |
  | Empty (0 and 0) | You have no {Format} matches that count in the last year. |
  | Both, next | Your average shows here after 5 matches we can compare. |
  | Note, with a chart | Each dot is one match. Above the line, your team won more of the points than the ratings predicted. Below it, fewer. These values can change when ratings are recalculated. |
  | Note, over 30 | (first) The chart shows your latest 30 matches. The average covers all 48. |
  | Note, some left out | (last, with a chart) 2 more matches that count aren't compared. / 1 more match that counts isn't compared. |
  | Chart, for a screen reader | 12 {Format} matches against what the ratings predicted, oldest first. |
  | Tooltip | +5.8 in every 100 / 8 Nov 2026 |
  | Table caption | Your {Format} results against what the ratings predicted, newest first |
  | Table | Date, Predicted, Actual, Difference |
  | Dot's name | 8 Nov 2026: 5.8 more points in every 100 than predicted, 58.1% actual, 52.3% predicted |
  | Dot's name, rounds to 0.0 | 8 Nov 2026: as predicted, 52.3% actual, 52.3% predicted |
  | Loading | Loading your results against your rating… |
  | Error | Your results against your rating didn't load. / Your results against your rating need a connection. |

  5 and 2 are `minimum` and `needed` as sent, never written in the code. "The ratings", because the prediction uses every player's rating, not only yours. No text says why a match is left out, or says accurate, accuracy, trust, confidence, odds, bet, beat, OPEN rating or chance to win.
- **The label** is `DemonstrationBadge` with `yours`, by the title, only when the answer says `demonstration` and at least one match is compared.
- **One view class per format read.** `InsightsSummaryView` already reads each format once and drops late answers. Its logic moves to a base, `OwnFormatView<T>` (`answer`, plus `hidden` when the fetch gives null), and `InsightsSummaryView` keeps its public shape on top of it. This avoids a second copy of the race handling.
- **Not in `services.ts`**, which Home and Sign in download first.
- **No share card, no time range picker, no partner's or opponent's numbers.** Not asked for here (#799 and #800 cover the others).
- **Privacy Policy:** the wording for backend#55 is already collected on frontend#778. The app stores nothing.

## Acceptance criteria

1. Your own Insights shows a chart with one dot per match above, on or below a zero line, and the average as sent, in the picked format.
2. Each dot opens its match, by pointer and by keyboard.
3. The section has exactly one Demonstration label, and none when no rating data shows.
4. Loading, empty, nothing to compare, sparse, full and error states each have a test. A 404 leaves the section out.
5. The app works out no expected result, difference or average: it prints the API's.
6. Matches left out are counted, never explained.
7. The section never shows, and its read is never sent, on another player's page or in the preview.
8. Each format is read once, also after switching back. Try again reads again and focus goes to the section, or to the page title when it is then left out.
9. Works in both themes, at 320, 375 and 1280px, at 320px with 200% text, by keyboard and with a screen reader's names and roles. axe finds nothing.
10. How you play is unchanged. Home's and Sign in's first downloads don't grow.
11. Made-up players only. `app/AGENTS.md` describes the section. The full gate passes.

## Files that change

All under `app/` unless noted. New files in `src/lib/features/players/` unless noted.

- `own-format-view.svelte.ts`: `OwnFormatView<T>`. `insights-summary.svelte.ts` builds on it. `insights-summary.test.ts` stays as it is, as the proof that nothing changed.
- `types.ts`: `Performance`, `PerformanceMatch`.
- `performance.ts`: the words, the trend (latest 30), the axis and the rows. `performance-view.svelte.ts`: `fetchMyPerformance(code, format)`, null on a 404, and `PerformanceView`.
- `results-against-rating.svelte`: the section with its states, on `ChartSection` and the shared chart parts. In the sparse state it draws `ChartNumbers` itself, since `ChartSection` has the table only when full.
- `index.ts`: the exports. `src/routes/players/[code]/insights/+page.svelte`: the view, loaded as How you play's is, and the section.
- `src/lib/mocks/fixtures.ts`, `store.ts`: `expectedShare`, a made-up number for Tamsin's team, on her counted matches except one in Doubles. Its side of the actual share agrees in sign with `ratingDelta` where a match has both. New `src/lib/mocks/handlers/performance.ts`, registered in `handlers/index.ts`: 401 signed out, 404 for any other code, 422 for a wrong format or range, the default range of 366 days (reuse the range code in `handlers/insights.ts`), matches with no `expectedShare` or an inactive player only counted.
- `src/lib/ui/chart/chart-tooltip.svelte`: `y` and `height`, with `chart-tooltip.svelte.test.ts` and `chart-tooltip-fixture.test.svelte`. New `e2e/results-tooltip-clear.spec.ts`: no focused dot's ring is under the tooltip.
- `how-you-play.ts`: exports the 30 it draws, so both charts share it. `src/lib/mocks/handlers/insights-summary.ts` and `insights.ts` export their format and range checks.
- Tests: `performance-testing.ts` (made-up answers), `own-format-view.test.ts`, `performance.test.ts`, `performance-view.test.ts`, `results-against-rating.svelte.test.ts`, `src/lib/mocks/performance.test.ts` and `src/lib/mocks/performance-side.test.ts` (another player's side of the share), new `e2e/results-against-rating.spec.ts`. `e2e/insights.spec.ts` and `e2e/match-chance.spec.ts`: the section order lists only. `e2e/profile-preview.spec.ts`: the reads of your own Insights have the new one, and those of the preview stay as they were. `e2e/large-text.spec.ts`: wait for the section on Insights.
- `AGENTS.md`: the Insights bullet and the list of labelled sections, a few sentences.
- This plan.

## Order of work

1. `OwnFormatView`, with `insights-summary.test.ts` green and untouched.
2. The mock and its test.
3. The fetch and the view, then the words, test first.
4. The section state by state, then the page.
5. e2e, `AGENTS.md`, the full gate, the live drive. Set the status to done.

## Risks

- The view refactor touches How you play. Its unit, component and e2e tests must pass unedited.
- One more section above How you play moves what is below it while it loads. It holds a loading line from the start, as its neighbors do.
- A new "chart-summary", "chart-unlock" or tooltip on the page can make an unscoped locator ambiguous. Narrow the locator without changing what it checks.
- The mock's matches are in 2026 and the range is the last year, so e2e tests that show figures fix the clock.
- The other charts keep the tooltip at the top, where it can cover a dot on a phone. That is as before, and not part of this issue.
- An axis with labels such as "+25" needs room at 200% text.

## Proof

- Criteria 1, 3 to 6: unit tests of the words, component tests per state that read the section's whole text and count the labels. A fixture whose `difference` and `average_difference` don't match its shares proves the app prints what was sent.
- Criteria 2, 7, 8, 9: e2e at the three widths in both themes with axe and the keyboard, a count of the reads, another player's page, the preview, and the large text spec.
- Criterion 10: the unedited How you play tests, and `pnpm check:size` against the baseline below.
- Live drive on the mock dev server: every state and a failure with Try again, at 320, 375 and 1280px in both themes and at 200% text, by keyboard.
- Measured on `origin/main` (da576a4c), for "phrase absent": `grep -rniE "against your rating|ratings predicted|stats/performance" app/src app/e2e`, without the API snapshot and generated types, finds nothing. So a test that the section is absent can only fail on this change, and each one sits beside a test that it is present.
- Baseline on `origin/main` (da576a4c): `pnpm check:size` after an `off` build: Sign in 202.1 KB of 203, Home 227.5 KB of 228.
