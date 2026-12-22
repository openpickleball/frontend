# Plan: Show close games and points won on Insights (issue #788)

**Status:** done

Risk tier: Medium. Low, raised one tier for charts that a unit test cannot fully exercise (SVG layout, 320px, both themes, large text, pointer and keyboard focus), and one more for touching the schema snapshot, mocks, services, chart parts and the Insights route. Below High: no auth, data or outward messages, and the operation only reads.

Domain skills:

- dataviz: invoke (a two-part bar, and dots with a rolling line).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the charts use the shared parts, tokens and `Section`, and add no new visual language.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: the pull request waits for a backend release with `get_my_insights` in production, and for Privacy Policy version 26 (frontend#840) to be live.

## Background

- `GET /api/v1/me/insights/summary?format=doubles|singles` (`get_my_insights`, backend#725, merged in backend PR 767, not released) answers for the signed-in player only, over all time. It sends `matches` (oldest first: `code`, `played_on`, `result`, `points_won`, `points_lost`), and `close_games`, `points`, `streaks` and `variety`. Each part has `state` (`empty`, `sparse`, `ready`), `minimum` and `needed`. `close_games` and `points` add `won`, `lost` and `share`, a fraction from 0 to 1 that is null unless the part is ready (and, for points, a point was played).
- `close_games` counts games, not matches: a game won by 1 or 2 points. `points` counts matches against its minimum of 5.
- The matches are the backend's `counted()` ones. That includes a player's own report that an organizer or an app confirmed, which is not rated until a player on each team confirms it (see the When you play plan in frontend#842). So the page never says that the matches it shows are "matches that count".
- The design is in the backend's `docs/insights/03-proposal.md`: "Close games" and "Point share" under Wireframes, "Data reality plan", and the visual rules (wins and losses are never green and red, never color alone, one summary sentence, a table, keyboard access to points).
- frontend#842 (When you play) is open and held. It adds to the same page, `index.ts`, `services.ts`, `types.ts`, `handlers/index.ts` and `AGENTS.md`. This branch comes from `main`, keeps its own files, and puts additions next to different lines where it can.
- frontend#789 (streaks, variety, format split) comes next and uses the same read and the same section. This issue leaves room for it and builds none of it.

## Decisions

- **One section, "How you play"** (`h2`), with a group per question: "Close games" and "Points won" (`h3`, the group label style: `text-base font-semibold text-secondary`), `8` apart. frontend#789 adds its groups to it. It shows after Stats, through `PlayerProfile`'s `children`, so before When you play once frontend#842 merges.
- **Own page only.** It shows, and the app asks, only while `owner.yours`: never on another player's Insights and never in the preview, because the read always answers with the signed-in player's own matches. It loads apart from the profile, with its own loading line and Try again, as When you play does.
- **It follows the format pick.** Each format is one read, kept for as long as the page shows the same player, so switching back and forth asks once per format. A failed read is not kept.
- **The API's `state` decides** what each group shows. The app never compares a count with a minimum. `needed` is printed as sent.
- **No match at all** (`matches` is empty): the section has one text and one button, not one per group: "You have no Doubles matches that count yet." and "This section starts with your first one.", with Record a match.
- **Close games.**
  - Ready: "You won 9 of 14 close games (64.3%)." (9 plus 5 lost, and the share as sent; no brackets if the share is null). Then a two-part bar, Won in `neutral` from the left and Lost in `subtle` to the right, with "Won 9" and "Lost 5" under its ends. Position and words carry the meaning, never color, and never green or red. The table has Result and Games: Won 9, Lost 5.
  - Sparse: "You have played 2 close games and won 1." and "Play 3 more to see your record here." No percentage and no chart. "1 close game" is singular, and none won reads "and won none".
  - Empty while there are matches: "You have no close Doubles games yet." and "Your record shows here after 5 close games." (`needed`).
  - Under each: "A close game is won by 1 or 2 points."
- **Points won.**
  - Ready: "You won 53.3% of the points in your Doubles matches.", from `share`, then the chart, its note and the table.
  - A dot per match, in the order sent, evenly spaced, since a day can hold several matches. Its height is that match's `points_won` out of all its points. The line is the share of all points over 5 matches in a row, the match and the 4 before it, or fewer at the start. These are shares of the player's own points as sent. They are not ratings, so hard rule 2 holds.
  - It draws the latest 30 matches, so dots never crowd at 320px, and the note says so when there are more. The line over the first drawn match still uses the matches before it. The table holds the same matches as the drawing, newest first: Date, Points ("33 to 30"), Share, Last 5 matches.
  - Note: "Each dot is one match. The line is your share over 5 matches in a row." When the oldest drawn point covers fewer than 5: "Each dot is one match. The line is your share over 5 matches in a row, or fewer at the start." With more than 30: "The chart shows your latest 30 matches." comes first.
  - The axis is whole percents and always has a line at 50%. The ends of the x axis say "Oldest" and "Newest", which still fit at 200% text.
  - Each dot is a link to its match, as in Rating history, with one tab stop, arrow keys, Home and End, a tooltip and the pointer's link over the plot. The tooltip's last line is short, "Last 5: 53.1%". The chart is 192px tall at a normal text size and grows with the text (7rem, so 224px at 200%), because the tooltip does too: on a 320px phone a score such as 105 to 100 wraps its first line, and the box is 210px tall. The line is drawn over the dots, whose rings would cut it into dashes when there are 30. Name: "8 Nov 2026: 52.4% of points, 33 to 30, 53.1% over the last 5 matches". The first four name how many matches the line covers there ("over 3 matches", "over 1 match").
  - Sparse: "You have won 63 of 120 points in 3 Doubles matches." and "Play 2 more matches to see your trend." No percentage and no chart. When no point was played, the first sentence is "You have played 3 Doubles matches with no points recorded."
  - A match with no point played has no share, so it has no dot, no row and no place in the 5. Ready with a null share: "Your Doubles matches have no points recorded.", with no chart and no table.
- **Percentages have one decimal** (`formatPercentage`), so the points figure reads the same as "Points won" in Stats on the same page.
- **One note under the groups:** "Pending, disputed, voided and on hold matches are left out.", once, last in the section, whenever there are matches.
- **No Demonstration label:** these are plain counts with no rating. **Never "clutch"**, and no praise or blame.
- **`ChartGroup`** in `ui/chart/` is `ChartSection` for one question inside a section that holds several: the same order with an `h3` instead of a `Section`. It leaves out the header's `tag`, `aside` and `info`, which no group needs, and adds `note`, a last line for every state, which holds what a close game is. `ChartSection` is not touched, because frontend#842 changes the same lines. Joining the two is a small follow-up for whoever merges second.
- **`ChartTooltip` keeps its box inside the chart**, not each chart. The box takes its own width, up to the chart's, and moves over the mark when there is too little room beside it. Before, it shrank to that room, so at 200% text its lines wrapped and it passed the bottom of Points won. The Rating history chart gains from it too: its tooltip passed the left edge of a 320px screen. Where the box fits beside its mark, its place is the same as before.
- **The whole schema snapshot is refreshed** with `pnpm api:pull` and `pnpm api:gen` from the backend's `main` (`eafc963c`), not only this operation. It also brings `connected_providers` in the data export, so the export mock sends an empty list. frontend#765 has the same schema change and fills that list.
- **Nothing is saved in the browser**, and the policy pages don't change: version 26 covers close games and the share of points.

## Acceptance criteria

1. The snapshot and generated types match the backend's `main`, and `pnpm api:gen` leaves no diff.
2. `fetchMyInsights(format)` in `features/players/services.ts` reads the operation with that format and maps `matches`, `close_games` and `points` as sent. It throws an `AppError` on a failure. It doesn't map streaks, variety or a match's result, which frontend#789 adds when it uses them.
3. Your own Insights has "How you play" after Stats, for the picked format, with Close games and Points won as in Decisions.
4. Loading, empty, sparse, full and error states each have a component test, for both groups where they differ. The error state has Try again, says offline apart from a fault on our side, and focus stays on the section after a retry.
5. A late answer for another player, or one that lands after the page went away, is dropped. A late answer for a format no longer picked never shows under the other one.
6. The section is absent, and the operation is not called, on another player's Insights and in the preview.
7. Singulars, a side with 0 close games, a match with no points, exactly 5 matches, more than 30 matches, and shares of 0% and 100% read and draw right.
8. Won and Lost differ by place and words. No green or red. Both charts use only `CHART_TONES` and `CHART_CLASSES`.
9. No sideways scroll and nothing clipped or overlapping at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. The tables open by keyboard, the dots work by keyboard, and axe finds nothing.
10. Dates are calendar dates: no time zone moves one to another day.
11. The mock answers from the mock store by the backend's rules, for every part of the operation, streaks and variety included: the signed-in account's own confirmed matches with no hold in the format, in the order played, a 422 for a missing or unknown format, a 401 when signed out, and every part empty with no player.
12. The word "clutch" is nowhere in the app.
13. `app/AGENTS.md` describes the section and `ChartGroup`.
14. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: by command, never by hand.
- `src/lib/mocks/data-export.ts`: `connected_providers: []`.
- New `src/lib/mocks/handlers/insights-summary.ts`: `createInsightsSummaryHandlers(store)`, with `src/lib/mocks/insights-summary.test.ts`. Not `insights.ts`, which frontend#842 adds. Registered in `handlers/index.ts` after `createPlayerStatsHandlers`.
- `src/lib/features/players/types.ts`: `ShownState`, `InsightsMatch` (`code`, `playedOn`, `pointsWon`, `pointsLost`), `WonAndLost` (`state`, `minimum`, `needed`, `won`, `lost`, `share`), `InsightsSummary` (`format`, `matches`, `closeGames`, `points`).
- `src/lib/features/players/services.ts`: `fetchMyInsights`.
- New `src/lib/features/players/insights-summary.svelte.ts`: `InsightsSummaryView`, on the pattern of `PlayerStatsView`: `load(player, format)`, `status`, `summary`, `errorKind`, `retry()`, `cancel()`, with answers kept per format for one player. With a test.
- New `src/lib/features/players/how-you-play.ts`: pure words and numbers for both groups, with a test.
- New `src/lib/features/players/how-you-play.svelte`: the section, with a component test. New `close-games.svelte` and `points-won.svelte` for its groups.
- `src/lib/features/players/ratings.ts`: `formatPlayedOn`, a calendar date that no time zone moves.
- New `src/lib/ui/chart/chart-group.svelte`, exported from `ui/chart/index.ts`, with a test.
- `src/lib/ui/chart/chart-tooltip.svelte`: the box's width and place. New `src/lib/features/players/chart-tooltip-fit.svelte.test.ts` checks it on both charts.
- New `src/lib/features/players/points-won-height.svelte.test.ts`: the Points won chart holds its tooltip at 200% text, and stays 192px tall at a normal size.
- `src/lib/features/players/index.ts`: exports and a line in the header comment.
- `src/routes/players/[code]/insights/+page.svelte`: loads it and renders it in `children`.
- `e2e/insights.spec.ts`, `e2e/large-text.spec.ts`. An existing locator that now matches two places is narrowed, and nothing else about it changes.
- `AGENTS.md`: the Insights and Charts bullets.
- This plan.

## Order of work

1. Refresh the schema: `BACKEND_DIR=<backend checkout> pnpm api:pull && pnpm api:gen`, then the export mock. Type check.
2. The mock handler, test first. Order played: `playedOn`, then `seq` (the store has no time played). Port `insights_summary` in the backend's `apps/insights/personal.py`.
3. The mapper, the service, the view, then `how-you-play.ts`, each test first.
4. `ChartGroup`, then the two groups and the section, state by state.
5. The route, then e2e.
6. `AGENTS.md`, the full gate, the live drive.

## Risks

- A test id or text that becomes ambiguous on the page breaks an existing e2e test: `chart-summary`, `chart-numbers`, `chart-point`, "Points won" (also a Stats figure). Run the whole suite.
- Labels in `text-xs` grow with the text while the plot is in pixels. Take the pads from the root font size, measured as frontend#842's calendar does (a hidden one rem wide span).
- `valueAxis` with steps 5, 10 and 25 and with 50 among the values always has a tick at 50 and stays within 0 and 100. Test it at both ends.
- A date like `2026-11-08` read with `new Date` and shown in local time is a day early west of UTC, so format it in UTC, not with `formatRecordedAt`.
- The mock's Stats are made-up numbers from fixtures, so they don't add up with this section in mock mode. In production both come from the same matches.
- Before the backend release the operation is a 404 in production, and the section would show its error. The merge hold covers this.

## Proof

- Criterion 1: `pnpm api:gen` with no diff, and `cmp` with the backend's document after Prettier.
- Criteria 2, 5, 11: service, view, mock and handler tests.
- Criteria 3, 7, 8, 10: `how-you-play` tests, dates in more than one time zone, and component tests at 288 and 672px.
- Criterion 4: component tests per state.
- Criteria 3, 6, 9: e2e at 320, 375 and 1280px in both themes with axe, the keyboard and the format pick, large text, and another player's page and the preview with a check that no request goes out.
- Criterion 12: `grep -rni clutch app/src app/e2e` finds nothing.
- Live drive on the mock dev server: the changed path in both themes at 320, 375 and 1280px, by keyboard and pointer, at 200% text, plus sparse, empty and error, the preview and another player's page.
- Measured on `origin/main` (9babd525): `grep -rn "How you play\|insights/summary\|Close games" app/src app/e2e` finds nothing, so each "absent" test sits beside a "present" one that differs in one condition.
