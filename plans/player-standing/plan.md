# Plan: Show a player's standing on their own Insights page (issue #366)

**Status:** done

Risk tier: Medium. Low, raised one tier for a new chart that a unit test cannot fully exercise (SVG layout, screen reader names, 320px, both themes, large text), and one more for touching several files across the mocks, the ratings mapping, `PlayerProfile` and the Insights route. Capped below High: no auth, data or outward messages, and the backend decides every number.

Domain skills:

- dataviz: invoke (a bar with a marker, its summary sentence and its table).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (screen reader names, 320px, keyboard reaches the table).
- humanizer: invoke on every new player-facing string.
- context7 (Svelte 5): invoke only for an API the repo does not already use.
- frontend-design, impeccable: not applicable, because the chart reuses the shared parts in `app/src/lib/ui/chart/`, `CHART_TONES` and `Section`, and adds no new visual language.
- Django, allauth, Celery, ninja, Expo, email skills: not applicable, nothing outside `app/` changes.

Approval: a backlog run. The design is the maintainer's: the decision comment on #366 (2026-12-13: Insights only, from `percentile`, labelled as a demonstration, nothing when null), and "Where you stand" in the approved Insights plan (backend `docs/insights/03-proposal.md`: a bar with a marker and the sentence "Your doubles rating is higher than 64% of ranked players"; "My Insights is visible only to the player at launch").

## Background

- `GET /api/v1/players/{code}/ratings` (`get_player_ratings`) already sends `percentile` (an integer 0 to 100, or null) on each rating (`LookupRatingOut` in `app/src/lib/api/generated/open.d.ts`). Only singles and doubles ever carry one. It is null for a rating that is not established or is provisional, a player not in rankings (opted out, or aged 13 to 17), or a format with fewer than 20 ranked players. It is the share of the *other* players in the population rated lower, the same for every viewer.
- The app drops it today: `toRating` in `app/src/lib/features/players/ratings.ts` maps `RatingOut` and has no percentile. The mock (`ratingLookupFor` in `app/src/lib/mocks/players.ts`) always sends null.
- `PlayerProfile` (`app/src/lib/features/players/player-profile.svelte`) already loads the ratings on the Insights page (`detail`) but shows none there.
- PR #837 (#787) added `ChartSection`, `ChartSummary`, `ChartNumbers`, `ChartHowLink` and `ChartUnlock` in `app/src/lib/ui/chart/`.

## Decisions

- **Own page only.** The section shows only on your own Insights page as you see it (`owner.yours`): never on another player's Insights, never in the preview (`?preview=1`), never on Home, Simple Home or the profile tiles (#562). Nothing checks for Simple view: Simple view has no way to Insights, and a deep link to Insights there draws the whole page, this section included. The approved plan says My Insights is the player's own, and the sentence says "Your".
- **Nothing when null.** When the picked format's rating is missing or its `percentile` is null, the section is not drawn at all: no title, no empty or sparse state. The maintainer's decision says to show nothing when null, and the app cannot tell which of the backend's reasons made it null (not established, out of rankings, or too few players), so it must not guess at an unlock sentence. So `ChartSection` is always used with `state="full"`; the plan's empty and sparse sentences are not shown. Follow-up noted on the backend (see Risks).
  - **Replaced on 2026-12-28 by the decision on #1001** (`plans/group-standing/plan.md`, Decision 2). The backend now sends a reason for a player's age group and division, so the app no longer has to guess. The section also shows without a percentile, with those reasons. The bar itself still shows nothing when its percentile is null.
- **No rank.** The backend serves no position field (backend ADR 0074), so no "Rank 42" and no "of N".
- **Wording.** Section title "Where you stand". Summary: "Your doubles rating is higher than 64% of ranked players." (lowercase format name from the pick, the number exactly as sent). The approved plan's sentence, kept as written.
- **Placement.** First on the Insights page, right after the format picker and before Rating history ("Where you are now" comes first in the approved plan's page structure).
- **Demonstration.** One `DemonstrationBadge` in the section's `tag`, shown when the backend says the rating is a demonstration (`rating.demonstration`), as every rating section does (frontend#533). Copy never calls it an OPEN ranking or an official standing.
- **Rankings link.** The section's `aside` holds a `SectionLink` "Rankings" to the Players page with the picked format (`/players` for Doubles, the page's default, or `/players?format=singles`), since rankings are part of Players.
- **No How this works link.** There is no page that explains the percentile yet; `ChartSection`'s `how` is optional.

## Acceptance criteria

1. `Rating` (in `app/src/lib/features/players/types.ts`) gains `percentile: number | null`, filled from the rating lookup's `percentile` as sent, and null where the source has none (search results, rankings and any other `RatingOut` source). Nothing in the app works out or changes a percentile (hard rule 2).
2. On your own Insights page (`/players/{your code}/insights`, not `?preview=1`), with Doubles picked and a doubles rating whose `percentile` is 64, a section titled "Where you stand" shows right after the format picker and before the rating history section, with:
   - the summary sentence "Your doubles rating is higher than 64% of ranked players." (Singles: "Your singles rating ...");
   - one Demonstration badge after the title when the rating is a demonstration, and none otherwise;
   - a "Rankings" section link to the Doubles rankings, `/players` (or `/players?format=singles` for Singles);
   - a horizontal bar from 0 to 100 with a marker at the percentile, built from the shared chart parts (`ChartFrame` and the marks, colors only from `CHART_TONES`/`CHART_CLASSES`), with a screen reader caption that says the same as the summary, and the ends labelled 0 and 100 and the marker labelled with the value;
   - "See the numbers" (`ChartNumbers`) with a caption, columns "Format" and "Higher than", and one row: the picked format's name ("Doubles") and "64%".
3. (Replaced in part, see "Replaced on 2026-12-28" under Decisions: with a null percentile or no rating, the bar is absent, and the whole section only when the backend answers 404 for the groups.) The section is absent (no "Where you stand" heading in the page) when: the picked format's percentile is null; the player has no rating in the picked format; the page is another player's Insights; the page is your own Insights in the preview (`?preview=1`).
4. (Replaced in part, see "Replaced on 2026-12-28" under Decisions: on Singles the bar goes, and the section can stay.) The section follows the format pick: switching from Doubles (percentile 64) to Singles (percentile null) removes it, and back brings it again, with no reload.
5. Percentile 0 and 100 draw the marker at the bar's ends, inside the plot, and the text says "0%" and "100%" as sent.
6. The mocks send a made-up percentile for the signed-in mock player's established doubles rating (a fixed fixture value, never computed), so the e2e suite and a live drive can see the section. Every other mock percentile stays null.
7. No page scrolls sideways at 320px and 390px at 200% root font size with the section shown (add the section to the Insights check in `e2e/large-text.spec.ts` if the mock player's Insights does not already show it there), and the chart tones keep 3 to 1 in both themes (the existing `colors.test.ts` covers the tones; use no new color).
8. `app/AGENTS.md` describes the section in the Insights bullet (and the Demonstration bullet's list of sections), in the same plain style.
9. The full gate passes: `pnpm api:gen` leaves no diff, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, `pnpm e2e`, `pnpm e2e:pwa`.

## Files that change

- `app/src/lib/features/players/types.ts`: `percentile` on `Rating`.
- `app/src/lib/features/players/ratings.ts`: `toRating` reads `percentile` when the DTO has it (`LookupRatingOut`), else null. `toPlayerRatings` accepts the lookup's DTO (`PlayerRatingLookupOut`) as well as `PlayerRatingsOut`.
- `app/src/lib/features/players/services.ts`: nothing more than the type if needed.
- Any other place that builds a `Rating` by hand (tests, testing helpers, rankings or search mappers, simple view): add `percentile: null`. Find them with `pnpm check`.
- New `app/src/lib/features/players/player-standing.svelte` (component) and `player-standing.ts` (pure copy helpers: `standingSummary(format, percentile)`, `standingRows(...)`, table columns, with unit tests in `player-standing.test.ts`).
- New `app/src/lib/features/players/player-standing.svelte.test.ts` (browser component tests).
- `app/src/lib/features/players/player-profile.svelte`: a new `standing?: boolean` prop (detail only); when true, render `PlayerStanding` with the picked format's rating from `view.ratings`, after the picker and before `history`.
- `app/src/lib/features/players/index.ts`: export what the route needs, if anything.
- `app/src/routes/players/[code]/insights/+page.svelte`: pass `standing={owner.yours}`.
- `app/src/lib/mocks/fixtures.ts` and `app/src/lib/mocks/players.ts`: a fixed made-up percentile for the signed-in mock player's established doubles rating; others stay null.
- `app/e2e/insights.spec.ts` (and `app/e2e/large-text.spec.ts` if needed): the section shows on your own Insights with the mock, not in the preview.
- Done differently: the mock sends the fixed percentile (`PERCENTILES` in `fixtures.ts`) only on the backend's terms (an established, not provisional rating of a player in rankings), so Tamsin's Doubles fixture is no longer provisional. To keep that true to the backend (a rating whose newest change is a live update is provisional), her history gets a newer recount at the same numbers (17 Nov 2026 21:00, with `updated_at` to match), the choice with the least churn: no match code moves, and only counts change. Like the backend's, the mock's recount replays the whole ledger, so it writes a row at that moment for each format she is rated in (Doubles 3.41, Mixed Doubles 3.42 and Women's Doubles 3.31), and none of her ratings is provisional. A rule test in `fixtures.test.ts` pins this for every player: each recount writes a row for every format the player is rated in then, and a rating is provisional only when its newest change is a live update. To meet it, Oren's 17 Nov recount gets its Singles row, and Tamsin's lone Women's Doubles recount on 12 Nov is gone (keeping it would have needed Doubles and Singles rows on that date too, which would move the Doubles chart's counts in the e2e). `integration.test.ts`, `services.test.ts` and `e2e/insights.spec.ts` (six Doubles changes, two of them recounts, the newest point unlinked, four in the last month) say so. The value's label sits 12 pixels above the marker, under a 40 pixel top pad, so at 200% text its descenders stay clear of the marker. The section has its own `chart-summary` and `chart-numbers`, so the rating history locators in `e2e/insights.spec.ts` and `e2e/large-text.spec.ts` now look inside `player-rating-history`. The Rankings link is built with `resolve(ROUTES.players)` and the query from `rankingsQuery`, at the address the Players page keeps: `/players` for Doubles (its default, which it rewrites `?format=doubles` to) and `/players?format=singles` for Singles, not `/players?format=doubles` as criterion 2 first said. `rankingAddress` in the rankings feature says the same, but rankings imports players, so players cannot import it back. For criteria 3 and 4, `player-profile-standing.svelte.test.ts` covers the gate (`standing` on and off with the same percentile) and the pick switch at the `PlayerProfile` level. Whose page it is (`owner.yours`) is covered by the e2e in `insights.spec.ts`: your own page, your preview, and another player (Kit) opening Tamsin's Insights while the lookup still sends 64. There is no route-level component test, because the route's owner logic needs the whole mock API.
- Existing tests that count sections or headings on Insights, if any break because the mock player now has a standing: update them only where the new section is the reason, and say so.
- `app/AGENTS.md`: the Insights and Demonstration bullets.
- `plans/player-standing/plan.md`: this plan, status done at the end.

## Order of work

1. Red unit tests for `standingSummary` and the table rows/columns, then `player-standing.ts`.
2. Red mapping test (`ratings.test.ts`): `toPlayerRatings` keeps `percentile` from the lookup and null from a plain `RatingOut`. Then the type and mapping; fix every `Rating` literal `pnpm check` reports.
3. Red component tests for `PlayerStanding` (summary, badge on and off, Rankings link per format, table, marker at 0, 64 and 100 inside the plot, nothing rendered for null or no rating). Then the component from the shared chart parts.
4. Red `PlayerProfile`/route tests: section shows on own Insights only, before the rating history, gone in the preview and on another player's page, and follows the pick. Then wire `standing` through `PlayerProfile` and the Insights route.
5. Mocks: the fixed percentile; e2e in `insights.spec.ts` and the large-text check.
6. `app/AGENTS.md`.
7. Full gate; live drive on `pnpm dev` with mocks at 320, 375 and 1280, both themes.

## Risks

- Adding a mock percentile could change existing e2e or component tests that read the mock player's Insights page (section order, heading counts, axe). Run the whole e2e suite.
- A marker at 0 or 100 can be clipped by the SVG edge: pad the plot so the marker and its label stay inside, and test both ends.
- The summary says "higher than 100% of ranked players" when the backend sends 100, which means higher than every other ranked player. The approved sentence is kept as written; the number is printed as sent.
- The section only shows when the percentile is set, so with today's real data (no player has 20 in a pool) players will not see it yet. That is the maintainer's choice. The empty and sparse sentences in the approved plan need the backend to say why the percentile is null; that follow-up goes on the backend Insights epic (openpickleball/backend#719) as a comment, not a new issue.
- Not done here: rank, "of N", a distribution chart of all players (that is Community "Rating spread"), standing on Home or the profile, Simple view.

## Proof

- Criterion 1: `ratings.test.ts` mapping tests; `pnpm check`.
- Criteria 2, 3, 5: `player-standing.svelte.test.ts` and `player-standing.test.ts`.
- Criteria 3, 4: a `PlayerProfile` or Insights route component test (own, preview, another player, pick switch).
- Criteria 6, 7: `e2e/insights.spec.ts`, `e2e/large-text.spec.ts`.
- Live drive: on the mock dev server, your own Insights shows "Where you stand" with the bar and marker at 320, 375 and 1280 in both themes; the preview and another player's Insights show none; Singles hides it; the table opens by keyboard.
- Measured on `origin/main` (85942b43): `grep -rn "Where you stand" app/src` finds nothing, and `ratingLookupFor` sets every percentile to null, so "section absent" assertions are not vacuous only once the mock sends a percentile for the own player; each absent test must sit beside a present test with the same data except the one condition it varies.
