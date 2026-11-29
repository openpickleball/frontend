# Plan: Show a player's match feed on their profile (issue #362)

**Status:** done

Risk tier: Medium. A new paged section with stateful loading, error, hidden and "Show more" states (interaction a unit test cannot fully exercise), changes to the shared `MatchList`, `LoadError` and `PlayerProfileView`, and more than a few files. It only reads an endpoint that exists (`list_player_matches`), with no auth, permission or schema change.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard and 320px).
- frontend-design, impeccable: not applicable because the feed reuses the match list, tokens and type scale, with no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #369. Builds on #346 (`plans/player-profile-page/`).

## Goal

A signed-in player opening `/players/{code}` sees that player's matches below the ratings: result, partner and opponents, scores, points +/-, facility and date, paged with "Show more".

## Acceptance criteria

1. A new service `listPlayerMatches(code, offset, { limit, api })` in `features/matches/services.ts` reads `GET /api/v1/players/{code}/matches` with the code as typed, typed by the generated `PagedMatchOut`, and returns a `MatchPage`, or `null` on a 404. Anything else throws an `AppError`. It does not touch the match cache.
2. A `PlayerMatchFeed` class (`features/matches/player-feed.svelte.ts`) loads the first page (`load(code)`, never rejects), appends the next page (`more()`), keeps `status` (`idle`, `loading`, `ready`, `hidden` for a 404, `error`) and a separate state for "Show more" (`moreStatus`, `moreErrorKind`), drops late answers for an earlier code or after `cancel()`, and drops a match it already has when a later page repeats it.
3. The profile page waits for the feed's first page, as it waits for the ratings, so the section never shows and then vanishes. `PlayerProfile` takes an optional `section` (`{ load(code): Promise<unknown>; cancel(): void }`, typed in `features/players`) and a `children` snippet rendered below the ratings with the profile. `PlayerProfileView` awaits `section.load(code)` with the ratings, cancels it, and Try again loads it again. Without `section`, the page is as before. The route composes it, because `features/matches` already imports `features/players`, so the reverse import would be a cycle.
4. The feed (`PlayerMatches`, `features/matches/components/player-matches.svelte`) is a `Section` titled "Matches" with the count ("26 matches") next to it. It lists rows with `MatchList`, which gets an optional `row` snippet so the list, its label and borders are reused.
5. Each row (`PlayerMatchRow`) reads the match from the profile player's side, found by their code in `teamA` or `teamB`, never `viewerSide` (that is the viewer's side): "Won" or "Lost", the format and the date played (`formatDate`, with the year), the scores from their side, the points +/- , partner and opponents by display name, each linking to `/players/{code}` (a private player, with no code, is plain text "Private player"), and the facility: the club's name, else the event's name, else nothing. A match that is not confirmed (only the owner is sent those) shows its status tag. The row does not link to the match page, which only its players can open.
6. `pointsDifference(games, side)` in `domain/scores.ts` returns points won minus points lost over the games, from `side`. Unit tested. It is score arithmetic, not a rating figure. The row shows it as "+8 points", "−3 points" (a minus sign) or "0 points" (`pointsLabel` in `features/matches/format.ts`).
7. States: first page loading is the page's loading state (criterion 3), and a retry shows `LoadingState` in the section. Empty (count 0): "No matches yet." A 404 leaves the section out, with no "private" text, because the API answers a private history and an unknown code alike. A first-page failure shows `LoadError` (new optional `own={false}` speaks of "these matches", not "your matches") with Try again, which then moves focus to the section. "Show more" appears while fewer than `count` are shown, shows "Showing 20 of 26", is `aria-disabled` while it loads, moves focus to the first new row when it lands, and on failure keeps the rows and the button and shows a short alert above it.
8. Usable at 320px (no horizontal scroll, long names and scores wrap) and by keyboard (every player link, Try again and Show more reachable and working). Tokens only, both themes.
9. Mocks: the existing handler already answers confirmed matches only to other players and a 404 for Nell's private history. Made-up players only.
10. Tests: `pointsDifference` and `pointsLabel` units; service (200 mapping, 404 null, other error throws, no cache); feed class (load, hidden, error, more appends and dedupes, more failure keeps rows, late answer dropped, cancel); `PlayerProfileView` waits for and cancels the section; browser tests for the row (won/lost from the profile player's side when the viewer is on the other team or not in the match, partner and opponents linked, private player unlinked, club, event, neither, points, status tag) and the feed (empty, hidden, error and retry by keyboard with focus, Show more by keyboard with focus on the first new row, more failure, no overflow at 320px); `MatchList` with and without `row`; the route test; e2e on the mocks (Oren's confirmed matches with result and links, Nell with no section, Show more on Tamsin's own profile) with the CSP fixture.
11. Docs: the `features/matches/index.ts` and `features/players/index.ts` headers describe the new pieces. `app/AGENTS.md` only if a line becomes false.

## Files that change

- `app/src/lib/domain/scores.ts`, `scores.test.ts`: `pointsDifference`.
- `app/src/lib/domain/models.ts`, `models.test.ts`: `sideOf(match, code)`.
- `app/src/lib/features/matches/services.ts`, `services.test.ts`: `listPlayerMatches`.
- `app/src/lib/features/matches/format.ts`, `format.test.ts`: `pointsLabel`, `facilityName`.
- `app/src/lib/features/matches/player-feed.svelte.ts`, `player-feed.test.ts`: new.
- `app/src/lib/features/matches/components/player-matches.svelte`, `player-match-row.svelte`, browser tests: new.
- `app/src/lib/features/matches/components/match-list.svelte`, new `match-list.svelte.test.ts`: optional `row` snippet.
- `app/src/lib/features/matches/components/load-error.svelte`: optional `own`.
- `app/src/lib/features/matches/index.ts`: exports and header.
- `app/src/lib/features/players/player-profile.svelte`, `player-profile.svelte.ts`, `types.ts`, `index.ts`: `section` and `children`.
- `app/src/routes/players/[code]/+page.svelte`: composes the feed.
- `app/e2e/players.spec.ts`: the new tests, and Idris's "no hint it is hidden" check now allows "Private player", the feed's name for an inactive account.

## Order of work

1. [x] `pointsDifference`, `sideOf`, `pointsLabel`, `facilityName`, with tests.
2. [x] `listPlayerMatches`, with tests.
3. [x] `PlayerMatchFeed`, with tests.
4. [x] `PlayerProfileView` and `PlayerProfile` `section` and `children`, with tests.
5. [x] `MatchList` `row`, `LoadError` `own`.
6. [x] `PlayerMatchRow` and `PlayerMatches`, with browser tests.
7. [x] Route, e2e spec.
8. [x] Docs headers.

## Risks

- `MatchList` and `LoadError` are shared by Home and Matches: the new props must leave their output unchanged (existing tests prove it).
- Reading the result from `viewerSide` by mistake would show the viewer's result. Tests put the viewer on the other team and outside the match.
- The profile code is "as the backend sent it" and participants' codes are parsed: compare parsed codes.
- Offset paging can repeat a match when one is confirmed between pages: dedupe by code.
- Not chosen: `MatchRow`. Its whole row is one link to the match page, which only the match's players can open, so it cannot hold a link per player, and it reads the viewer's side. Raise it in the PR.
- Not chosen: shadcn `Item` (#129) for the new row: it is a centered single-line flex row for links and buttons, while this row holds several links in wrapping text. `match-row.svelte`, the file #129 names for Item, is not touched.
- Not chosen: Newer and Older links, as on the Matches tab. The issue asks for "Show more", which keeps the profile one page.

## Proof

- Criteria 1, 2, 6: unit tests.
- Criteria 3 to 5, 7, 8: browser tests and `PlayerProfileView` tests.
- Criteria 9, 10: e2e on the mocks.
- Live drive: `pnpm dev` with mocks, signed in as Tamsin: Oren's profile (rows, links, Show more absent), Nell's (no section), Tamsin's own (Show more, statuses), 320px, keyboard, both themes.
- "Phrase absent" (no "private" on a hidden feed): the section is new, so there is nothing to measure on `main`.

## Decisions

- The backend sends a 404 for a private match history, the same as for an unknown code, so the page never says the matches are private. The section is left out, as for a ratings 404.
- When Show more finds the list got shorter (an empty page, or only repeats at the end) and the button goes away, focus moves to the section, not the body.
- Show more fails with its own alert above the button (offline, too many requests, or on our side, as `LoadError` words them), and the button stays as the retry. A 401 links to sign in, as `LoadError` does. A 404 there (the history went private, or the account inactive, after the first page) says "These matches can't be shown now. Reload the page to see what can." and never says why, and never "on our side".
- A voided match (only its own players see it) keeps its score struck through, as `MatchRow` does.
- After Try again in the section, focus goes to the section, or to the page title (`h1[tabindex]`) when the retry ends in a 404 and the section is gone. `load` and `retry` resolve `true` only when their answer was kept, so a retry dropped because the player left the page moves no focus.
- Offset paging is kept, as on the Matches tab. A repeated match is dropped. A match that leaves the list between two pages can shift the rest by one, and the count can then differ by one from the rows. Reloading the page fixes both. The backend offers no cursor.
- The route test (`routes.test.ts`) renders on the server and stays a title check. The e2e spec covers the route putting the profile and the feed together.
- A held match gets no On hold tag in the feed: holds come from the signed-in player's own holds list, which the feed doesn't read.
