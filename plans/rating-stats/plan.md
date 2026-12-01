# Plan: Show the record on Home and rating stats on the Ratings tab (issue #334)

**Status:** done

Risk tier: High. Low, raised one tier each for stateful UI a unit test cannot fully exercise (several loads, paging, links), altering existing behavior (Home's match-count link goes, the Ratings tab's list becomes "What moved it"), async loads per row, and more than a few files. No auth, permission or migration change: the backend enforces `stats_visibility` (hard rule 6).

Domain skills:

- superpowers:test-driven-development: invoke.
- dataviz: invoke for the stat tiles and the record strip (stat tile and KPI row guidance, both themes).
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, 320px, screen reader names).
- frontend-design, impeccable: not applicable because the parts use the existing tokens, `Section` and type scale, with no new visual direction.
- dataviz chart guidance: not applicable to the chart itself, which is reused as it is (#363).
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #369. Uses openpickleball/backend#359 (backend PR #409). The stat parts are reused by #364.

## Schema sync

Measured on 2026-11-29: `src/lib/api/schema/open.json` (from backend 6faaa1a, PR #377, and refreshed again by #370) already has `get_player_stats` (`GET /api/v1/players/{code}/stats`, `PlayerStatsOut`, `FormatStatsOut`), the matches `show` filter, and `RatingHistoryItemOut.match` and `.delta`. Compared with backend `origin/main` (06c62c1) by `jq -S`: `FormatStatsOut`, `PlayerStatsOut`, `RatingHistoryItemOut` and the stats path are identical. Backend main adds only `stats/partners` and `stats/head-to-head/{opponent_code}` (backend#416, for other issues) and one description line. No regeneration in this PR.

## Acceptance criteria

1. `fetchPlayerStats(code)` in `features/players/services.ts` reads `GET players/{code}/stats` (`get_player_stats`) with the generated types and returns `null` on its 404. A mapper `toPlayerStats` (in `stats.ts`) keeps the backend's figures as sent, in `FORMAT_ORDER` (Singles and Doubles first, see Decision 18), and leaves out a format the app doesn't know. Nothing is added, averaged or rounded into a new figure; display formatting only (see Decisions for number formats).
2. A loader `PlayerStatsView` (`stats.svelte.ts`) loads the stats for one code: `status` `idle`, `loading`, `ready`, `hidden` (404) or `error` with `errorKind`; late answers for an earlier code or after `cancel()` are dropped; `retry()` loads again. It fits `ProfileSection`, so #364 can pass it to `PlayerProfile`.
3. `RecordStrip` (`record-strip.svelte`): one row per format the backend sent, Singles and Doubles first, then the doubles breakdown (mixed, women's and men's doubles) under a quieter "Doubles breakdown" group label, left out when there is none. `breakdown={false}` leaves the breakdown and its label out, for #364. Each row has the format name and Wins, Losses and Played as sent (a `dl`, not links; a tied match counts as played but is neither a win nor a loss, so nothing assumes wins plus losses equal played). No total across formats. The Demonstration badge shows when the stats say `demonstration`. States: loading, failed (one line, no alert), hidden (left out), no counted match ("No counted matches yet.").
4. Home: `RecordStrip` sits under the rating tiles. The `all-matches` match-count link next to "Needs you" is removed; "See all N in Matches" and the nav stay the ways to Matches. `HomeView` takes the stats loader as an optional prop, like `ratings`, so its tests pass a stand-in.
5. `FormatStats` (`format-stats.svelte`): one block per format the backend sent, Singles and Doubles first as groups, then the doubles breakdown under one quieter "Doubles breakdown" group label (left out when there is none, and with `breakdown={false}`). Each block has the format name, the Demonstration badge, and: Played, Won, Lost, points won percentage, average points per game for and against, and, for doubles formats only when the backend sent them (not null), average partner rating and average opponent rating, each with its reliability next to it ("Reliability: N out of 100"), as the OPEN standard requires. Null figures are left out, never shown as 0. Takes an optional `name` so #364's copy can speak about another player. Same states as the strip, plus an `errorKind`-aware alert with Try again.
6. Ratings tab: a "Stats" section with `FormatStats`, under "Current ratings" and above "Rating history".
7. Ratings tab: the paged list under the chart becomes "What moved it", its own `Section` under "Rating history" (the chart stays in "Rating history"). Each `live_update` row with a `match` is one link to `/matches/{code}` and shows the match's format, the date it was played and the score from the player's side, then the change as sent (`formatDelta(delta)`, signed, real minus sign) and the rating after it with its reliability. Rows not caused by one match (`replay`, `removed`) are not links and keep the `CHANGE_KINDS` title and text that say why. Newer and Older paging stays as it is. The match details come from `getMatch` in `features/matches`, one read per listed match (up to 5 a page), and the list is built in `features/matches` and passed into `RatingsPage` by the route as a snippet, the way the profile takes the match feed; while a match loads the row shows the recorded date and change, and if it fails or 404s the row still shows the change, the recorded date and still links.
8. Demonstration: every block built on ratings (the strip, each format block, each "What moved it" row) shows the Demonstration badge while the backend marks it `demonstration`. No copy says "OPEN rating" (hard rule 3).
9. Privacy: a 404 from stats hides the strip and the Stats section, with no error. The app never decides visibility itself.
10. Mocks: an msw handler for `get_player_stats` in `handlers/open.ts` with made-up fixture stats in `fixtures.ts` (a singles and a doubles format, one null average), following the same guard and 404 rules as ratings; schema-drift and fixture tests pass. Made-up players only (hard rule 1).
11. Usable at 320px (no horizontal page scroll, figures wrap) and with a keyboard (every row link reachable in order with a visible focus ring, accessible names unique per row).
12. #129: if `ratings-card.svelte` or `match-row.svelte` is touched, adopt Card or Item there in this PR and comment on #129. The plan does not touch either.
13. `features/players/index.ts` doc comment and `app/AGENTS.md` (if any rule changes) describe the new parts.

## Files that change

- `app/src/lib/features/players/`: `services.ts` (fetch), new `stats.ts`, `stats.svelte.ts`, `record-strip.svelte`, `format-stats.svelte`, `ratings-page.svelte`, `rating-history.svelte` (its list moves to "What moved it"; the component stays only if still used), `types.ts`, `index.ts`, plus tests next to each.
- `app/src/lib/features/matches/components/home-view.svelte` and its test; a new `features/matches/components/what-moved-it.svelte` (and a small loader for the per-row match reads) with tests; `app/src/routes/ratings/+page.svelte` passes it in.
- `app/src/lib/mocks/handlers/open.ts`, `fixtures.ts`, `store.ts`, their fixture test and the handler index test.
- `app/e2e/matches.spec.ts` (Home: the record at 320 and 1280, the match-count link gone) and `app/e2e/profile.spec.ts` (the Ratings tab: Stats at 320 and 1280, "What moved it" by keyboard).

## Order of work

- [x] Types, mapper and `fetchPlayerStats` with node tests (404, unknown format, nulls kept).
- [x] Mock handler and fixtures; schema-drift test.
- [x] `PlayerStatsView` with node tests (late answer, cancel, retry, hidden).
- [x] `RecordStrip` and `FormatStats` with browser tests (every state, 320px, Demonstration badge, null averages left out, singles without averages).
- [x] Home: strip in, count link out; update `home-view.svelte.test.ts`.
- [x] Ratings tab: Stats section and "What moved it" with browser tests (links, keyboard order, replay rows not links, a failed match fetch).
- [x] e2e on the mock build; docs; gate.
- [x] #398: one Format switcher drives Stats and the Rating history chart, one format at a time, on the Ratings tab and another player's profile (Decision 21).
  - Note: #408 replaced the switcher with a format picker at the top of the page, opening on Doubles > Overall, and moved "What moved it" to a Rating history page. See `plans/home-ratings-profile/`.

## Risks

- Removing the match-count link changes Home tests and e2e that click `all-matches`.
- Per-row match reads (5 per page) can race paging: drop late answers per page.

## Proof

- Criteria 1, 2, 9: node tests on the mapper, service and loader with a cookie-jar client against the mock handlers.
- Criteria 3 to 8, 11: browser tests per component and page; an e2e on the Ratings tab and Home at 320 and 1280.
- Live drive: `pnpm dev` with mocks, Home and the Ratings tab in both themes at 320, 375 and 1280, keyboard only through "What moved it", reduced motion, and a stats 404 (another fixture player with stats kept private).

## Decisions

Answered by the maintainer on 2026-11-29, approving the plan:

1. Home shows the record per format (each format the player has played). No totals worked out in the app, and no backend change for now.
2. Wins, Losses and Played show as the backend sends them. A tied match counts as played but is neither a win nor a loss (the issue body now says so).
3. "What moved it" reads each listed match (up to 5 a page) in the matches feature and shows the list on the Ratings tab. No backend change.
4. A separate "Stats" section per format. No "last played" there: #370 put matches played and last played on the rating tiles.
5. Points won percentage is shown.

Made while building it:

6. Number formats, display only: points won percentage to one decimal with a percent sign ("53.3%"), points per game to one decimal ("9.5"), partner and opponent mean ratings to two decimals like every rating, and their reliability as a whole number out of 100 like every reliability. Counts show as sent.
7. The mock's fixture stats are made up. The mock stands in for the backend, so it works out the per-game means and the share of points from its made-up sums. Nell now keeps her stats private too, so a fixture player gives the 404.
8. `RecordStrip` is a section titled "Your record" (plain "Record" for another player, with `name`), because the nav already has a Record tab that records a match. It has one Demonstration badge next to the title rather than one per row, because the rows are counts, not ratings, and one badge covers the strip. The section shows while loading, on a failure and, when no match has counted, with "No counted matches yet."; only a 404 leaves it out. The badge shows when there is at least one row and the stats or any row say `demonstration`. Its failure line is one sentence with no Try again: Home has no alert for it, and reloading the page tries again.
9. Copy for another player (`name` given): "Loading the record…", "We can't load this record right now.", "Loading stats…" and "These stats didn't load.". "No counted matches yet." reads the same for both.
10. `FormatStats` labels: Played, Won, Lost, Points won (the percentage), Points won per game, Points lost per game, Average partner rating and Average opponent rating, each mean with "Reliability: N out of 100" under it. A mean shows only when both it and its reliability came, so a rating never shows without its reliability. Each format is a group with an `h3` group label.
11. "What moved it" names the rating format of the change ("Mixed doubles"), not the match's own format ("Doubles"): it is finer, it is what moved, and it shows while the match still loads. Once the match is read the row says "Played 15 Oct 2026" and the score; until then, and when the read fails or 404s, it says "After a match, 17 Nov 2026" with the recorded day. Each link's name is one sentence, so every row has its own.
12. The list stays `RatingHistory` in `features/players`, with a new optional `row` snippet given the change and the plain row. `WhatMovedIt` in `features/matches` passes the linked row and falls back on the plain row for a recount or a removal, so the paging, states and copy stay in one place. `RatingsPage` takes it as a `moved` snippet from the route, and its loaders as optional props for tests.
13. `MovedMatches` reads with `getMatch(code, { remember: false })`, so these reads never change the match cache other lists share.
14. The "Rating history" section now holds only the chart. When there is nothing to plot it is left out, so its title never stands over nothing, and "What moved it" says that nothing has changed the ratings yet.
    - Note: since #408 the section stays and says so itself, since "What moved it" left the tab. Decision 15's focus fallback is still there, for a section that goes away.
15. Because the Rating history section can now go away, the Ratings page title takes focus (`tabindex="-1"`, as the profile and match pages do) when the chart's Try again lands with nothing to plot. The chart already falls back to `h1[tabindex]`, and the page title had none, so focus fell to the page body.
16. `MovedMatches` keeps every match it has read for as long as the Ratings page is open, and reads only the codes it has not read. A failed read, or one still out when the page changed, is tried again. So the same page loaded again, or Older then Newer, reads nothing again and no row falls back to the recorded day. Late answers are still dropped, and reads still skip the match cache.
17. The record strip's figures sit in three equal columns across the full width, not in a fixed `max-w-60`, which `app/AGENTS.md` does not allow. Each format's name sits above its figures, so the columns line up from one format to the next and have room at 320px.

Maintainer rule, 2026-11-29:

18. OPEN will have two main ratings, Singles and Doubles. Mixed, women's and men's doubles are a breakdown, for the player only. `ratings.ts` holds the one order every part follows (`FORMAT_ORDER`: Singles, Doubles, Mixed doubles, Women's doubles, Men's doubles) and which formats are main (`MAIN_FORMATS`) and which are the breakdown (`BREAKDOWN_FORMATS`). So the chart's format switcher follows it too. `RecordStrip` and `FormatStats` show Singles and Doubles first, then the breakdown under a "Doubles breakdown" group label (an `h3` in the group label style, never a section title), with smaller figures and plain format names under it. `breakdown={false}` leaves the breakdown out, for another player's profile (#364). "What moved it" and the chart keep each change's own format, with no grouping. No copy calls any of them "official" or an OPEN rating (hard rule 3). Two gaps against the rule were closed in the same way: the rating tiles (`RatingsCard`, on Home and Ratings > Current ratings) show Singles and Doubles as the main tiles, then the breakdown under the same "Doubles breakdown" group label in quieter tiles (`text-2xl` figures, not `text-3xl`), and take the same `breakdown` prop. Every tile keeps its Demonstration label. On the Ratings tab each also keeps its reliability lines; Home's tiles are `compact`, which shows only the format, the number and the badge, as before this change, with reliability on the Ratings tab. Touching `ratings-card.svelte` brings in #129: each tile is the content part of the shadcn-svelte `Card` already in `src/lib/ui/card/` (`CardContent`, a `div`, restyled to our tokens), not the `Card` root, which renders a `section` and would make each tile an unnamed section inside its list item. The shared `Card` is left as it is. The tile adds its own `border-line` and padding, while the section stays our `Section`, as app/AGENTS.md's one-section pattern asks. And the chart opens on a format the player still holds a rating in, on the Ratings tab and on a profile alike. A format is current when its newest change did not remove the rating (a `removed` change from a recount). The chart opens on Singles or Doubles when one is current, the one with the newer change; else on the format of the newest plotted change in a current format; and only when a recount removed every rating, on the format of the newest plotted change. So the fixture player, whose singles rating a recount removed, opens on mixed doubles, not on a removed rating.
19. The e2e "has no WCAG 2.1 AA violations on every pill" timed out once at 33.6s in a full run after the rebase. Alone it takes about 7 seconds on this branch and on `origin/main` alike, and about 12 seconds in a full run on both; two full runs on each passed. It is not caused by this branch: it nears the 30 second default only when the machine is busy, so it is left as it is.
20. With `breakdown={false}` and only breakdown formats (a player who has played only mixed doubles, say), the parts no longer say there is nothing. `RatingsCard` says "You don't have a Singles or Doubles rating yet." (or "{name} doesn't have…"), and `RecordStrip` and `FormatStats` say "No counted Singles or Doubles matches yet.". A truly empty answer keeps the plain lines.

Maintainer decisions on #398, 2026-11-29, approving the mocks:

21. With four formats the stacked Stats were several screens long on a phone, so Stats and the Rating history chart now show one format at a time, picked with one switcher. `FormatChoice` (`format-choice.svelte.ts`) holds the pick for both. Its options are the formats with stats or a plotted change, in `FORMAT_ORDER`, and Singles and Doubles only with `breakdown: false`, as on another player's profile. It opens on the format the chart opens on (Decision 18), else the first option, and keeps the player's pick while that format is an option. The switcher is the chart's existing `Segmented` "Format" control and sits in whichever section shows first: in Stats when Stats shows at least one format, otherwise (stats loading, failed, hidden by a 404, or no counted match) in the chart. The other part then has no switcher: the chart shows the format as its "Format" line, and Stats shows its title over the format. A player with one format gets no switcher. In Stats the chosen format is one plain group with its Demonstration badge, and the "Doubles breakdown" label is left out there, because the switcher already names the format. The label stays on the rating tiles and the record. A format with counted matches but no rating change makes the chart say "No Doubles rating changes yet.", and one with a change but no counted match makes Stats say "No counted Doubles matches yet.". "What moved it" stays as it is, with every format. The recount and removed rows there already show only the rating on the right, so no word repeats.
    - Note: #408 replaced `FormatChoice` and the switcher with `FormatPick` and a picker at the top of the page, which always opens on Doubles > Overall. The opening rule in Decision 18 still holds for the chart only where no format is picked. "What moved it" became the Rating history page, which shows the picked format only. See `plans/home-ratings-profile/`.
