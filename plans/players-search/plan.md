# Players search (issue #347, first part)

**Status:** active

Risk tier: High. New stateful page with debounced async search, stale answers and a 429 wait; it moves shared search code out of Record a match and changes the app shell for every page (a new tab, Profile moved to the top bar). Approved by the maintainer's placement decision on #347 (see Decisions); nothing else in this plan needs a new approval.

Domain skills: frontend-design: not applicable because the layout reuses existing tokens, `Item`, `Avatar` and the shell patterns, with no new visual direction. chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, names, live region). vercel-react-*: not applicable (Svelte). context7 docs: invoke only if a SvelteKit or Bits UI API is unclear.

## Goal

A signed-in player can open Players, type a name or an OPEN Code, see matching players as they type, and open a player's profile. The first part showed names only (initials and display name). Backend#437 (closes backend#383) then added city, region and ratings to each result, and rows show them (see Decisions). The location filter (backend#384) is not part of this plan.

## Acceptance criteria

1. `/players` is a guarded page (`requireSession`, like `/players/[code]`) titled "Players" (`h1` with `page-title`, document title `Players · OPEN Pickleball`).
2. A search field (labelled, `type="search"`) searches on the `input` event, so typing, paste, autofill and voice input all search.
3. Name search calls `GET /api/v1/players/search` only once the trimmed text has 3 or more characters, about 300ms after the last change, and only the newest answer is shown: an older request is aborted and a late answer is ignored.
4. Text that reads as an OPEN code (see "Reading codes" under Decisions) is not searched as a name. A whole valid code (`parsePlayerCode` ok) is looked up with `fetchPlayerProfile` and shows that one player, or "No player has that OPEN code." on a 404. A partial code shows a hint to enter the whole code and sends nothing. A whole code with a wrong check character or the wrong prefix shows the domain's message ("That OPEN code does not look right. Check each character.", "That is not the right kind of OPEN code.").
5. Each result is a link to `/players/[code]` (built with `resolve(ROUTES.player, { code })`), showing the initials in an `Avatar` and the display name. Nothing else is shown yet, and the row is built with `Item` so location and ratings can be added to it later.
6. States: idle (a short intro), loading, results, no results, rate limited (429, "Too many searches. Try again in ...", using `parseRetryAfter` and `waitText`, then searches again once the wait is over; no wait or `Retry-After: 0` counts as a minute, and a wait longer than a timer holds is cut to the longest one), signed out (401), offline and other errors. A polite live region announces the result count ("3 players found", "1 player found") and each message.
7. The 429 helpers and the search code are shared, not copied: `search.ts` and the `PlayerSearch` engine move to a new feature, `features/find-players`, which both Record a match and the Players page use. Record a match behaves exactly as before, with its own wording.
8. Nav below `lg`: the tab bar is Home, Record, Matches, Ratings, Players (5 tabs), plus Events last for an organizer member (6 tabs, Events where Profile was). Profile leaves the tab bar and becomes an icon link in the top bar next to the theme toggle: accessible name "Profile", Lucide user icon (the shell has no initials), at least 44px, keyboard reachable, `aria-current="page"` wherever the Profile nav item is current (`/profile`, its settings pages and `/account/sessions`, via `isCurrent`). It is not shown on bare account pages.
9. Nav from `lg`: the side nav is Home, Record a match, Matches, Ratings, Players, then Events for an organizer member, then Profile.
10. Players is current (`aria-current="page"`) on `/players` and on `/players/[code]`, in both navs.
11. At 320px every tab fits: one line, no overflow (`scrollWidth <= clientWidth`), at least 44px wide and tall, for an organizer member with 6 tabs and with each tab current in turn. This fixes today's 1px overflow of the semibold current "Matches" label in a 6-tab bar.
12. Usable at 320px and with a keyboard: no sideways scroll on `/players`; Tab reaches the field and each result; focus rings show.
13. Mocks and tests use made-up players only.

## Files that change

New feature `app/src/lib/features/find-players/`:
- `search.ts`: moved with `git mv` from `features/record-match/search.ts`, unchanged except the header comment.
- `lookup.ts` (new, not in `search.ts`; see Decisions): `lookupPlayer(code, options)`: wraps `fetchPlayerProfile` (from `#lib/features/players/index.js`) and answers a `SearchResult`, never a throw except a cancelled request: a profile gives `{ ok: true, items: [{ code, name }] }`, `null` (404) gives `{ ok: true, items: [] }`, a 401 `signed-out`, a 429 `throttled` (retryAfter null unless the error carries it), a network error `offline`, anything else `other`. Check `AppError`'s fields in `#lib/api` for status and kind.
- `search.test.ts`: moved with `git mv` from record-match, assertions unchanged, imports fixed.
- `lookup.test.ts`: tests for `lookupPlayer`. `load-order.test.ts`: loading find-players before record-match and players works.
- `player-search.svelte.ts`: the engine, moved from `features/record-match/player-search.svelte.ts` with two additions, both optional so the record form's behavior does not change:
  - `messages`: every string the engine writes (empty, throttled prefix, signed out, offline, invalid, generic). The default is the Players page's wording. Record a match passes its current strings.
  - `code`: `{ looksLike(text): boolean; lookup(code: PlayerCode, options): Promise<SearchResult>; partial: string; notFound: string }`. When given and the text looks like a code: a whole code is looked up (debounced, cancellable and stale-dropped like a search, and 429-aware), a partial one settles a new status `'hint'` with the `partial` message and sends nothing. Without `code`, `skip` works as today.
  - `delay` stays an option; the page uses 300.
  - With `code`, once new text will be searched and there are no results left to show, the engine settles `loading` at once, so an old hint or message is not left up during the wait. It also has `pending` (a search for the current text is waiting or under way), and the page announces a count only when nothing is pending. Without `code` (Record a match) the wait behaves as before.
- `player-search.svelte.test.ts` (new, in find-players): the engine's new behavior: code lookup, partial hint, stale code answer dropped, messages option. Fake timers, as the record-match tests do.
- `players-search.svelte`: the page body. `h1` "Players", an intro line, the field, the live region, and the results as an `ItemGroup` of `Item` links (`Avatar` with `initials(name)`, the name as `ItemTitle`). Messages below the field. Restyle nothing in `ui/`; use the existing tokens and spacing rules from `app/AGENTS.md` (Layout).
- `players-search.svelte.test.ts`: component tests in browser mode, with a fake search and lookup: idle, loading, results with links, empty, throttled, error, hint, code lookup, announced count, typing with `input` events (and a paste-like `input` with no keyup).
- `index.ts`: the feature's doc comment and exports (`PlayersSearch`, `PlayerSearch`, `searchPlayers`, `lookupPlayer`, `looksLikeCode`, `parseRetryAfter`, `waitText`, `MIN_SEARCH_LENGTH`, types).

Record a match, `app/src/lib/features/record-match/`:
- `player-search.svelte.ts`: becomes a thin wrapper: re-exports `SEARCH_DELAY`, `nameMatches` and `SearchStatus` from find-players and a `PlayerSearch` subclass that passes Record a match's current messages (moved here as a constant). Keep `SEARCH_DELAY` at 250 for the record form. The existing `player-search.svelte.test.ts` and `components/player-slot.svelte.test.ts` must pass unchanged.
- `components/player-slot.svelte`, `form.svelte.ts`, `index.ts` and any other importer of `./search.js`: import from `#lib/features/find-players/index.js`. `index.ts` keeps exporting `waitText` (re-exported) so other features that use it do not change.
- Tests that import `../search.js` or `./search.js` directly (other than the moved `search.test.ts`): change only the import path.

Players, `app/src/lib/features/players/index.ts`: export `initials` (one line). Avoid other edits to `features/players/`: #334 is changing it in parallel.

Routes:
- `app/src/routes/players/+page.svelte` and `+page.ts` (`requireSession`, as `players/[code]/+page.ts`), with `<svelte:head><title>Players · OPEN Pickleball</title>`. Export a SvelteKit `snapshot` so Back from a profile restores the typed text (and so the results, by searching again).
- `app/src/lib/domain/routes.ts`: add `players: '/players'`.
- `app/src/routes/routes.test.ts` (and any route list test): add `/players` where routes are listed.

Shell, `app/src/lib/ui/app-shell/`:
- `nav.ts`: `NavIconName` gains `'players'`, `href` gains `'/players'`. `NAV_ITEMS` gains Players after Ratings (`label` and `sideLabel` "Players"). `navItems(organizer)` stays the side nav's list. Add `tabItems(organizer)`: `navItems(organizer)` without Profile, so the organizer's Events sits where Profile was. Export the Profile item (`PROFILE_ITEM`) for the top bar.
- `nav-icon.svelte`: `players` uses Lucide `users`.
- `tab-bar.svelte`: uses `tabItems`. Columns: `grid-cols-5` or `grid-cols-6` from the item count, as today. The overflow fix: the current tab drops the letter spacing (`aria-[current=page]:tracking-normal`), which measured 53.0px for semibold "Matches" against a 53.3px cell at 320px (55.1px with `tracking-wide`). Keep the semibold weight.
- `top-bar.svelte`: takes `pathname` and `profile` (boolean). When `profile`, a link to Profile next to the theme toggle, styled like the toggle (the same `Button` ghost icon size, at least 44px), `aria-label="Profile"`, `aria-current="page"` when `isCurrent(PROFILE_ITEM, pathname)`, Lucide user icon. Keep the toggle's `-mr-3` alignment at the right edge.
- `app-shell.svelte`: passes `pathname` and `profile={!bare}` to the top bar.
- `app-shell.test.ts`: update the lists (tab bar without Profile and with Players, side nav with Players, organizer order), the top bar Profile link and its current state, and Players current on `/players` and `/players/P-...`.
- `side-nav.svelte`: no change expected (it reads `navItems`).

E2E, `app/e2e/`:
- `shell.test.ts`: the fit test covers 5 tabs for a player at 320 and 375, and 6 tabs for an organizer member at 320 with every tab current in turn (navigate to each tab's page, or set the path, and measure one line, no overflow, 44px). Look in `e2e/helpers.ts` for an organizer sign-in (the organizer specs have one). Add the top bar Profile link: visible below `lg`, 44px, name "Profile", current on `/profile` and `/account/sessions`.
- `players-search.spec.ts` (new): sign in, open Players from the tab bar, type a made-up player's name from the mock fixtures, see the result, open the profile, Players stays current, Back restores the query; type a whole code and see that player; 320px with no sideways scroll; keyboard only (Tab to the field, type, Tab to a result, Enter). Import `test` and `expect` from `./fixtures.ts`.
- Any existing spec that clicks the Profile tab (`getByRole('link', { name: 'Profile' })` inside the tab bar) moves to the top bar link. Search the specs for it.

Docs:
- `app/src/lib/features/record-match/index.ts` doc comment: `waitText` now comes from find-players.
- `app/AGENTS.md` Layout: mention that below `lg` the tab bar holds the main places and Profile is in the top bar, only if a line there becomes wrong.
- This plan: tick steps, record decisions.

## Order of work

1. Move `search.ts` and its test to find-players with `git mv`, fix imports everywhere, run the record-match tests (must pass unchanged).
2. Move the engine, add `messages`, wrap it in record-match, run the record-match tests again.
3. TDD the engine's code lookup and hint, and `lookupPlayer`.
4. Route constant, the page route, the page body with its component tests.
5. Nav: tests first in `app-shell.test.ts`, then `nav.ts`, `nav-icon.svelte`, `tab-bar.svelte`, `top-bar.svelte`, `app-shell.svelte`.
6. E2E: shell fit test (6 tabs, organizer, each current), top bar Profile, the new players spec, fix specs that used the Profile tab.
7. Docs, then the full gate.

## Risks

- Moving the engine could change Record a match's behavior or copy. Its existing tests are the guard: they must pass with no edit other than an import path.
- The import boundaries: find-players imports players (for `fetchPlayerProfile`); record-match imports find-players. players already imports record-match on main (`profile-store.svelte.ts` takes `waitText` from it), so there is a module cycle players, record-match, find-players. It is safe only while find-players exports its engine before anything that imports players (see Decisions). players must not import find-players.
- The overflow fix is 0.3px from the edge. The e2e test with every tab current in turn is the proof; if it still overflows on Chromium or WebKit, stop and report rather than shrinking the type.
- Specs and unit tests that expect a Profile tab will break; update them, they are not frozen tests (the behavior they check was changed by the maintainer's decision).
- #334 changes `features/players/` in parallel; keep the edit there to one export line.

## Proof

- Criteria 1, 5, 6, 12: `players-search.svelte.test.ts` and `players-search.spec.ts`.
- Criteria 2, 3, 4: `find-players/player-search.svelte.test.ts`, `search.test.ts`, and the component test's `input` events.
- Criterion 7: record-match's existing tests pass unchanged; `src/boundaries.test.ts` and lint pass.
- Criteria 8, 9, 10: `app-shell.test.ts` and `e2e/shell.test.ts`.
- Criterion 11: `e2e/shell.test.ts` fit test (organizer, 320px, each tab current), in Chromium (`pnpm e2e`).
- Criterion 13: fixtures reviewed in the PR.
- Live drive: in `pnpm dev` with mocks, at 320, 375 and 1280, black and ivory: search by name, code, partial code, no results; a forced 429 if the mock handler supports one; keyboard only; screen reader names from the a11y tree.
- Measured on the default branch (main at 0d96420), headless Chromium, Instrument Sans 12px: in a 320px 6-column grid, semibold "Matches" with `tracking-wide` is 55.1px in a 53.3px cell (`scrollWidth` 54 against `clientWidth` 53); semibold without tracking is 53.0px; medium (500) with tracking is 53.1px. In 7 columns (45.7px cells), regular "Matches" is 49.1px, so 7 tabs do not fit.

## Steps

- [x] Shared search moved to find-players
- [x] Engine code lookup and messages
- [x] Players page
- [x] Nav: Players tab, Profile in the top bar, overflow fix
- [x] E2E
- [x] Docs

## Decisions

- Placement, by the maintainer on #347 after the measurement above: below `lg`, Players is a tab after Ratings and Profile moves to an icon link in the top bar next to the theme toggle. Players get 5 tabs, organizer members 6 (Events where Profile was). From `lg` the side nav keeps Profile and adds Players after Ratings. This replaces the earlier top-bar "Find players" button and the phone menu plan (#386). The High tier comes from this agreed scope, so the plan counts as approved.
- The top bar Profile link shows the Lucide user icon, not initials: the shell does not have the player's name, and loading it there would add a request on every page.
- Rows show initials and the display name only, not the code, until backend#383 adds location and ratings. That landed in backend#437, so rows now also show "City, Region" when the backend sends one, and one line per rating the backend sent: format label, number and "Reliability: N out of 100". One Demonstration badge sits once under the ratings of a row (maintainer decision), not one per rating. Every format the backend sends is shown: another player's row has singles and doubles, your own has all of yours. No privacy filtering in the app. A lookup by whole OPEN code uses the profile, which has a place but no ratings, so that row shows the place and no ratings, and no extra request is made.
- When ratings come to the rows (backend#383), each row shows Singles and Doubles only, the two official ratings (maintainer rule). Mixed and gendered doubles are for the player's own information, not search rows. The `Item` row leaves room for two ratings beside the name; nothing is built for them now.
- The overflow fix drops the letter spacing on the current tab only, and keeps the semibold weight and the type size.
- `lookupPlayer` lives in its own file, `lookup.ts`, exported last from `find-players/index.ts`. players imports record-match (for `waitText`), and record-match's `PlayerSearch` extends the engine as it loads, so when find-players loads first the engine must be evaluated before players is. With the lookup in `search.ts`, loading find-players first failed with "Class extends value undefined". `load-order.test.ts` guards the order. Changing `profile-store.svelte.ts` to import `waitText` from find-players would take record-match out of the cycle, but it edits players, which #334 is changing; worth a follow-up.
- Copy: visible text says "OPEN code", lowercase, as the rest of the app does ("Your OPEN code", the record form). So the 404 line is "No player has that OPEN code."
- Reading codes (Players page only; Record a match keeps `looksLikeCode` as on main). Text "looks like a code" when `looksLikeCode` accepts it as typed, or with O read as 0 and I or L as 1, as the domain reads them. Text with a space is a code only if it starts with "P " and looks like a code as typed. Text with no space is a code if it looks like a code as typed, or with the look-alikes read and it either starts with "P-" or has a digit as typed and is at least 8 characters without hyphens. So the look-alike reading without "P-" needs a digit as typed, and one-word names such as "Kimberly" and "Pemberton" stay names. Anything else is a name search, with no hint. A code then gets, in order: the partial hint when it starts with "P-" or "P " and is short of a whole code; a lookup when `parsePlayerCode` accepts it; the partial hint for 8 characters starting with P that do not parse (a code typed without hyphens, one short); the domain's message for a wrong check character or the wrong prefix; otherwise the partial hint. So "Bill 2024", "Bert 2024", "Ann 7", "P Smith", "Jo3", "Kimberly" and "Pemberton" are names, "P-T6BZ-ONQP" and "pt6bzonqp" are looked up, "P-JKL" and "P 4RWN 8TQ" get the partial hint, and "PT6BZONQX" and "PT6BZ0NQX" get the bad-check message. Trade-offs: a one-word name with a digit, 8 or 9 characters from the code alphabet, that passes the check (about 1 time in 32 for such names) is looked up and shows "No player has that OPEN code."; a code typed without hyphens and one short that happens to pass the check is looked up as a whole code without its prefix, which the backend also takes; a code with no digit typed without hyphens ("PABCDEFGH") is a name search, since it reads the same as a one-word name. Tests: `player-search-*.svelte.test.ts` in find-players.
- The engine's `code` option also carries `notFound`, the line for a code no player has, next to `partial`.
- The search engine moves to its own feature, `find-players`, rather than being imported from record-match, because the issue asks for a shared place once both features use it.
