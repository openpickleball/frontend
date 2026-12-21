# Plan: Chart a player's rating history on their profile (issue #363)

**Status:** done

Risk tier: High. Low, raised one tier each for stateful, interactive UI a unit test cannot fully exercise (format switcher, hover and focus, table toggle), a changed API contract (the regenerated schema adds `match` and `delta`), and more than a few files, plus a possible chart dependency checked against a strict content security policy (none was added: see Decisions). No auth, permission or migration change.

Domain skills:

- dataviz: invoke for the chart (form, color, marks, hover, table view, dark mode).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, 320px, screen reader table).
- frontend-design, impeccable: not applicable because the chart uses the existing tokens and type scale, with no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #369. Builds on #346 and #362. Uses openpickleball/backend#359 (backend PR #409).

## Goal

A signed-in player sees a rating history chart, one format at a time, on `/players/{code}` and on the Ratings tab, with a "Show as table" view of the same points. One chart component, reused later by #334 and #368.

## Acceptance criteria

1. The OPEN API snapshot and generated types are refreshed from backend `main` with the repo's scripts (`pnpm api:pull` with `BACKEND_DIR` at a checkout of backend `origin/main`, then `pnpm api:gen`). Generated files are never edited by hand. `RatingHistoryItemOut` then has `match: string | null` and `delta: number | null`. Anything else the refresh breaks is fixed in this PR (listed under "Also fixed").
2. `RatingChange` gains `match: string | null` (the match's OPEN Code as sent) and `delta: number | null` (the change as sent). `toRatingChange` maps both. Nothing computes a rating figure: the chart plots `value`, and the change shown is `delta` as sent.
3. The mocks send `match` and `delta`: every `live_update` row in `RATING_HISTORY` has a delta and names the match that made it (a confirmed, unheld match of the player's, of the row's format, played no later than the change), and `replay` and `removed` rows have both null. The mock store (`ratingHistoryFor` and `showsMatchTo` in `store.ts`) follows the backend's rule for other players: the player sees every code; anyone else sees a code only for a singles live update whose match is confirmed now (a hold is not checked, as in the backend's `_visible_match`), while the player's match history and the opponent's current ratings and rating history are all shown to the viewer, and null otherwise (doubles codes are always null). The schema-drift and fixture tests still pass. Made-up players only.
4. A loader class `RatingHistorySeries` (`features/players/rating-history-series.svelte.ts`) reads the whole history for the chart: pages of 100 (the backend's maximum) until `count` is reached or the backend sends an empty page, at most 5 pages (500 changes). A page whose rows the app does not know does not end the read, and a change repeated across two pages is kept once. `status` is `idle`, `loading`, `ready`, `hidden` (a 404 on any page; a later one means the history was hidden while it was read), or `error` with `errorKind`. A late answer for an earlier code or after `cancel()` is dropped. `retry()` loads again. `truncated` is true when the backend has more than were read.
5. A pure helper module (`features/players/rating-history-chart.ts`) groups the changes by format, oldest first, and lists the formats the player has in `FORMAT_LABELS` order. Plotted points are `live_update` and `replay` rows. A `removed` row is not plotted and breaks the line there (the line restarts at the next plotted row). The default format is the format of the newest change. Unit tested.
6. One component `RatingHistoryChart` (`features/players/rating-history-chart.svelte`):
   - A format switcher (the existing `Segmented` from `src/lib/ui/segmented/`) when the player has more than one format; a single format shows its name as text. One line at a time, so the chart stays readable at 320px and needs no categorical palette or legend.
   - x axis: date recorded. y axis: the rating as sent, axis range from the plotted values (a scale, not a rating figure).
   - The Demonstration badge next to the chart, whenever any row carries `demonstration: true`. No copy calls it an OPEN rating.
   - The current reliability for the shown format next to the chart: the newest row's `reliability` in that format, as sent (the API sends no band). The imported reliability too when not null. When the newest row is `removed`, a recount took the rating away, so no reliability shows and the chart says "All matches were counted again and this rating no longer applies." instead.
   - Each point shows, on hover and on keyboard focus, the date, the rating, the change (`delta`, signed, with a real minus sign) or the kind's title when there is no delta ("Recounted"), and the reliability.
   - A point opens its match (`/matches/{code}`, built with `resolve('/matches/[code]', { code })`) only when the component is told the viewer can open it (`linkMatches`), and the row has a `match`. The backend answers a match page only for its own players, so `linkMatches` is true on the Ratings tab and on the viewer's own profile, and false on anyone else's. Linked points are links with an accessible name (date, rating, change) that share one roving tab stop: Tab enters on one, the arrow keys, Home and End move between them, and Enter opens the match. Unlinked points are not tab stops; keyboard and screen reader players use the table. Focus and hover each keep their own point, and focus wins, so the pointer never moves the focus ring. The pointer meets one real link over the plot (an SVG `<a>`, `tabindex="-1"`, `aria-hidden="true"`) whose `href` follows the point nearest the pointer, and that is absent when that point names no match, so a click, Ctrl-click, middle-click and "Open link in new tab" all open that point's match natively. The points' own links take no pointer events and stay the keyboard's.
   - A "Show as table" toggle button (`aria-pressed`, label stays "Show as table") swaps the chart for a table of every row in the shown format, newest first, including `removed` rows: date, rating, change or kind, reliability, and a Match column only when some row links to its match. Each match link's name is unique ("Open the match of" the date, rating and change). The table box is a named scroll region, so the keyboard can scroll it when it is wider than the column. The table uses the existing shadcn `Table` from `src/lib/ui/table/`, restyled to our tokens if any shadcn color class remains.
   - Note under the chart when `truncated`: "Showing the latest 500 changes."
   - Reduced motion: no animation at all under `prefers-reduced-motion: reduce` (or none ever).
   - Both themes with tokens only (`stroke-secondary`, `stroke-line`, `fill-...`), no hex values. No inline `style` attribute that the CSP blocks.
7. Chart code: follow "Reuse before you build". Try the shadcn-svelte Chart component (LayerChart) first: add it with the CLI, restyle it to our tokens, and check it against `src/csp.ts`. Its `chart-style` piece writes a `<style>` element, which `style-src` (default `self`) blocks; drop or replace it with token classes. If LayerChart cannot run under the policy, or cannot meet the criteria above without fighting it, use a small hand-written SVG chart and say why in the PR. Either way, record the pick and the reason under Decisions.
8. States, as the backend reports them:
   - Loading: `LoadingState`. Load error: an alert with Try again (offline, too many requests and on our side worded like the existing rating history alert). A retry that succeeds moves focus to the section title.
   - Hidden (404): on another player's profile, the section is left out, with no "private" text, because the backend answers a hidden history and an unknown code alike (as the match feed does). On the Ratings tab, the existing "There is no rating history to show." text.
   - No history yet (count 0, or no plotted points): "No rating changes yet." on a profile, and the existing "Nothing has changed your ratings yet..." text on the Ratings tab.
9. Profile: `/players/[code]` shows a "Rating history" `Section` below the current ratings and above the matches. The route composes a single `section` for `PlayerProfile` that loads and cancels both the match feed and the series, so the page waits for both and Try again loads both. `linkMatches` is true when the profile's code is the viewer's own (`viewerCode`: the code `myCode` already knows, or one read of `GET me/player`, compared as parsed codes; the profile never loads `myCode`).
10. Ratings tab: the "Rating history" section shows the chart above the existing paged list, with `linkMatches`. The list stays as it is.
11. Usable at 320px (no horizontal page scroll; the chart fits its column), 375 and 1280, by keyboard (switcher, linked points, toggle, table links, Try again), in both themes and with reduced motion.
12. Tests: helper units; `toRatingChange` mapping of `match` and `delta`; `RatingHistorySeries` (pages until count, cap and `truncated`, hidden, error, retry, late answer dropped, cancel); browser tests for the chart (format switch, single format, demonstration badge, reliability, point tooltip on focus, links only with `linkMatches` and a code, table toggle and its rows including removed, truncated note, no overflow at 320px); profile composition (section waits for both, hidden section left out); Ratings tab shows the chart; e2e on the mocks (own Ratings tab chart and table with a match link, another player's profile chart without links, a hidden history leaves no section) with the CSP fixture.
13. Docs: the `features/players/index.ts` header describes the new pieces. `app/AGENTS.md` only if a line becomes false, or to name the chart dependency if one is added.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts`: regenerated by the scripts.
- `app/src/lib/features/players/types.ts`, `ratings.ts`, their tests: `match`, `delta`.
- `app/src/lib/mocks/fixtures.ts`, `store.ts`, mock tests: `match`, `delta`, the match rule.
- `app/src/lib/features/players/rating-history-series.svelte.ts`, test: new.
- `app/src/lib/features/players/rating-history-chart.ts`, test: new.
- `app/src/lib/features/players/rating-history-chart.svelte`, browser tests: new.
- `app/src/lib/ui/chart/` and `package.json`, `pnpm-lock.yaml`: only if the shadcn Chart is adopted.
- `app/src/lib/features/players/ratings-page.svelte`: the chart in the Rating history section.
- `app/src/lib/features/players/index.ts`: exports and header.
- `app/src/routes/players/[code]/+page.svelte`: composes the series with the feed and renders the section.
- `app/src/lib/features/players/player-rating-history.svelte`, `player-profile.svelte.ts` (`combineSections`, `viewerCode`), tests: new.
- `app/src/lib/features/matches/index.ts`: header names the joined section.
- `app/e2e/players.spec.ts`, `app/e2e/profile.spec.ts`, `app/e2e/player-profile-no-create.spec.ts`, `app/e2e/rating-chart-tap.spec.ts`: new e2e tests.
- Anything the schema refresh breaks.

## Also fixed

What the schema refresh (backend 6faaa1a) forced outside this feature:

- `in_trial` and `trial` on organizer memberships: set to `false` and `null` in the mock fixture (`FixtureMembership` and `membership()`) and in the about 45 test files that build a membership.
- `home_club` on both player shapes: the mock store sends `null` for the own player (`myPlayerOut`) and the public profile (`publicProfile`). The integration test that asserted the own player had no `home_club` now expects `home_club: null`, as do the public profile tests.
- `organizer_verification_requests` in the data export: the mock export sends an empty list.

## Order of work

1. [x] Regenerate the schema and types; fix what breaks; mocks send `match` and `delta`.
2. [x] `RatingChange` mapping, with tests.
3. [x] Helper module, with tests.
4. [x] `RatingHistorySeries`, with tests.
5. [x] Chart code pick (shadcn Chart first), then `RatingHistoryChart`, with browser tests.
6. [x] Ratings tab, profile route, with tests.
7. [x] e2e, docs headers.

## Risks

- The schema refresh spans several backend PRs since the last sync (stats endpoint and others): type errors outside this feature. Fix them in the PR, or stop if one needs a product decision.
- LayerChart under the strict CSP: `style-src-attr` allows one hash only. Svelte's `style:` directive and dynamic `style={}` go through CSSOM (allowed), but a static `style="..."` in a LayerChart template, or shadcn's `<style>` element, is blocked. Every e2e test fails on a violation, which is the check.
- Bundle size from LayerChart's d3 modules. Record the change in build output.
- Linking a point to a match page the viewer cannot open would land on a 404. Only link where the viewer is the player.
- Plotting `removed` rows as part of the line would draw a rating that no longer applies.
- Not chosen: one line per format. With five formats at 320px it needs a categorical palette and a legend, and the lines cross. The switcher keeps one series and is the same at every width.
- Not chosen: replacing the Ratings tab's list with the table. The list explains each kind and pages; #334's "What moved it" builds there.

## Proof

- Criteria 1 to 5: unit tests and `pnpm check`.
- Criteria 6 to 8, 11: browser tests.
- Criteria 9, 10: route composition and e2e on the mocks with the CSP fixture.
- Live drive: `pnpm dev` with mocks, signed in as the mock player: the Ratings tab chart (switch formats, focus points, open a match, Show as table), another player's profile (chart, no links), a hidden history (no section), the load error (offline in devtools), at 320, 375 and 1280, keyboard only, both themes, reduced motion.
- The frozen test `rating-history-chart-enter.svelte.test.ts` was rewritten once, with the coordinator's approval, before it ever passed. Its tooltip check read the DOM on the line after `.focus()`, before Svelte applies the blur, so no code could pass it without `flushSync`. It now waits with `await expect.element(...).not.toBeInTheDocument()`. Rerun with the fix stashed, the rewritten test still fails on the doubled click ("expected [ {…}, {…} ] to deeply equal [ {…} ]"), and it passes with the fix.
- "Phrase absent" (no "private" on a hidden history): the section is new, so there is nothing to measure on `main`.

## Decisions

- Format switcher, not one line per format (see Risks).
- No reliability band: the API sends a reliability score per row, not an interval in rating units, and computing one would be a rating figure. The current reliability shows next to the chart.
- Match links only where the viewer is the player, since the backend's match page answers only its players.
- `removed` rows break the line and show in the table.
- The chart reads at most 500 changes (5 pages of 100) and says so when there are more.
- Chart code: a small hand-written SVG chart (`rating-history-chart.svelte`), not the shadcn-svelte Chart. The CLI added it and LayerChart 2.13.0 cleanly, and its components keep to the policy (only `HighlightShadows` has a static `style` attribute, and the component `<style>` blocks build into CSS files). Two things ruled it out. Size: one LayerChart line chart (Chart, Svg, Axis, Spline, Points) in the Ratings page grew the production JS from 928,064 to 1,487,557 bytes (+559 KB, +172 KB gzipped), about 60 percent more for one chart. Fit: the criteria need points that are links with their own names, a tooltip on keyboard focus and unlinked points that are not tab stops, which LayerChart's pointer tooltip does not give, so those marks would be our own code inside it anyway. shadcn's container also brings shadcn color names and an arbitrary `rounded-[2px]` that our lint refuses. The SVG chart uses our tokens and Tailwind classes, sizes to its column with `bind:clientWidth`, and positions its tooltip with `style:` directives, which go through the CSSOM and pass `style-src`.
- The switcher lists only formats with a point to plot. A format whose only changes were removed has no line, so it is not offered (its rows still show in the Ratings tab list).
- On the Ratings tab, the list below the chart already says "There is no rating history to show." and "Nothing has changed your ratings yet...", so the chart shows nothing for those states instead of saying it twice. Its own loading and failure name the chart ("Loading the chart…", "The chart didn't load."), so the two alerts on one page say which part failed. On a profile the failure says "This rating history".
- A retry that succeeds moves focus to the section around the chart (named by its title, as the match feed does), because the `Section` title is not focusable.
- The profile route never asks `myCode` to load, because that can create the viewer's player (`POST me/player`) just by viewing a profile. It uses `myCode.code` when already known, and otherwise reads `GET me/player` once with `viewerCode` (`fetchMyPlayer`, read only) to tell whether the profile is yours. Until it answers, and when it fails or there is no player, no point links. `PlayerRatingHistory` takes the code as `mine`, so its tests set it. `combineSections` makes the one `section` from the series and the feed.
- The Ratings tab has no component test of its own (it reads the app-wide `myCode`), so "the Ratings tab shows the chart" is checked by the e2e tests on the mocks.
- A format whose newest change is `removed` has no current rating, so the chart shows no reliability for it (the removed row's numbers are not current) and says, in the words of `CHANGE_KINDS.removed`, that the rating no longer applies.
- A frozen test that is wrong is rewritten only with approval and only where it is wrong. The Enter test's tooltip check was synchronous and raced Svelte's update after blur. The rewrite keeps what it asserts (no tooltip once focus leaves, with the pointer never on the chart) and waits for it.
- The pointer's link over the plot is an SVG `<a>` inside the chart's SVG, not an HTML link over it: it then lies over the points in the same drawing and needs no positioning, and the frozen click test (`rating-history-chart-click.svelte.test.ts`) records only clicks that reach an SVG link. It replaces forwarding a synthetic click to the point's link, which made Ctrl-click untrusted (no background tab) and left middle-click and the context menu with no link. A pointer down also sets the point, and a tap's lift keeps it for a finger or pen: a finger, or a pen that cannot hover, leaves the plot as it lifts, before the tap's click, so a leave straight after a lift by the same finger or pen keeps the point (as does any touch leave; a mouse lift never leaves the plot, so a mouse leave always clears) until the next press outside the chart. A tap on a point therefore opens its match. A mouse or pen that moves off the plot clears its point, and so does a touch the browser cancels to scroll (`pointercancel`).
- The pointer's link takes no focus on a mouse down (it is hidden from screen readers, and Chrome blocks `aria-hidden` on a focused element), and a mouse or pen press on the plot blurs whatever had focus, as such a press on a plain area does natively (the pointer link takes no focus on its mouse down). A touch blurs nothing, since the first touch of a scroll moves no focus natively. So the tooltip and the pointer's link always show the same point when a mouse or pen is used.
- The chart's grid and its figure carry `min-w-0`. As grid items they would otherwise keep the drawn SVG's width as their smallest size, so a chart drawn wide never narrowed when the window did and the page scrolled sideways. `bind:clientWidth` then reads the column's width again on every resize.
- Reliability over time (frontend#791, after the maintainer approved the mocks): a strip under the line shows the level the backend sent with each change, never a number or a band. Each change owns the band halfway to its neighbours, the same band the pointer uses, so a level changes on the strip halfway between two changes, while the caption gives the date of the first change at the new level. The bars step up in height with the level, in one tone, because green means a rise in this chart. The tooltip reuses the `ReliabilityMeter` as it is. Each All changes row ends in the meter too, replacing the earlier rule that those rows show no reliability. A word that would touch the one before it on a narrow run is left out: the tooltip, the point names and the caption still say it.
