# Plan: Show streaks, variety of play, and the format split (issue #789)

**Status:** done

Risk tier: Medium. Low, raised one tier for marks and bars that a unit test cannot fully exercise (320px, both themes, large text, keyboard focus), and one more for touching types, services, a shared chart part, a mock fixture and the Insights route. Below High: no auth, data or outward messages, and it only reads.

Domain skills:

- dataviz: invoke (a row of marks, and paired bars).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because this adds groups to an existing section with the existing parts and tokens.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: the pull request waits for frontend#846 (#788) to merge, for a backend release with `get_my_insights` in production, and for Privacy Policy version 26 (frontend#840) to be live.

Branch: cut from `origin/issue-788-show-close-games-and-points-won` (`9fdca32b`), not `main`, because this adds to the section frontend#846 builds. "The diff" is the diff against that branch. New commits on it are merged in, never copied by a rebase.

## Background

- `plans/close-games-points/plan.md` describes the section this adds to: "How you play" (`how-you-play.svelte`), `InsightsSummaryView`, `fetchMyInsights`, `ChartGroup`, and the rules they follow. Read its Decisions first.
- `GET me/insights/summary?format=` also sends, per match, `result` (`win`, `loss`, or `neither` for equal games won or no game), and:
  - `streaks`: `state`, `minimum` (3), `needed`, `current_result` (null when the newest match is `neither` or there is none), `current_length`, `best_win`. A `neither` match ends a run and starts none (backend PR 767, `apps/insights/personal.py`).
  - `variety`: `state`, `minimum` (3), `needed`, `partners` (null for singles), `opponents`. Both are different players over all time.
  - `state` counts matches for both, so neither is `empty` while there is a match.
- `GET players/{code}/stats` (`PlayerStatsView`, already loaded on the page) has both formats, over the same `Match.objects.counted()` matches: `matchesPlayed`, `wins`, `losses` and `pointsWonPercentage`, the last null with no point played. A format with no counted match is not sent. It sends no state and no minimum.
- The design is in the backend's `docs/insights/03-proposal.md`: "Point share, streaks, variety" under Wireframes ("Best run: 5 wins", a row `W W L W ...` of 10, "11 partners", "19 opponents", "Playing with more people helps reliability."), "Format split" in the catalog (paired bars, stats by format, 3 matches in each), and the visual rules ("Wins and losses use a filled or hollow mark and a letter.", never green or red, a label at the end of each bar).

## Decisions

- **Three more groups in "How you play"**, in this order after Points won and above the last note: "Streaks", "Variety of play", "Doubles and singles". Streaks and variety follow the format pick. The last group holds both formats, so it is the same in both picks. It hides with the rest when the picked format has no match, where the section has its one text.
- **Streaks.**
  - Ready, one sentence: "Your best run is 5 wins in a row, and your latest run is 2 losses." `best_win`, then `current_length` and `current_result`, as sent. "1 win" and "1 loss" are singular, and a best run of 1 is "Your best run is 1 win". With `current_result` null the second half is left out. With no win: "You have no Doubles wins yet." and nothing about the latest run. No praise or blame.
  - Then a mark for each of the latest 10 matches, oldest first, as the wireframe has it. A win is a filled circle with W. A loss is a hollow square with L. A match with no winner has no frame and a "-". So shape, fill and letter each tell them apart, and no green or red. `neither` is worded "No winner" everywhere.
  - The marks are an HTML list, not an SVG: letters in an SVG row would not fit at 200% text, and a list wraps. Each mark is 1.5rem with a 0.25rem gap, so 10 fit on one line at 320px and wrap when the text grows. Colors are the `neutral` and `subtle` tones' tokens.
  - Each mark links to its match, named "8 Nov 2026: Won", with one tab stop, arrow keys, Home and End (`RovingFocus`), like the dots in Points won. It starts on the newest. There is no tooltip: the marks hold nothing more than the table under them.
  - A key under the marks, hidden from screen readers: the W mark and "Won", the L mark and "Lost", and "-" and "No winner" only when one is shown.
  - A line under it: "Your latest 10 matches, oldest first. Your best run can be older." when there are more than 10, without the second sentence when there is no win, else "Your matches, oldest first."
  - The table holds the same matches, newest first: Date, Result (Won, Lost, No winner).
  - Sparse: "You have played 2 Doubles matches." and "Play 1 more match to see your best run.", then the marks, since the plan's sparse streaks show what exists. No sentence about a run.
- **Variety of play.**
  - Ready: two figures in the style of Stats, Partners and Opponents, as sent, in a row that wraps, because two fixed columns are too narrow for "Opponents" at 200% text on a 320px phone. Singles sends no partners, so it shows Opponents alone, never 0 partners. Two numbers are not a chart, so there is no summary sentence and no See the numbers table that would only repeat them.
  - Sparse: "You have played with 1 partner and against 2 opponents." (singles: "You have played against 1 opponent.") and "Play 1 more match to see your totals here."
  - Last in both states, the line on reliability: "Playing with and against different people helps raise your reliability." For singles: "Playing against different people helps raise your reliability." This says what `RATING_TERMS.raises` already says, and gives no number, because reliability counts only recent partners and opponents while these figures are over all time.
  - No ranking of partners, and no names.
- **Doubles and singles.**
  - Data: the page's own Stats read, so no more requests. Full when each format has 3 matches: "You won 51.5% of the points in Doubles and 55.2% in Singles.", then a bar for each on one scale from 0 to 100%, with the format's name and its percentage over the bar, a thin line behind it for the whole scale, and "0%" and "100%" under the ends. Doubles comes first. Both percentages are `pointsWonPercentage` as sent. The page never says which format is stronger: it shows the two numbers.
  - Points won, not matches won: the API sends the percentage, a win rate would be worked out here, and a match with no winner has no place in one.
  - Stats sends no minimum, so this one group compares a count with one: `SPLIT_MINIMUM = 3`, from the Insights plan. It is the only one in the section, and a comment says why.
  - The table: Format, Played, Won, Lost, Points won. On a phone it is wider than the column and scrolls in its own box, as every `ChartNumbers` table may. The points percentages it holds are also in the sentence and over the bars.
  - Sparse: "You have played 9 Doubles matches and 2 Singles matches." ("1 Singles match", "no Singles matches"), and "Play 1 more Singles match to compare them." or, when both are short, "Play 2 more Doubles matches and 1 more Singles match to compare them." No percentage and no chart.
  - 3 in each but no points recorded in one: "Your Singles matches have no points recorded, so there is nothing to compare." (both: "Your matches have no points recorded, so there is nothing to compare.").
  - Stats loading again after its Try again: a loading line. Stats failed: "Your stats didn't load. Try again under Stats." with no second button, because the Stats section above has one. Offline is the same line. Stats idle or hidden: no group.
- **The section's own texts** now cover more than close games and points: "How you play didn't load." and "How you play needs a connection."
- **`ChartGroup`'s summary and table become optional**, for a group that holds figures and no chart. Every group with a chart still passes both.
- **The mock's singles Stats for Tamsin change** from 2 matches to the 8 her mock matches hold, with their games and points, so Stats, Points won and this group agree in Singles and the full state can be seen. No other mock number changes. Her Doubles stats stay the made-up 213.
- **No Demonstration label**: plain counts and shares of points, no rating.
- **Nothing is saved in the browser**, and the policy pages don't change: version 26 covers streaks, partners and opponents.

## Acceptance criteria

1. `fetchMyInsights` maps each match's `result`, `streaks` and `variety` as sent. Nothing recounts a run or a player in the app.
2. Streaks, Variety of play and Doubles and singles show on your own Insights as in Decisions, and nowhere else.
3. A win, a loss and a match with no winner differ by shape and by letter, not only color, and use no green or red.
4. Loading, empty, sparse, full and error states each have a component test, for each new group where it has that state. Doubles and singles has its own loading and error tests.
5. A `neither` match is a "-" mark, is never called a win or a loss, and with it newest the summary has no latest run.
6. Singulars, no win, a best run of 1, exactly 10 and more than 10 matches, singles with no partners, a format with no match, and a null points percentage read right.
7. No sideways scroll and nothing clipped or overlapping at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. The marks work by keyboard with one tab stop and open their match, the tables open by keyboard, and axe finds nothing.
8. The app makes no more requests on the page than before, and none for these groups on another player's page or in the preview.
9. No reliability text uses the words `reliability-copy.test.ts` bans, no text praises or blames, and nothing ranks partners.
10. `app/AGENTS.md` describes the new groups and `ChartGroup`'s optional parts.
11. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/features/players/types.ts`: `MatchResult`, `InsightsMatch.result`, `Streaks`, `Variety`, and both on `InsightsSummary`.
- `src/lib/features/players/services.ts`: the mapper in `fetchMyInsights`.
- New `src/lib/features/players/how-you-play-more.ts`: pure words and numbers for the three groups, with `how-you-play-more.test.ts`. `how-you-play.ts` keeps the first two and the section's own.
- New `streaks.svelte`, `variety.svelte` and `format-split.svelte` in `src/lib/features/players/`.
- `src/lib/features/players/how-you-play.svelte`: the groups, a `stats` prop (`PlayerStatsView`, optional), and the two failure texts.
- New `src/lib/features/players/how-you-play-more.svelte.test.ts`: component tests for the three groups. New `how-you-play-no-wins.svelte.test.ts`: no line mentions a best run when there is no win.
- `src/lib/ui/chart/chart-group.svelte` and its test: `summary`, `caption`, `columns` and `rows` optional.
- `src/lib/mocks/fixtures.ts`: Tamsin's singles `STATS`.
- `src/routes/players/[code]/insights/+page.svelte`: passes `stats`.
- `src/lib/features/players/index.ts`: the header comment.
- Existing tests that build an `InsightsSummary` (`how-you-play.test.ts`, `how-you-play.svelte.test.ts`, `insights-summary.test.ts`, `insights-summary-services.test.ts`, `points-won-height.svelte.test.ts`, `chart-tooltip-fit.svelte.test.ts`) get the new fields in their made-up data. Only the two failure texts and the mapped answer change in what they assert.
- `e2e/insights.spec.ts`, `e2e/large-text.spec.ts`.
- `AGENTS.md`: the Insights and Charts bullets.
- This plan.

## Order of work

1. Types, mapper and the test data, test first.
2. `how-you-play-more.ts`, test first.
3. `ChartGroup`'s optional parts, then the three groups, state by state.
4. The section's texts, the route, the fixture (work the 8 singles matches out from the mock's own summary, and check that Stats and Points won then say the same percentage).
5. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- More groups make an existing locator ambiguous ("Points won" is now also a table column, `chart-summary`, `chart-numbers`). Run the whole suite, and narrow a locator without changing what it checks.
- `text-xs` letters in a rem-sized mark grow together. Check 200% text.
- The mock's Doubles stats (213 made-up matches) don't match the 9 in Points won in mock mode. In production both come from the same matches.
- frontend#842 changes the same page, specs, `index.ts` and `AGENTS.md` bullets. Both sides are additions.
- `reliability-copy.test.ts` scans every file that mentions reliability for banned words, comments included.

## Proof

- Criterion 1: the service test, with figures that don't agree with the matches.
- Criteria 3 to 6, 9: `how-you-play-more` unit and component tests.
- Criteria 2, 7, 8: e2e at 320, 375 and 1280px in both themes with axe and the keyboard, the format pick, large text, and the existing preview and other player tests, which check that no summary is asked for.
- Live drive on the mock dev server: each group full and sparse, a `neither` match newest, singles, Stats failing and loading again, at 320, 375 and 1280px in both themes and at 200% text, by keyboard and pointer.
- Measured on `9fdca32b`: `grep -rniE "Variety of play|Your best run|format-split" app/src app/e2e` finds "variety of play" in the generated API types and the schema (`src/lib/api/`) and nothing elsewhere, so each "absent" test sits beside a "present" one that differs in one condition. Changing Tamsin's singles stats to 8 matches as a trial left all 8530 unit and component tests passing.
