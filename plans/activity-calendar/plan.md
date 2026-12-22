# Plan: Show an activity calendar (issue #790)

**Status:** done

Risk tier: Medium. Low, raised one tier for a new chart that a unit test cannot fully exercise (SVG layout, 320px, both themes, large text, screen reader), and one more for touching several files across the mocks, the services, the chart parts and the Insights route. Below High: no auth, data or outward messages.

Domain skills:

- dataviz: invoke (a calendar heatmap, its levels, summary, key and table).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the chart uses the shared parts, tokens and `Section`, and adds no new visual language.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. Two review rounds in a row led to a fix, both about the note's wording. The second one changed docs only, so the run went on instead of stopping to ask. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: the pull request waits for a backend release with `get_my_activity` in production, and for Privacy Policy version 26 (frontend#840) to be live.

## Background

- `GET /api/v1/me/insights/activity` (`get_my_activity`, backend#726, merged and not released) sends `{ start_date, end_date, days: [{ played_on, matches_played }] }`: the signed-in player's matches that count on each day played, oldest first, singles and doubles together. Days with none are left out. With no dates asked it covers the 366 days up to the latest date it is anywhere on Earth (now plus 14 hours, as a UTC date), so `end_date` can be a day ahead of the player's. It needs sign-in, takes no `view_as`, and answers an empty list for an account with no player.
- `app/src/lib/api/schema/open.json` and the generated types already have the operation, the same as the backend's `main` (checked 2026-12-21). No schema change is needed. The one difference between the two documents (`connected_providers` in the data export) belongs to frontend#765.
- The design is in the backend's `docs/insights/03-proposal.md`: "Activity calendar" under Wireframes (Monday first, a dot for a day with no match, "You played on 24 days. Busiest day: Wednesday."), "When you play" last in the page structure, the states under "Data reality plan", and the visual rules.

## Decisions

- **Own page only.** The section shows only while `owner.yours`: never on another player's Insights and never in the preview (`?preview=1`). The app doesn't even ask then, because the endpoint would answer with the viewer's own days.
- **It loads on its own.** The route loads it in an effect on `owner.yours` and `owner.viewer`, not through `PlayerProfile`'s `section`. On a direct link the page may start its reads before the app knows whose page it is, so a read tied to the profile's load could be skipped and never made. It is the last section, so its loading line moves nothing above it. Its failure has its own Try again.
- **Title** "When you play", last on the page, through `PlayerProfile`'s `children`. The format pick doesn't change it, since the backend counts both formats together, and a line under the chart says so, after what the calendar leaves out: "Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together." It doesn't call the matches it shows "matches that count", because the calendar also holds a player's own report that an organizer or an app confirmed, which is not rated until a player on each team confirms it. No Demonstration label: these are plain counts.
- **One year of facts at every width, fewer months drawn on a narrow screen.** The summary and the table always cover the whole range the backend sent, so a phone or a zoomed page loses no information. The drawing shows the last 12, 6 or 3 months, the most that fit at 11px a week or more, and 3 when none does. When it draws fewer than 12, a line says "The calendar shows the last 3 months."
- **Levels are shapes that fill up**, in one tone: a small dot for no match (`subtle`), an outlined square for 1 match, a half-filled square for 2 or 3, and a filled square for 4 or more (`neutral`). Color is never the cue. A key under the chart names the three levels.
- **Busiest day is the day of the week with the most matches.** One: "Busiest day: Wednesday." Two tied: "Busiest days: Monday and Wednesday." (Monday first). Three or more tied: the sentence is left out, since no day stands out.
- **States.** Empty (no day): "You have no matches that count in the last year." and "The calendar starts with the next one.", with a Record a match button. It doesn't say "your first match", because older ones may exist. Sparse (exactly one day played): "You played on 1 day in the last year: 8 Nov 2026, 1 match." and "Your busiest day of the week shows once you have played on more days.", then the calendar with that one day, with no table, because the sentence already holds its only row. Full (two days or more): "You played on 24 days in the last year. Busiest day: Wednesday.", the calendar, and See the numbers.
- **No streaks, targets, praise or nudges** to play daily (out of scope).
- **No tooltip.** The table gives every date and count to a pointer, a keyboard and a screen reader alike, so the drawing is hidden from screen readers behind its caption and has no tab stops, as in Where you stand.
- **No storage and no How this works link.** The answer is `no-store`, and nothing is saved in the browser. Nothing explains the calendar elsewhere.

## Acceptance criteria

1. `fetchMyActivity()` in `features/players/services.ts` reads `/api/v1/me/insights/activity` with no dates and maps it to `{ start, end, days: { date, matches }[] }` as sent. It throws an `AppError` on a failure.
2. On your own Insights, "When you play" is the last section. With two or more days it shows the summary, the calendar, the note, the key and See the numbers, a table captioned "Days you played in the last year" with columns Date and Matches, one row per day played, newest first ("Sun 8 Nov 2026", "1").
3. The total days, the busiest day of the week and its ties follow the Decisions. "1 day" and "1 match" are singular.
4. The calendar has a row per weekday from Monday, a column per week, and a mark on each day from the window's start to `end_date` and none outside. Each mark has the level of its day's count: none, 1, 2 or 3, 4 or more. The levels differ by shape, not color. Mon, Wed and Fri are labelled at the left and the months along the top, and no two labels touch.
5. It draws fewer months on a phone (3 at 320px, 12 at 1280px), says so in the note when fewer than 12, and has a sentence for a window with no day played while the year has some: "You have no matches that count in these months."
6. Loading, empty, sparse, full and error states each have a component test. The error state has Try again, says offline apart from a fault on our side, and focus stays on the section after a retry. A late answer for another account or page is dropped.
7. The section is absent, and the endpoint is not called, on another player's Insights and in the preview. The format pick neither changes nor reloads it.
8. No sideways scroll at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. Labels don't overlap at 200% text. The table opens by keyboard. axe finds nothing.
9. Dates are calendar dates: no time zone moves one to another day.
10. The mock answers from the mock store by the backend's rules: the signed-in account's own confirmed matches with no hold, counted by `playedOn`, the default range, a 422 for a range over 366 days or an end before its start, and an empty list with no player. Every date in fixtures stays made up.
11. `app/AGENTS.md` describes the section.
12. The full gate passes.

## Files that change

- `app/src/lib/features/players/types.ts`: `Activity`, `ActivityDay`.
- `app/src/lib/features/players/services.ts`: `fetchMyActivity`.
- New `app/src/lib/features/players/activity.ts`: pure helpers (UTC calendar dates, level of a count, the window for a width, the grid's cells and month labels, summary, table rows) with `activity.test.ts`, and `activity-note-left-out.test.ts` for the defect review found in the note.
- New `app/src/lib/features/players/activity-view.svelte.ts`: `ActivityView`, on the pattern of `PlayerStatsView` (a newer load wins, `retry`, `cancel`), with a test.
- New `app/src/lib/features/players/activity-calendar.svelte`: the section, with `activity-calendar.svelte.test.ts`.
- New `app/src/lib/features/players/activity-mark.svelte`: one day's mark, shared by the calendar and its key.
- `app/src/lib/ui/chart/chart-key.svelte`: an optional `mark` snippet, because this key's entries differ by shape and it could only draw round swatches.
- `app/src/lib/ui/chart/chart-section.svelte`: passes on the section's element and attributes, so focus can go to the section after a retry.
- `app/src/lib/features/players/index.ts`: exports.
- `app/src/routes/players/[code]/insights/+page.svelte`: loads it and passes it as `children`.
- `app/src/lib/mocks/`: the handler, in a new `handlers/insights.ts` registered after the OPEN handlers, the count from the store, and tests.
- `app/e2e/insights.spec.ts`, `app/e2e/large-text.spec.ts`. An existing locator that now matches two sections is narrowed, and nothing else about it changes.
- `app/AGENTS.md`: the Insights and Charts bullets.
- This plan.

## Order of work

1. Red tests for `activity.ts`, then the helpers.
2. The mock handler, the service and the view, each test first.
3. The component, state by state, on `ChartSection`, `ChartFrame`, `ChartUnlock`, `StatsAlert` and `LoadingState`. Colors only from `CHART_TONES` and `CHART_CLASSES`. The label column's width and the top pad follow the root font size, so labels fit at 200% text.
4. The route, then e2e, with the clock fixed near the fixtures' dates.
5. `app/AGENTS.md`, the full gate, the live drive.

## Risks

- `ChartSection` draws no table when sparse. The sparse sentence holds the same facts.
- The default range has up to 54 week columns (a range that starts on a Sunday). The 12-month window must fit that at 672px less the labels.
- A second `chart-summary` or `chart-numbers` on the page can break an existing e2e locator. Run the whole suite.
- The mock's fixture dates are in 2026, so a test must fix the clock, or it fails once they are over a year old.
- Before the backend release the endpoint is a 404 in production, and the section would show its error. The merge hold covers this.

## Proof

- Criteria 1, 10: service, mock and handler tests.
- Criteria 3, 4, 5, 9: `activity.test.ts`, run in more than one time zone where a date is formatted, and component tests at 288, 343 and 672px widths.
- Criteria 2, 6: component tests per state.
- Criteria 2, 5, 7, 8: e2e at 320, 375 and 1280px in both themes, axe, large text, another player's page and the preview with a check that no request goes out.
- Live drive on the mock dev server: the changed path in both themes at 320, 375 and 1280px, by keyboard, plus the preview and another player's page.
- Measured on `origin/main` (41a78638): `grep -rn "When you play\|insights/activity" app/src app/e2e` finds only the schema and the generated types, so each "absent" test sits beside a "present" one that differs in one condition.
