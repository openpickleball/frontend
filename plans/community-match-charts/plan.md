# Plan: Show growth, busiest days and formats on the Community page (issue #793)

**Status:** done

Risk tier: Medium. Low, raised one tier for touching more than a few files (the API snapshot, mocks, a new section, a shared read, and player-facing text on four pages) and for changing text that says what OPEN counts. Not High: the backend rounds, withholds and enforces sign-in, the page only prints what it is sent, and the repository's browser and e2e tests exercise the drawing itself at each width.

Domain skills:

- dataviz: invoke (three bar charts of rounded counts).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the charts use the shared parts, tokens and `Section`, and add no new visual language.
- Django, allauth, Celery, ninja, Expo, email and React skills: not applicable, nothing outside `app/` and `plans/` changes, and the app is Svelte.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: the pull request waits for a backend release with `get_community_insights` live in production (on 2026-12-22 the latest release, v0.2.0, and the live API have no insights operation). The Insights plan's decision 9 also puts community charts after the pilot opens, so it waits for that too.

## Background

- `GET /api/v1/insights/community` (`get_community_insights`, backend#722, merged in backend PR 773) needs sign-in and takes no parameters. It answers `charts`, a list that can be empty. A chart has `chart` (`matches_by_month`, `matches_by_weekday`, `matches_by_format`), `status` (`published` or `sparse`), `released_on`, `methods_version`, `demonstration`, `progress` (`so_far` and `minimum`, only when sparse, and null there once the minimum is met) and `groups` (`name` and `count`, empty when sparse).
- A count has exactly one of `at_least` (rounded down to the nearest 10: "30 or more") and `fewer_than` ("fewer than 10", which can be none).
- Months: the 12 calendar months that end with the month of `released_on`, named `YYYY-MM`. Weekdays `monday` to `sunday` and formats `singles` and `doubles` cover every counted match so far. Months and weekdays count singles and doubles together. Minimums: 10 matches for months, 100 for the others.
- A chart that is missing has no release now (none made yet, or withdrawn). That is not the same as too few matches.
- The count is `Match.objects.counted()`: confirmed, and not held as a possible repeat. It includes a player's report that an organizer or an app confirmed and that is not rated yet, so the app must not say "matches that count" or "rated matches". When you play (frontend#790) made the same choice.
- ADR 0153, CS25: a chart of plain match counts is not marked as a demonstration.
- `/community-stats`, Profile visibility, the Community page's intro and the Community link all have text written before any chart counted OPEN's matches.

## Decisions

- **One section, "Matches in OPEN", after the predictions section,** one new line in `community-page.svelte`. All three charts come from one read, so they share one section, one loading and one error state. Inside it, a `ChartGroup` for each question: "Matches by month", "Matches by day of the week" and "Doubles and singles".
- **No Demonstration label.** Hard rule 3 and the "One Demonstration label per section" bullet are about ratings and ranks. These are counts of matches, the API sends `demonstration: false` for each, and CS25 says the same. The section still obeys the API: it shows one label if a chart it draws says `demonstration: true`.
- **Horizontal bars with the count in words at the end,** as the Insights plan's wireframe note asks ("plain labeled bars with the number at the end of each bar"), for all three charts. No value axis: the words carry the scale.
- **Words for counts:** "30 or more" and "Fewer than 10", with a comma from 1,000. The issue asks for "about" or "more than". "30 or more" is the API's own wording and the exact meaning: "more than 30" would be wrong at 30.
- **"Fewer than 10" draws no bar,** only the words, so it never looks like zero or like a known number.
- **Nothing is worked out.** No total, difference, share, percentage or growth rate. Bar lengths and the summaries compare the values as sent. That is sound: a higher rounded-down count always means more matches.
- **Summaries,** one sentence each:
  - Months: "The busiest of these 12 months was October 2026, with 120 or more matches." When it is the month that is not over: "The busiest of these 12 months is December 2026 so far, with 40 or more matches." The 12 is the number of months sent. The sentence names the range because an older month, which the chart leaves out, can have more matches.
  - Weekdays: "Saturday is the busiest day, with 90 or more matches."
  - A tie at the top names each: "Saturday and Sunday are the busiest days, with 90 or more matches each." For months "The busiest of these 12 months were May 2026 and June 2026, with ... each.", with "so far" after the month that is not over. When every group has the same `at_least`: "Each of these 12 months has 20 or more matches." or "Every day has ...".
  - No group with `at_least`: "Each of these 12 months has fewer than 10 matches." or "Each day has ...".
  - A chart with no groups, such as a sparse one, has no summary.
  - Formats: "Most matches are doubles: 240 or more, against 80 or more in singles." When both counts are the same, no comparison: "Doubles and singles each have 50 or more matches." The words work the other way round too. With a format the app doesn't know, there is no summary: "most" could be false.
- **The month that is not over:** the group whose name is the month of `released_on`. Its label is "Dec so far", its table row "December 2026, so far", its bar is in the `subtle` tone, and the note names it. The words carry it, not the tone.
- **Dates.** Each chart that was sent has a note with its own `released_on`: "As of 21 Dec 2026, before the end of December." for months ("December is not over yet" would be false in the first days of January, until that week's release), "Every match so far, as of 21 Dec 2026." for the other two. A sparse chart has "As of 21 Dec 2026." Dates are formatted as in the rest of the app (en-GB, UTC).
- **The section's closing note:** "Numbers are rounded down and updated once a week. Pending, disputed, voided and on hold matches are left out. The charts by month and by day count singles and doubles together." The left-out sentence is the one When you play uses.
- **States.**
  - Loading: `LoadingState`, "Loading the match charts…".
  - Error: `StatsAlert` with Try again, then focus to the section, offline worded on its own ("The match charts didn't load." and "The match charts need a connection.").
  - Empty (none of the three charts was sent): one `ChartUnlock` for the section, "The match charts aren't available right now.", with no groups and no notes.
  - One chart missing: its group stays, with "This chart isn't available right now.", and the others show. Never "too few matches".
  - Sparse: `ChartUnlock` with "There aren't enough matches for this chart yet.", "It opens at 100 matches." from `minimum`, and the progress line (`progressText`): "30 or more so far.", or "We're just getting started." for `fewer_than`. With `progress: null`, the first sentence only.
  - Full: the summary, the bars and See the numbers.
- **The table** has the same words as the bars: Month, Day or Format, then Matches, in the order of the bars, with full names ("October 2026", "Saturday"). That is the order sent, except that Doubles comes before Singles, as everywhere in the app (the API sends singles first).
- **The drawing is hidden from screen readers** behind a caption that says what it is and where the values are. No tooltip and no tab stops: the words are on the bars, and the table is one key press away. Same as the predictions chart.
- **Layout.** Label, bar, count on one line. When the figure is narrower than 14rem (large text on a phone), a row stacks: the label, the count, then the bar. Labels are "Jan" to "Dec", "Mon" to "Sun", "Doubles", "Singles". Room is worked out from the root font size, read from an invisible one rem wide element, as the other charts do. Measured at 320px and at 200% text, the longest words ("Sept so far", the en-GB short name, and "12,340 or more") fit in 5rem and 7rem, so 14rem still leaves room for a bar. A stacked row has a line for each, because both don't fit on one at 200% text on a 320px phone.
- **A chart name or a group name the app doesn't know** is left out (a chart) or printed as sent (a group), so a later backend can add charts. A count with neither value set, or both, is a broken answer and gives the error state. A published chart with no groups is taken as one that was not sent.
- **One shared read.** `PredictionResultsView` becomes `StatRead<T>` (`stat-read.svelte.ts`: `status`, `value`, `errorKind`, `load`, `retry`, `cancel`), used by both sections, and by frontend#792 later. Behavior does not change.
- **Texts that are no longer true:**
  - Page intro: "Charts about OPEN as a whole, never about one player. Some count matches. None counts OPEN's players yet."
  - Community link on Insights: "See how many matches are played in OPEN, and how OPEN's predictions turned out in a published test."
  - `/community-stats`, first lines: "No chart that counts OPEN's players is in the app yet. This page says how those charts will work, so you can choose now." Then: "The Community page shows how many matches are played in OPEN, and how OPEN's predictions turned out in a published test. Neither counts players." Then: "Community stats are charts about OPEN as a whole. Every signed-in player can see them, counted or not. No chart names a player or links to one."
  - `/community-stats`, What you can't opt out of: "Totals about matches, such as how many were played in a month, include every confirmed match that isn't disputed or on hold as a possible repeat, whoever played it. That includes matches of players under 18 and of players who left rankings." and "The Community page shows them rounded down, and says "fewer than 10" for a small number." The paragraph on totals that anyone can see keeps "will": the live API has no `status/network` yet.
  - Profile visibility: "Community stats are charts about OPEN as a whole. None that count players are shown yet." in place of "will be", for both intros. The switches' notes are about charts of players, so they keep "will".
  - Nothing says that the rating spread is there. It stays only where the page explains who will be counted.
- **The policy pages do not change** (they change weekly, frontend#778). Version 27 says "OPEN will show community stats" and that totals "will include every match that counts toward ratings". The last comment on frontend#778 already collects better words for both.
- **The API snapshot** is the backend's `main` at the commit named under Proof, copied whole, as earlier refreshes did. It also brings `event_label` on an Event's match, two filters on `list_event_matches` and `list_event_results_files`. The mocks fill `event_label` with an empty string, and no screen uses any of these.

## Acceptance criteria

1. The Community page has a "Matches in OPEN" section with matches by month, by weekday and by format, from one read of `GET insights/community`.
2. Every count is in the API's words, "N or more" or "fewer than N", in the bars, summaries and tables. "Fewer than 10" is never shown as zero or as a bar, and no total, share or difference is shown anywhere.
3. The last month is marked "so far" in the chart and the table.
4. Loading, empty, sparse, full and error states each have a component test. So do one missing chart beside two that show, and a sparse chart with progress `at_least`, `fewer_than` and null.
5. Try again loads again and puts focus on the section. A late answer after the page is left is dropped.
6. No Demonstration label for `demonstration: false`, and exactly one in the section when a drawn chart says true.
7. Works in both themes at 320, 375 and 1280px, and at 320 and 390px with 200% text: no sideways scroll, no label that overlaps another or leaves the chart. The tables open by keyboard, and axe finds nothing.
8. A signed-out visitor is sent to sign in (from frontend#794, still covered). The mock answers 401 with nobody signed in.
9. The page intro, the Community link, `/community-stats` and Profile visibility say only what is true with these charts live, and nothing suggests that the rating spread is there.
10. A failure of these charts doesn't hide the predictions, and the reverse.
11. The full gate passes.

## Files that change

All under `app/` unless named.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts` (generated), and the mocks and tests that build an Event's match (`event_label`).
- New `src/lib/mocks/community.ts` (made-up counts, with some months under 10), `src/lib/mocks/handlers/community.ts`, registered in `handlers/index.ts` beside the predictions handler, and `src/lib/mocks/community.test.ts`.
- New in `src/lib/features/community/`: `match-charts.ts` (pure: mapping, words, summaries, rows, states), `match-charts.svelte` (the section), `count-bars.svelte` (the bars, for any of the three), and their tests `match-charts.test.ts` and `match-charts.svelte.test.ts`. `types.ts` and `services.ts` (`fetchCommunityCharts`) gain theirs.
- `stat-read.svelte.ts` in place of `prediction-results.svelte.ts`, with its test renamed, and `prediction-results.svelte`.
- `community-page.svelte` (the line, the intro, a `fetchCharts` seam), `community-link.svelte`, `index.ts` (the how-to-add note), with their tests.
- `src/lib/features/players/community-stats.svelte`, `privacy-settings.svelte`, with their tests. The comments in `settings.ts` and `index.ts` there are about charts of players, so they stay.
- `e2e/community.spec.ts` (the new section, and `chart-numbers` scoped to a section), `e2e/large-text.spec.ts` (wait for the bars), and any e2e that quotes a changed text.
- `AGENTS.md`: the Community and How community stats work bullets.
- `plans/community-match-charts/plan.md` (this file, repository root).

## Order of work

1. The API snapshot: put `git -C <backend> show origin/main:openapi/openapi.json` in a scratch directory as `openapi/openapi.json`, run `BACKEND_DIR=<that directory> pnpm api:pull`, then `pnpm api:gen`. Fix the mock types. Record the commit under Proof.
2. The mock and its handler, test first.
3. `StatRead`, with the predictions section moved onto it and its tests still green.
4. `match-charts.ts`, test first.
5. The bars and the section with every state, test first. Then the line in the page.
6. The texts, test first.
7. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- **Reading a hidden number.** Drawing "fewer than 10" as a short bar, or adding counts up, would tell players something false. Tests check that such a row has no bar.
- **Words that promise too much.** The counts are not "matches that count". A missing chart is not "too few matches".
- **Labels at 200% text on a 320px phone.** Hence the stacked rows. `match-charts.svelte.test.ts` checks the boxes of the texts and bars, and e2e checks that the page doesn't scroll sideways.
- **Time zones.** Month names and dates are formatted in UTC from calendar dates, never through local time.
- **frontend#792** adds the rating spread to the same page, and changes the same texts again.

## Proof

- Criteria 1 to 6 and 10: `match-charts.test.ts`, `match-charts.svelte.test.ts`, `community-page.svelte.test.ts`, the `StatRead` test.
- Criterion 7: `match-charts.svelte.test.ts` for the boxes of the texts and bars, `e2e/community.spec.ts`, `e2e/large-text.spec.ts`, `e2e/a11y.test.ts`, and the live drive at each width in both themes, with screenshots looked at.
- Criterion 8: `mocks/community.test.ts` and `e2e/community.spec.ts`.
- Criterion 9: `community-stats.svelte.test.ts`, `community-page.svelte.test.ts`, the link's test, and a read of the texts beside the policy.
- Each new test file passes the type check and about ten runs, some with every core busy, before it is called done. A frozen test gets the same before it is frozen.
- No planned test says that two inputs behave alike or that a phrase is absent on `main`, so there is nothing to measure there first.
- API snapshot taken from backend commit: 8d5287bb35c63249b7ba3b8d2439ab9fedd48e1e (`origin/main`, 2026-12-22).
