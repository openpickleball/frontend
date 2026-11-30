# Plan: Show a player's stats summary on their profile (issue #364)

**Status:** done

Risk tier: High. Low, raised one tier each for stateful UI a unit test cannot fully exercise (a section the profile waits for, Try again, the chart's format switcher), altering existing behavior (the profile's tiles and chart drop the doubles breakdown), and more than a few files. No auth, permission or migration change: the backend enforces `stats_visibility` (hard rule 6). The tier comes only from the scope the maintainer set on #364, so it counts as approved (see Decisions).

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, 320px, names).
- dataviz: not applicable because no chart or stat tile is designed here: `FormatStats` and the chart are reused, and the chart only gets a filter on its formats.
- frontend-design, impeccable: not applicable because there is no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #369. Builds on #334 (PR #392), which built `PlayerStatsView`, `FormatStats`, `RecordStrip` and the `breakdown` prop on `RatingsCard`.

## Goal

A signed-in player sees another player's stats on `/players/[code]`, as that player's settings allow, and the profile shows only Singles and Doubles: the stats, the rating tiles and the rating history chart's formats.

## Acceptance criteria

1. `/players/[code]` shows a "Stats" section (`FormatStats` with `name`, `breakdown={false}` and `reliability={false}`) below "Current ratings" and above "Rating history". Each Singles or Doubles block shows what the backend sent: Played, Won, Lost, points won percentage, points per game won and lost, and for doubles the average partner and opponent ratings, when sent with their reliability (the reliability line itself is left out, see criterion 11). Null figures are left out. Every block carries the Demonstration label while the backend says `demonstration`. Nothing is worked out in the app (hard rule 2).
2. The profile loads the stats with the ratings and the other sections, and waits for them, so the Stats section never shows and then vanishes. Try again on the page loads the stats again. A late answer for an earlier code is dropped.
3. States: a stats 404 (hidden by `stats_visibility`, or no player) leaves the section out with no word about why; no counted match says "No counted matches yet."; only breakdown formats says "No counted Singles or Doubles matches yet."; a failure shows the alert with Try again, which loads the stats again ("Loading stats…") and then puts focus on the Stats section, not the page body.
4. The profile's "Current ratings" pass `breakdown={false}`: only Singles and Doubles tiles. With only breakdown ratings it says "{name} doesn't have a Singles or Doubles rating yet."
5. The profile's rating history chart offers and opens only on Singles and Doubles (`RatingHistoryChart` gets a `breakdown` prop, default `true`; `PlayerRatingHistory` passes `false`). Its switcher, default format, table, reliability line and Demonstration label use only those changes. When Singles and Doubles have nothing to plot but the whole history does (only breakdown changes, or a removed Singles or Doubles rating next to breakdown points), it says "No Singles or Doubles rating changes yet.", or "No Singles or Doubles rating changes in the latest 500." when the read stopped at 500 changes (Decisions 9 and 10).
6. The player's own Ratings tab and Home are unchanged (they keep the breakdown).
7. No copy calls a rating "official" or an OPEN rating (hard rule 3). Made-up players only (hard rule 1).
8. Usable at 320px (no sideways scroll) and with a keyboard. Both themes have no WCAG 2.1 AA violations on a loaded profile.
9. Uses the generated API types; no schema change.
10. Docs: `features/players/index.ts` and `app/AGENTS.md` (if a rule changes) describe the profile's stats and the format limit.
11. Reliability shows once on the profile, on the Singles and Doubles rating tiles (Decision 4). `FormatStats` takes `reliability` (default `true`) and the profile passes `false`: no "Reliability" line under the mean ratings, which still show only when sent with their reliability. `RatingHistoryChart` takes `reliability` (default `true`) and `PlayerRatingHistory` passes `false`: no reliability line next to the chart, none in the tooltip, no Reliability column in the table, and none in a point's name (there is none today). The line that says a recount removed the rating stays. The match feed shows none, as today. The Ratings tab and Home keep every reliability.

## Files that change

- `app/src/lib/features/players/player-profile.svelte`: optional `stats` prop (`PlayerStatsView`), loaded with the section and rendered as `FormatStats` after `RatingsCard`; `breakdown={false}` on `RatingsCard`.
- `app/src/lib/features/players/format-stats.svelte`: Try again puts focus on the section once the stats settle; `reliability` prop.
- `app/src/lib/features/players/rating-history-chart.ts`: `mainFormatChanges(changes)`, the changes in `MAIN_FORMATS` only.
- `app/src/lib/features/players/rating-history-chart.svelte`: `breakdown` prop; every derived value reads the filtered changes; the Singles-or-Doubles empty lines of criterion 5; `reliability` prop.
- `app/src/lib/features/players/player-rating-history.svelte`: passes `breakdown={false}` and `reliability={false}`.
- `app/src/routes/players/[code]/+page.svelte`: makes a `PlayerStatsView` and passes it as `stats`.
- `app/src/lib/features/players/index.ts`: doc comment.
- `app/src/lib/features/players/ratings-card.svelte` and `record-strip.svelte`: one doc comment line each, naming the profile at `/players/[code]`.
- `app/src/lib/mocks/fixtures.ts`: Oren gets a made-up `doubles` rating and a matching rating history change, so a profile shows a Doubles tile and chart (his stats already have doubles).
- Tests: `rating-history-chart.test.ts`, new `rating-history-chart-breakdown.svelte.test.ts`, `rating-history-chart-reliability.svelte.test.ts` and `format-stats-reliability.svelte.test.ts`, the frozen `rating-history-chart-truncated-breakdown.svelte.test.ts` and `rating-history-chart-removed-breakdown.svelte.test.ts`, `player-rating-history.svelte.test.ts`, `player-profile.svelte.test.ts` and a new `player-profile-stats.svelte.test.ts`, `format-stats.svelte.test.ts` (retry focus), `e2e/players.spec.ts`.

## Order of work

- [x] `mainFormatChanges` with node tests.
- [x] Chart `breakdown` prop with browser tests (switcher shows only Singles and Doubles; opens on one; only-breakdown history says so; default keeps every format).
- [x] `PlayerProfile`: tiles `breakdown={false}`, `stats` prop, browser tests for every stats state, waiting, retry, and breakdown left out even when sent.
- [x] Reliability once (Decision 4): `reliability` on `FormatStats` and the chart, with browser tests.
- [x] `FormatStats` retry focus, with a browser test.
- [x] Route and fixtures (Oren's doubles rating), e2e in `players.spec.ts`: stats on Oren's profile at 320 and 1280, Nell's hidden, Idris's empty, Tamsin's chart on Singles with no breakdown formats, axe in both themes.
- [x] Docs, then the gate.

## Risks

- Oren's new doubles rating changes what tests that read his ratings expect (the profile e2e, the a11y route test, fixture consistency tests).
- The chart's default format now depends on the filter: Tamsin's profile opens on Singles, whose newest change removed it. Rule 3 of `defaultChartFormat` already covers it.
- `#347` edits `features/players/index.ts` in parallel: rebase before pushing.

## Proof

- Criterion 1, 3, 4: browser tests of `PlayerProfile` with a stand-in stats fetch.
- Criterion 2: browser test that the profile waits for a hanging stats fetch, and drops a late one.
- Criterion 5: node tests of `mainFormatChanges`, browser tests of the chart with `breakdown={false}`, and the e2e on Tamsin's profile.
- Criterion 6: the existing Ratings tab and Home tests stay green unchanged.
- Criterion 7, 8: e2e asserts no "OPEN rating" or "official" on the profile, a 320px no-scroll check, and axe in both themes.
- Live drive: `pnpm dev` with mocks, Oren's, Nell's, Idris's and Tamsin's profiles in both themes at 320, 375 and 1280, keyboard through the Stats section and the chart switcher, and a stats failure with Try again.

Measured on `origin/main` (ec6bbb5): the profile's tiles and chart offer the breakdown today (`e2e/players.spec.ts:218` asserts mixed doubles), so the new "breakdown absent" tests are red before the change, as they should be.

## Decisions

1. The scope (stats for Singles and Doubles only, and limiting the profile's tiles and chart to Singles and Doubles) is the maintainer's, on #364 (2026-11-29). The High tier comes only from that scope, so it counts as approved.
2. `e2e/players.spec.ts`'s "charts another player's rating history" test asserted the breakdown on a profile. The maintainer rule reverses that, so it is rewritten, not frozen.
3. The stats load inside `PlayerProfile` (an optional `stats` prop), not through the route's `children`, so the page waits for them like the ratings and the browser tests can drive every state. `FormatStats` is in the players feature, so no layer rule is crossed.

Maintainer rule, 2026-11-29: reliability once, on the tiles.

4. On another player's profile reliability shows once, next to each Singles and Doubles rating tile (`RatingsCard`, as before). The Stats section shows the mean partner and opponent ratings without their "Reliability" line, and the rating history chart shows no reliability (the line next to it, the external rating line, the tooltip line and the table column). A mean still shows only when the backend sent its reliability, so the rule that a mean never stands without one holds for the data; only the line is hidden. The match feed shows none, as before. The Ratings tab and Home are unchanged. The chart takes its own `reliability` prop rather than reading `variant` or `breakdown`: `variant="profile"` is also how the chart's own tests show reliability, and `breakdown` is about formats, so one switch per rule keeps each readable. The e2e asserts that "Reliability" appears on the profile only inside the rating tiles.

Made while building it:

5. Your own code at `/players/[code]` shows the same page, so it follows the same rules: only Singles and Doubles in the tiles, the stats and the chart, and reliability only on the tiles. Your full view, with the breakdown, stays on the Ratings tab and Home. So the e2e for Tamsin's own profile now expects "Tamsin Vale doesn't have a Singles or Doubles rating yet." (her current ratings are mixed and women's doubles), her two stats blocks, and the chart opening on her singles, where her singles match against Oren on 22 Oct (`ZZZ00000001`) is the linked point the e2e opens.
6. Oren's new doubles tile shows "48 matches" and "Last played", because the backend shares those on Singles and Doubles. The e2e that said the backend holds them back on a doubles category read his men's doubles tile, which the profile no longer shows.
7. `app/AGENTS.md` is unchanged: no layout, spacing or tooling rule changed. The players feature doc in `features/players/index.ts` carries the profile's rules.
8. No fixture player has both a Singles and a Doubles history, so no profile shows the chart's format switcher in the mocks. The live drive walked the switcher by keyboard on the Ratings tab (same component, every format), and `rating-history-chart-breakdown.svelte.test.ts` covers it with `breakdown={false}`. The stats failure in the live drive came from wrapping `fetch` in the page before load, so the mock itself never fails.

Review round 1:

9. The chart reads at most 500 changes. With the breakdown left out, when the latest 500 are all breakdown changes the profile says "No Singles or Doubles rating changes in the latest 500.", not "yet", because older Singles or Doubles changes may exist. Frozen test: `app/src/lib/features/players/rating-history-chart-truncated-breakdown.svelte.test.ts`.
10. The Singles-or-Doubles empty line shows when the Singles and Doubles changes have nothing to plot and the whole history has points, not only when there are no Singles or Doubles changes at all. So a singles rating a recount removed, next to plotted mixed doubles, says "No Singles or Doubles rating changes yet." and not "No rating changes yet.". Frozen test: `app/src/lib/features/players/rating-history-chart-removed-breakdown.svelte.test.ts`.
