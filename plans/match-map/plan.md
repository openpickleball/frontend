# Plan: Show a match map (issue #920)

**Status:** done. Approved by the maintainer on 2026-12-26 with option 2a (https://github.com/openpickleball/frontend/issues/920#issuecomment-8097416173).

Risk tier: High. No forced trigger applies. It starts at Low, and goes up for pointer, touch and layout behavior that a unit test cannot fully exercise, and for more than a few files. It only reads, and changes no auth, stored data or outward message. #799, a section of the same kind, was Medium.

Domain skills:

- superpowers:test-driven-development: invoke.
- dataviz: invoke before the marks. Our tokens and shared chart parts win over its palette.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on the new strings. A changed string is changed here too.
- context7: only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, the section, chart parts and states already exist.
- Django, allauth, Celery, ninja, Expo, React, payment and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/me/insights/match-map?format=singles|doubles` (`get_my_match_map`, openpickleball/backend#851) is on backend `main` (1d83a1f0) and not in v0.2.0, the latest release. Production answers 404. The app's schema snapshot had no match map until PR #980 (#769) brought it.
- The answer: `format`, `state` (`empty`, `sparse`, `ready`), `minimum` (5), `needed`, `matches_compared`, `matches_left_out`, `older_matches_count`, `matches`, `demonstration`. Each match, oldest first: `code`, `played_on`, `result` (`win`, `loss`, `neither`), `opponent_rating` (just before the match, the mean of the two in doubles), `opponent_reliability`, `provisional`.
- `matches` is empty under 5, and holds at most the newest 200. `matches_left_out` can be above 0 in every state.
- The player's own rating is not in it, on purpose. The line comes from the rating history that Insights already loads (`RatingHistorySeries`), whose changes are dated by when they were recorded.
- The nearest code is `results-against-rating.svelte` (#798) for the read, states, label and chart, and `highlights-view.svelte.ts` (#799) for the fetch.

## Decisions

Settled here. The maintainer can change any of them with the approval.

- **Where:** a section named "Match map" on your own Insights only (`owner.yours`), after Highlights and before How you play. It follows the format pick, with one read per format (`OwnFormatView`), apart from the profile. A 404 leaves it out, with no word about it.
- **Across is the date, not the order.** The line has dates of its own, so both need one time scale. It runs from the first match's day to the last match or rating change, whichever is later. A match has a date and no time, so it is placed at the start of its day in the player's own time zone, worked out from the year, month and day, which holds when the clocks change. The labels at both ends are the day in that zone, as in Rating history (`formatRecordedAt`). A match's own date, in the tooltip, the table and the names, stays its calendar date.
- **Marks:** a win is a filled circle, a loss a hollow square, as in Streaks on the same page, and no winner a short dash. Wins use the `neutral` tone and the other two `subtle`, never green or red. A key names the marks and the line. In a chart with less than 2.5px across per mark (200 on a phone), the marks are drawn at three quarters of the size, because at full size they hid the line. Their targets stay as large.
- **The line** is the history's changes in the picked format from the start of the first match's day, in the player's own time zone, as sent, under the marks. It breaks where a recount removed the rating. A change that stands alone draws no line: a line needs two points, and a lone dot would read as a win. No value is worked out to start or end it at the edge. When the history failed, has nothing in that time, or stopped at the latest 500, the marks still show, with the part of the line there is.
- **One tab stop** and the arrow keys walk every match in the order sent, overlapping ones included.
- **The pointer picks the nearest mark in both directions.** Today's charts go by x alone, which would hide all but one match of a day. A press opens that match.
- **The rating has no reliability beside it.** The API sends it from 0 to 100 with no level and asks apps to show it, but `app/AGENTS.md` never shows that number. Highlights made the same choice. The value is not mapped. It needs a level from the backend first.
- **`provisional` is not shown per match.** The note says that values can change, as in the two sections above.
- **The table** holds every mark: Date, Result, Other team's rating. The line's own numbers stay in the table under Rating history on the same page, because the two have different dates.
- **Words.** `{Format}` is Doubles or Singles. Numbers as sent, ratings to two decimals. Singles says "player" for "team".

  | Where | Text |
  | --- | --- |
  | Title | Match map |
  | Summary | 24 {Format} matches, against teams rated 3.12 to 4.05. ("rated 3.40" when both round to the same) |
  | Chart's caption, for a screen reader | 24 {Format} matches by date and the other team's rating, oldest first, with your own rating as a line. (the end only with a line) |
  | Chart's name, for a screen reader | Your {Format} matches by date |
  | List where marks overlap | 3 matches at this spot, then each mark's name, newest first |
  | Key | Won / Lost / No winner (only when there is one) / Your rating (only with a line) |
  | Mark's name | 8 Nov 2026: Won, other team rated 3.41 |
  | Tooltip | 3.41 other team's rating / Won / 8 Nov 2026 |
  | Table caption | Your {Format} matches by the other team's rating, newest first |
  | Note | Each mark is one match, as high as the other team's rating just before it. (Doubles: In doubles, that is the average of the two players.) The line is your own rating, by the day each change was recorded, so it can be later than the match. These values can change when ratings are recalculated. (The sentence about the line only with a line.) |
  | Note, older matches | The map shows your newest 200 matches. 35 older ones aren't shown. ("1 older one isn't shown.") |
  | Left out, every state | 3 more matches that count aren't on the map. Their ratings may not be worked out yet, they may not have been rated, or a player's account may be inactive. (singular for 1) |
  | Sparse | You have 3 {Format} matches with ratings. / Your map shows here after 2 more. |
  | Empty | You have no {Format} matches with ratings yet. / Your map shows here after 5. |
  | Loading | Loading your match map… |
  | Error | Your match map didn't load. / Your match map needs a connection. |

  In the empty state the left out line drops "more". No text says which reason applies, or accurate, trust, confidence, odds, or OPEN rating.
- **The label** is one `DemonstrationBadge` with `yours`, by the title, only when marks show.
- **Not in `services.ts`**, which Home and Sign in download first.
- **Not done:** another player's Insights, a share card, a time range, a mark's kind of doubles.

Decided by the maintainer, 2026-12-26:

- **A press where marks overlap** shows a short list under the chart of the matches at that spot, each a link to its match. A mark that stands alone opens its match at once.

## Acceptance criteria

1. Your own Insights shows one mark per match sent, by date and the other team's rating, and your own rating as a line.
2. Win, loss and no winner differ by shape as well as color.
3. Each match opens from its mark by pointer, touch and keyboard, also where marks overlap (the list, below the chart).
4. "See the numbers" holds every match drawn, with the same values.
5. The section says how many matches are left out, with the possible reasons and never a chosen one, and how many older ones are not shown.
6. One Pilot rating label when marks show, and none otherwise.
7. Loading, empty, empty with matches left out, sparse, full and error states each have a test. A 404 leaves the section out. A failed or empty history leaves only the line out.
8. The app works out no rating and pairs no match with a rating of your own.
9. The section never shows, and its read is never sent, on another player's page or in the preview. Each format is read once. The history gets no read of its own.
10. Works in both themes, at 320, 375 and 1280px, at 320px with 200% text, by keyboard, and with a screen reader's names and roles. axe finds nothing. 200 marks stay usable at 320px.
11. `pnpm check:size` passes with the limits unchanged. The other charts behave as before.
12. Made-up players only. `app/AGENTS.md` describes the section. The full gate passes.

## Files that change

Under `app/`. New files in `src/lib/features/players/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: the backend's `openapi/openapi.json` at 1d83a1f0, with `BACKEND_DIR` at a copy of `origin/main` in a scratch directory, then `pnpm api:gen`. #806 needs the same snapshot. PR #980 (#769), merged first, brought the same one from the same commit, so this PR no longer changes these files. Backend `main` at f3920fee has no change to it.
- `src/lib/mocks/handlers/open.ts`: no change of ours is left. The snapshot makes `rating_change_explanation` required on `GET matches/{code}`, and the mock sent null until PR #980 filled it.
- `src/lib/ui/chart/chart-point.svelte`: a `shape` (`dot`, `square`, `dash`), `dot` when left out, and `small`. `scale.ts` and `pointer.svelte.ts`: the nearest mark in x and y when the chart gives both, and x alone otherwise. Tests beside them.
- `types.ts`: `MatchMap`, `MappedMatch`.
- `match-map-view.svelte.ts`: `fetchMyMatchMap(format)`, null on a 404, and `MatchMapView` on `OwnFormatView`.
- `match-map.ts`: the words, rows, scales, the line's part of the history, and which marks overlap (centers within 8px).
- `match-map.svelte`: the section. The list keeps to the chart's link: a plain press on an overlapped spot shows the list, and Ctrl-click still opens the nearest match. A format pick clears it.
- `index.ts`, and `src/routes/players/[code]/insights/+page.svelte`: the view, loaded as Highlights is, with `series` for the line.
- `src/lib/mocks/handlers/match-map.ts`, registered in `handlers/index.ts`: from the fixtures' `prediction`, as `handlers/highlights.ts` does. 401 signed out, 422 for a missing or wrong format, `no-store`, empty with no player, and a match with no values or an inactive player only counted. The fixtures have no two on one day, so the e2e spec moves one with `__openMock.edit` and no fixture changes.
- `src/lib/mocks/handlers/highlights.ts`: exports `ratedMatch`, which the match map's mock shares.
- Tests: `match-map-testing.ts`, `match-map.test.ts`, `match-map-view.test.ts`, `match-map.svelte.test.ts`, `src/lib/mocks/match-map.test.ts`, new `e2e/match-map.spec.ts`. `e2e/insights.spec.ts`, `match-chance.spec.ts` and `highlights.spec.ts`: the section order only, where they list it. `e2e/profile-preview.spec.ts`: the new read is yours only. `e2e/large-text.spec.ts`: wait for the section.
- `AGENTS.md`: the Insights bullet, the list of labelled sections and the shared chart parts. PR #980 edited this file too and merged first, so `main` was merged into this branch, with the text of both.

## Order of work

1. The schema and the mock's null, in one commit. (`main` has the schema through PR #980 now, and the filled explanation in place of the null.)
2. The mock and its test.
3. The chart parts, test first, with the other charts' tests unedited.
4. The fetch and view, then the words, test first.
5. The section state by state, then the page.
6. e2e, `AGENTS.md`, the full gate, `pnpm check:size`, the live drive. Set the status to done.

## Risks

- **Riskiest: many marks on a phone.** 200 marks in about 260px overlap a lot. The mock dev server is driven with 200, at 320px, before the section is called done.
- **A shared pointer change** can move how the other charts pick a mark. They pass no y and keep today's path.
- **Late records.** Matches entered long after they were played squeeze the line to the right. The note says why the dates differ.
- **First download.** Home is at 227.6 of 228 KB and Sign in at 202.2 of 203 KB. Neither page draws this, but a shared file can grow. If one goes over, find the bytes in this change.
- New `chart-*` test ids can make an unscoped locator in another spec ambiguous. Narrow the locator without changing what it checks.
- An app release before the backend's shows no section, which is safe.

## Hold

The pull request waits until the backend release with `get_my_match_map` (after v0.2.0) is live in production, and for the app release of #954.

## Proof

- Criteria 1, 2, 4 to 8: unit tests of the words and scales, and component tests per state that read the whole section and count labels. A made-up answer whose counts don't add up proves the app prints what was sent.
- Criterion 3: component tests with two marks at one spot, two on one day and one alone, by mouse, touch and keys, then e2e.
- Criteria 9 and 10: e2e at the three widths in both themes with axe, a count of the reads, another player's page, the preview, and the large text spec.
- Criterion 11: `pnpm check:size` against the baseline, and the other charts' tests unedited, apart from section order lists.
- Live drive on the mock dev server (High): every state, 200 marks, no winner, a removed rating, a failed read with Try again, a failed history, at 320, 375 and 1280px in both themes and at 200% text, by keyboard and touch.

Measured on `origin/main` (09fc1c4f), 2026-12-26 (7e831fa6 after it changes only docs and a script):

- `git grep -n -i -E "match.?map|insights/match-map" origin/main -- src e2e ../plans ':!src/lib/api'`, run in `app/`, finds nothing. So a test that the section is absent can only fail on this change, and each one sits beside a test that it is present.
- The first download sizes above, and that the snapshot alone gives one type error, in `src/lib/mocks/handlers/open.ts`, were measured for #769 at the same commits. Not run again here.
