# Plan: Partner and head-to-head records on the player profile (issue #368, partly)

**Status:** done

Risk tier: High. Low, raised one tier each for stateful UI a unit test cannot fully exercise (two new sections the profile waits for, Try again, Show all), new API calls and mock endpoints, and more than a few files. No auth, permission or migration change: the backend enforces `stats_visibility` and `match_history_visibility` (hard rule 6, ADR 0078 in the backend). The tier comes only from the scope the maintainer set on #368, so it counts as approved (Decision 1).

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, 320px, names).
- dataviz: not applicable because there is no chart: the records reuse the `RecordStrip` figures (Wins, Losses, Played).
- frontend-design, impeccable: not applicable because there is no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #369. Only the partner and head-to-head ideas of #368, which backend#416 (closing backend#56, ADR 0078) made possible. Performance against expected (backend#55) and percentile (backend#57) are still blocked and are not built. The PR says "Refs #368".

## Goal

On `/players/[code]`, a signed-in player sees who that player partners with and their record together, and their own record against that player and with them as a partner, as the backend sends it.

## Endpoints

Both are in `src/lib/api/generated/open.d.ts` already (checked against backend `origin/main`: the two paths and `PartnerRecordOut`, `PlayerPartnerStatsOut`, `HeadToHeadOut`, `RecordOut`, `ParticipantOut` match), so there is no schema change.

- `GET /api/v1/players/{code}/stats/partners` (`list_player_partner_stats`): `{ code, partners: [{ partner: { code | null, display_name }, matches_played, wins, losses }] }`, most matches first, then most wins, then code; every inactive partner merged into one "Private player" item with a null code, last. Every doubles format counted together. The player always sees their own; anyone else only when both `stats_visibility` and `match_history_visibility` allow it, and a 404 otherwise (same as an unknown code).
- `GET /api/v1/players/{code}/stats/head-to-head/{opponent_code}` (`get_player_head_to_head`): `{ code, opponent, overall, singles, doubles }`, each a `RecordOut` (`matches_played`, `wins`, `losses`) from `{code}`'s side, for counted matches on opposite teams. Either of the two players always sees it while the other's account is active; anyone else only when both players' settings allow it; 404 otherwise.

## Acceptance criteria

1. `/players/[code]` shows, in this order: Current ratings, Stats, Rating history, **Head-to-head**, **Partners**, Matches (Decisions 2 and 10).
2. **Partners** (`Section` titled "Partners"): one row per item the backend sent, in its order. Each row: the partner's display name, linked to `/players/[partner code]` (`resolve(ROUTES.player, …)`), or the plain name with no link when the code is null (the "Private player" item); then Wins, Losses and Played, as sent, in the `RecordStrip` figure layout. Nothing is added up or worked out (hard rule 2). The first 5 rows show; with more, a "Show all partners" button shows the rest and moves focus to the 6th row (Decision 4). An empty list says "No counted doubles matches yet." A 404 leaves the section out with no word about why. A failure shows an alert with Try again, which loads the partners again and then moves focus to the section (or to the page title if it came back hidden).
3. **Head-to-head** (`Section` titled "Head-to-head"), only when the viewer has a player and the profile is not their own (no request is made otherwise). It is read from the viewer's side: `GET players/{viewer}/stats/head-to-head/{profile code}`. Group "You against {name}": a Singles row and a Doubles row, each Wins, Losses and Played, as sent (Decision 3: no Overall row, and no mixed, men's or women's doubles). When both have 0 matches played it says "You haven't played against {name} yet." instead of the rows.
4. In the same section, group "You with {name} as partner": the item in the profile player's partner list whose partner code is the viewer's code, as Wins, Losses and Played. When the partner list loaded and has no such item: "You haven't partnered with {name} yet." When the partner list is hidden, loading or failed, the group is left out (the Partners section shows its own state). Nothing is computed: it is a lookup of one item.
5. A head-to-head 404 leaves the section out with no word about why. A failure, including a failed read of your own player (`GET me/player` offline, a 5xx or a 429, when `myCode` does not know your code yet), shows an alert with Try again, which loads it again and moves focus to the section (or the page title if it came back hidden).
6. The profile loads the partners and the head-to-head with the ratings and its other sections, and waits for them, so neither section shows and then vanishes; the page's Try again loads both again; a late answer for an earlier code is dropped (`ProfileSection`, as the stats do).
7. No Demonstration label and no reliability on either section: neither carries a rating (backend comment on #368). No copy calls anything "official" or an OPEN rating (hard rule 3). Made-up players only (hard rule 1).
8. The player's own Ratings tab and Home are unchanged (Decision 5). Your own code at `/players/[code]` shows Partners and no Head-to-head.
9. Usable at 320px (no sideways scroll) and with a keyboard (Tab reaches each partner link and Show all; Try again by keyboard); both themes have no WCAG 2.1 AA violations on a loaded profile.
10. Mocks (`PUBLIC_API_MOCK=all`) serve both endpoints with the backend's visibility rules and made-up records; `missing` mode leaves both to the real backend. No change to `src/lib/mocks/handlers/open.ts` or `src/lib/mocks/store.ts`, which open PR #389 edits (Decision 6).
11. Docs: `features/players/index.ts` describes the two sections; `app/AGENTS.md` only if a rule changes.

## Files that change

- `app/src/lib/features/players/types.ts`: `WinLossRecord` (`matchesPlayed`, `wins`, `losses`), `PartnerRecord` (`partner: { code: string | null; displayName: string }` plus the record), `PartnerStats` (`partners: PartnerRecord[]`), `HeadToHead` (`opponent`, `overall`, `singles`, `doubles`).
- `app/src/lib/features/players/partner-stats.ts` (new): `toPartnerStats`, `toHeadToHead` mapping the DTOs, as sent.
- `app/src/lib/features/players/services.ts`: `fetchPartnerStats(code)` and `fetchHeadToHead(code, opponent)`, each `null` on a 404, throwing an `AppError` otherwise (as `fetchPlayerStats`).
- `app/src/lib/features/players/partner-stats.svelte.ts` (new): `PartnerStatsView` (fits `ProfileSection`, same states and run logic as `PlayerStatsView`: `idle | loading | ready | hidden | error`, `errorKind`, `retry`, `cancel`) and `HeadToHeadView`, constructed with `{ viewer: () => Promise<string | null>, fetch? }`. It keeps the viewer's code it read for (`viewer`), so the section reads it from the view (Decision 8). Its `load(code)` awaits the viewer; when null, when `code` does not parse, or when `parsePlayerCode(code)` equals the viewer's code, it sets `idle` and makes no request; otherwise it fetches `(viewer, code)`. A later `load` or `cancel` drops a late answer, including one waiting on the viewer.
- `app/src/lib/features/players/record-figures.svelte` (new): the Wins, Losses, Played `dl` that `RecordStrip`'s rows draw today (`grid grid-cols-3 gap-4`, `quiet` prop), so the three sections share one layout. `record-strip.svelte` uses it, with no visible change.
- `app/src/lib/features/players/partner-records.svelte` (new): the Partners section.
- `app/src/lib/features/players/head-to-head.svelte` (new): the Head-to-head section, given the `HeadToHeadView` (which holds the viewer's code), the `PartnerStatsView` and the profile's name.
- `app/src/lib/features/players/stats-alert.svelte` (new, optional): if the alert in `format-stats.svelte` is extracted for reuse, `FormatStats` uses it with no change in its copy. `LoadError` lives in `features/matches`, which players may not import.
- `app/src/lib/features/players/partner-stats-testing.ts` (new): made-up partner and head-to-head records and loaders for the tests, as `stats-testing.ts` is for the stats.
- `app/src/lib/features/players/player-profile.svelte`: optional `partners` and `headToHead` props, loaded as sections with `stats`, and a `history` snippet rendered right after `FormatStats`, all in criterion 1's order.
- `app/src/lib/features/players/index.ts`: exports and doc comment.
- `app/src/routes/players/[code]/+page.svelte`: makes a `PartnerStatsView` and a `HeadToHeadView` (`viewer: () => ownPlayerCode(myCode.code)`, which throws on a failed read so the section shows it) and passes them, with the rating history in the `history` snippet and the matches in `children`.
- `app/src/lib/mocks/handlers/player-stats.ts` (new) and `handlers/index.ts`: the two mock endpoints, after the backend's rules, with the records worked out from `store.state.matches` (Decision 7). No fixture change.
- Tests: node tests for the mapping, services, both views and the mock handlers (every visibility case); browser tests (`*.svelte.test.ts`) for both sections and the profile; `handlers/index.test.ts` (`missing` mode); `e2e/players.spec.ts` and the a11y check.
- `plans/partner-head-to-head/plan.md`: tick steps, record decisions.

## Order of work

- [x] Types, mapping and services, with node tests.
- [x] `PartnerStatsView` and `HeadToHeadView`, with node tests (states, 404, error kinds, retry, dropped late answers, no request for own code or no viewer).
- [x] `RecordFigures`, and `RecordStrip` on it (its tests stay green unchanged).
- [x] `PartnerRecords` with browser tests: rows and links, private row with no link, Show all and focus, empty, hidden, error with Try again and focus, loading during retry, 320px.
- [x] `HeadToHead` with browser tests: rows, empty line, the partner group (found, not found, partners hidden), hidden, error with Try again and focus.
- [x] `PlayerProfile` props and order, with browser tests that it waits for both, Try again reloads both, and own code shows no Head-to-head.
- [x] Fixtures, mock handlers and their tests; route wiring.
- [x] e2e on Oren's profile as Tamsin (both sections, links, Show all is absent with 3 partners or tested by component test), Nell's (Partners left out, no "private" wording), Tamsin's own profile (no Head-to-head), 320px, axe in both themes with the new sections loaded.
- [x] Docs, then the gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, `pnpm e2e`.

## Risks

- Existing e2e on Nell asserts `main` has no "private" or "stats" text: the Head-to-head shows on Nell's profile (Tamsin is a party) and must use neither word; the Partners section is left out there.
- The a11y route test and the profile e2e tests may count sections or sit next to new content; the "Private player" row must read well to a screen reader.
- A second `me/player` read from `ownPlayerCode` (next to the chart's `viewerCode`) when `myCode` is not known yet. Acceptable: it only reads.
- `features/players/index.ts` may change on main in parallel: rebase before pushing.

## Proof

- Criteria 2 to 5: browser tests of `PartnerRecords` and `HeadToHead` with stand-in views.
- Criterion 6: browser test that the profile waits for hanging partner and head-to-head fetches, and that page Try again calls both again.
- Criterion 3 (own profile, no viewer): node test of `HeadToHeadView` that no fetch is made.
- Criteria 7 to 9: e2e asserts no "OPEN rating" or "official" text, a 320px no-scroll check with the sections loaded, and axe in both themes.
- Criterion 10: mock handler tests and `handlers/index.test.ts`.
- Live drive: `pnpm dev` with mocks, Oren's, Nell's, Kit's and Tamsin's own profiles in both themes at 320 and 1280; keyboard through partner links, Show all (a profile with more than 5 partners, or a forced failure), and Try again after a forced failure.

Measured on `origin/main` (de69675): `grep -rn "stats/partners\|head-to-head" app/src --include=*.svelte` finds nothing, and `/players/[code]` renders no Partners or Head-to-head heading, so every new test is red before the change. `pnpm test` on a fresh worktree: one cold-start failure on the first run, then 3643 passed on two reruns.

## Decisions

1. The scope (partners and head-to-head only; Singles and Doubles only on another player's profile; reliability once on the tiles) is the maintainer's, on #364 and #368 and in the orchestrator's brief. The High tier comes only from that scope, so it counts as approved.
2. Order on the profile: Head-to-head after Stats, because it is about the viewer and both are records; Partners next; then the matches. The rating history now sits between Stats and Head-to-head (Decision 10).
3. Head-to-head shows Singles and Doubles rows only. The maintainer rule for another player's profile is Singles and Doubles only; Overall is their total and adds nothing. The empty line checks the two rows' `matches_played` as sent.
4. Partners shows the first 5 and a Show all button. A player can have many partners, and the list sits above the matches. The button only reveals rows already loaded; no paging exists in the endpoint.
5. Partners are not added to the Ratings tab: #368 is about the profile. Your own `/players/[code]` shows them.
6. The mock endpoints go in a new `handlers/player-stats.ts`, not `open.ts` and `store.ts`, because open PR #389 edits those.
7. The mock records are not fixture data: `handlers/player-stats.ts` works them out from the store's counted matches (confirmed, and not kept by a possible duplicate hold), so the partners and head-to-head always agree with the match feed on the same page, and a match recorded or confirmed in the mock shows in them. A team wins by winning more games, and a tie counts as played but as neither. Partners are ordered as ADR 0078 orders them (most matches, then most wins, then code), with every inactive partner merged into one "Private player" item, last. The same code twice is zero records, not a 404 (ADR 0078). The stats stay fixed fixture data as on `origin/main`, so they need not match these records. A first version used fixed `PARTNERS` and `HEAD_TO_HEAD` fixtures, which review found contradicted the feed (review round 1).
8. The Head-to-head section reads the viewer's code from `HeadToHeadView.viewer`, the code the record was read for, not from a separate prop. A second copy (the route's `mine`) can settle at another time than the view's own read, and the partner lookup must use the same code as the record.
9. A failed read of your own player (`GET me/player`) is a head-to-head failure with Try again, not "no player" (review round 1). The route passes `ownPlayerCode`, which lets the failure through; the chart keeps `viewerCode`, which turns it into no links.
10. The rating history sits right after Stats, before Head-to-head and Partners (changed after #401, frontend#398). Stats' one format switcher drives the Rating history chart, so nothing may sit between the switcher and the chart it drives. `PlayerProfile` takes a `history` snippet rendered right after Stats, which the route fills with `PlayerRatingHistory`; the matches stay in `children`. The page still waits for every section.
