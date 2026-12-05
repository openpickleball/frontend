# Rankings page (issue #449)

**Status:** active

Risk tier: High. Low start, raised for a stateful page with paging and stale answers (interaction a unit test cannot fully cover), for a changed API contract (the schema sync), and for more than a few files (a new feature, a route, the nav, the mocks and their tests). Nothing forces High on its own: no auth, money, migration or outward message.

Domain skills: superpowers:test-driven-development, invoke. chrome-devtools-mcp:a11y-debugging, invoke for the live drive (keyboard, names, 320px). frontend-design and impeccable, not applicable because the page reuses existing tokens, `Section`, `Segmented`, `Field`, `Input`, `Alert`, `Badge`, `LoadingState` and the match list's Show more pattern, with no new visual direction. context7, invoke only if a SvelteKit or Bits UI API is unclear. django, django-allauth, django-ninja-api, django-celery, python-fastapi, vercel-react-*, expo: not applicable (the backend is only read, and the app is Svelte).

## Goal

A signed-in player can open Rankings from the side nav or the phone Menu, pick Singles or Doubles and an area, page through the list and open a player's profile. Every figure is labelled as a demonstration figure. The backend decides who appears and in what order; the app shows what it is sent.

## Acceptance criteria

1. Schema sync: `app/src/lib/api/schema/open.json` is the backend's `openapi/openapi.json` at backend `origin/main` (`487fd93`), as `BACKEND_DIR=/home/bradstricherz/WebstormProjects/backend pnpm api:pull` copies and formats it, and `app/src/lib/api/generated/open.d.ts` is what `pnpm api:gen` makes from it (rerunning `pnpm api:gen` changes nothing). `allauth.json` is not touched. The sync is its own commit. Measured before this plan: the sync adds the agreements and partner operations and the `agreements_required` 403 text, removes nothing, and `pnpm check` passes on it with 0 errors. `list_rankings` was already in the snapshot.
2. `/rankings` is a guarded page (`requireSession` in `+page.ts`, like `/players`), with `h1` "Rankings" (`page-title`) and document title `Rankings · OPEN Pickleball`.
3. Format: a `Segmented` "Format" picker, Singles | Doubles, opening on Doubles (as the Ratings page does). The page only ever sends `rating_format=singles` or `doubles`. Mixed, men's and women's doubles are not offered.
4. Area: a small form with two native text inputs, "Region" and "City" (both optional, `maxlength="100"`, labelled with `Field`), and a "Show" submit button. Empty region and city is "Everywhere". Values are trimmed; an empty value is left out of the request. A city with no region is not sent: the form shows "Enter the region this city is in." on the City field (`aria-invalid`, `aria-describedby`) and focuses Region. When an area is set, a "Show everywhere" button clears both fields and loads the ranking with no area. The page never fills, guesses or changes the area by itself.
5. The format, region and city are kept in the address (`?format=singles&region=...&city=...`, replaced with no new history entry) and read back on load, so a reload and Back from a player's profile show the same ranking (first page). The address is the source of truth: a pick on the page replaces it with a real navigation, and the page follows the address after any navigation, including the nav link, Back and Forward. A `format` in the address other than `singles` or `doubles` reads as Doubles.
6. Each row shows the backend's `rank` as sent ("1", "2", "2", "4"), the display name as a link to `/players/[code]` (`resolve(ROUTES.player, { code })`), the rating (`formatRating`) and its reliability (`Reliability {formatReliability}`), plus "Reliability from an external rating ..." when `imported_reliability` is not null, and a "May still change" note when `provisional` is true. The app does not sort, rank, filter, dedupe or find the viewer's place: rows are shown in the order received, pages appended in order.
7. Demonstration: a boxed notice above the list says the figures are demonstration figures: title "Demonstration figures", text "These ranks and ratings are demonstration figures while the rating method is being built." No text on the page calls anything an OPEN ranking or an OPEN rating. The list's accessible name is "Singles rankings" or "Doubles rankings".
8. `as_of`: "Updated 2 Dec 2026" (UTC, same day-month-year format as `formatLastPlayed`) under the title when the latest page has a date. Nothing when it is null or not a date.
9. Paging: the first page loads 25 (`limit` left out). While `has_more` is true, a "Show more" button appends the next page (`offset` = entries read so far) and moves focus to the first new row's link. A failure of Show more keeps the rows and shows an alert in the match list's wording ("More players didn't load." with offline, throttled, signed out and server variants). A line under the list always says "Rankings list at most the top 100 players."
10. States, each in a polite announcement where the match list has one: loading (`LoadingState`, "Loading rankings…"); load error with Try again (offline, throttled, signed out with a Sign in link, server), focus back on the section after a retry; empty with no area ("No one is ranked in Singles yet." / "...in Doubles yet."); empty with an area ("No one is ranked in this area yet."); `area_too_small` ("Too few players in this area to rank them. Try a larger area, or show everywhere.") with no list. A newer choice wins: an answer for an older format or area, or one after leaving the page, is dropped.
11. A line with a link: "You choose whether you appear in rankings in Privacy settings." linking to `ROUTES.profilePrivacy`.
12. Nav: Rankings (Lucide `ListOrdered` icon) follows Ratings in `NAV_ITEMS`, so the side nav is Home, Notifications, Record a match, Matches, Ratings, Rankings, Players, (Events), Profile, Settings, and the phone Menu is Rankings, Players, (Events), Profile, Settings. It is not a tab. It is current on `/rankings`.
13. Mocks: an MSW handler for `GET /api/v1/rankings` in `handlers/open.ts` that checks the session like its neighbours and mirrors the backend: `rating_format` required and one of the five values, `limit` 1 to 25 (default 25), `offset` >= 0, `offset + limit` <= 100 else 422, `city` without `region` 422, region and city matched ignoring case and spaces at each end, `area_too_small` (fewer than 5) lists nobody, `has_more`, `as_of`, `demonstration: true`. Made-up players only, from a deterministic generator in the mock fixtures: Doubles has more than 100 so paging reaches the depth; Singles has a few; one region has 5 or more players and one city in it has fewer than 5; some entries share a rating (shared rank) and some are provisional or carry an imported reliability. The schema-drift test pins the depth (100) and page size (25) to the snapshot's parameter descriptions or schema if they are machine-readable there; otherwise the mock comment cites the backend description.
14. Usable at 320px (no sideways scroll, every control at least 44px tall where the shell's rules say so, long made-up names wrap) and with a keyboard (Tab reaches the picker, both fields, Show, each row link, Show more and the privacy link; focus rings show). Both themes.
15. Tests: unit tests for the mapper, the query builder and the state class (stale answers dropped, more appends, more failure keeps rows); component tests (`*.svelte.test.ts`) for every state, the demonstration notice, the city-needs-region check and the 320px layout; e2e `e2e/rankings.spec.ts` for the happy path (open from the Menu on Pixel 7, switch to Singles, set an area, too-small area, Show more to the end, open a profile, Back keeps the choice) and `/rankings` added to the axe pages in `e2e/a11y.test.ts`; nav unit tests and `e2e/phone-menu.spec.ts` updated for the new Menu entry.
16. The full gate passes in `app/`.
17. Reliability meter (owner requirement, added during the build): each rankings row shows its reliability as `ReliabilityMeter` from `app/src/lib/ui/reliability-meter/`, in place of the "Reliability N out of 100" text. One shared component with plain props (`value`, optional `class`), no feature imports. A reliability of `RELIABLE_FROM` (60) or more is reliable; the constant is exported from that folder and nothing else holds the number. The level comes from the value only, never from `established` or `provisional`. A small bar (`h-2 w-12` SVG, decorative and `aria-hidden`) fills to the value, clamped to 0 to 100 for drawing only, in `confirmed` when reliable and `warning` when not. Short visible text gives the value and level ("63 · Reliable", "45 · Not yet reliable"), and the meter is one image named "Reliability 63 out of 100, reliable" or "..., not yet reliable". "May still change" stays as separate text when `provisional` is true, and the imported reliability stays as text. Fill against track and against the page is at least 3:1 in both themes (see Proof). The width is an SVG attribute, so no inline style meets the content security policy. Component tests cover 0, 59, 59.4, 60, 60.1 and 100, the constant, the names and the fill, and the 320px row. The ratings card, profile and other pages are not changed here.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts` (generated; commit 1).
- `app/src/lib/ui/reliability-meter/` (new): `reliability-meter.svelte`, `level.ts` (`RELIABLE_FROM`, `isReliable`), `index.ts`, and its component test.
- New feature `app/src/lib/features/rankings/`: `index.ts` (public exports), `rankings.ts` (types `RankingEntry`, `RankingPage`, `RankingArea`; `toRankingPage` mapper from the generated `RankingOut`; `rankingQuery(format, area, offset)`; `formatUpdated(asOf)`; `RANKING_FORMATS = ['singles', 'doubles']`; `RANKING_DEPTH = 100`), `services.ts` (`listRankings` through the shared api client, as `features/players/services.ts` does), `ranking-feed.svelte.ts` (state class modelled on `features/matches/player-feed.svelte.ts`: `load(format, area)`, `retry()`, `more()`, `cancel()`, `status`, `errorKind`, `moreStatus`, `moreErrorKind`, `entries`, `asOf`, `areaTooSmall`, `hasMore` from `has_more`), `area-form.svelte`, `rankings-page.svelte`, and their tests. Reuse `formatRating`, `formatReliability`, `RATING_TERMS` and `FORMAT_LABELS` from `#lib/features/players/index.js` only if the boundaries rules allow a feature to import another feature's public index (check `eslint.config.js` and `src/boundaries.test.ts`); otherwise move nothing and say so in the PR.
- `app/src/routes/rankings/+page.ts` (`requireSession`, read `format`, `region`, `city` from the URL) and `+page.svelte` (title, and each pick replaces the address with `goto(..., { replace: true, reset: false })`).
- `app/src/lib/domain/routes.ts`: `rankings: '/rankings'`, and any route list test that enumerates routes.
- `app/src/lib/ui/app-shell/nav.ts` (`'rankings'` icon name and href, item after Ratings), the icon map in the app shell, `nav` tests, `e2e/phone-menu.spec.ts`.
- `app/src/lib/mocks/handlers/open.ts`, `app/src/lib/mocks/fixtures.ts` (made-up ranking players), `app/src/lib/mocks/rankings.ts` (the query checks and the page builder the handler calls), mock tests.
- `app/e2e/rankings.spec.ts` (new), `app/e2e/a11y.test.ts`, and `app/e2e/helpers.ts` and `app/e2e/shell.test.ts`, whose Menu page names gain Rankings.
- `app/AGENTS.md` Layout: the Menu sheet's page list gains Rankings.
- This plan.

Not touched: `site/`, the Privacy Policy (it already covers rankings; the page adds no cookie, storage, script or new data), `allauth.json`, issue #129's files (`code-card`, `status-panel`, `match-row`).

## Order of work

1. Schema sync commit (criterion 1).
2. TDD the feature's pure code: mapper, query builder, date line, then the state class.
3. Mock handler and fixtures, with their tests.
4. Components: area form, rankings page; component tests including 320px.
5. Route, `ROUTES`, nav and shell icon; nav tests.
6. e2e spec and a11y page list; `app/AGENTS.md` Menu line.
7. Full gate, then the live drive.

## Risks

- The schema sync brings `agreements_required` 403s that the app does not handle yet. Out of scope; reported, not fixed here.
- Paging over a list that shifts between reads can repeat or skip a player. The app shows what it is sent (no dedupe), so the `each` block must not key by code alone, or a repeat would crash Svelte. Key by index or by `offset + index`.
- The boundaries plugin may forbid `features/rankings` importing `features/players`. Check before reuse.
- Copy must not drift into "OPEN ranking" or name any other rating system.
- e2e port clash with another checkout: run `E2E_PORT=4185 pnpm e2e`.

## Proof

- Criterion 1: the regen commands, `git diff --stat`, then `pnpm api:gen` again with no diff, and `pnpm check` 0 errors.
- Criteria 2 to 11: component tests per state and the e2e happy path; the stale-answer and Show more failure cases in the state class unit tests.
- Criterion 12: nav unit tests and `e2e/phone-menu.spec.ts`.
- Criterion 13: mock tests (depth 422, city without region 422, too-small area, shared ranks).
- Criterion 14: the 320px component test, axe in `e2e/a11y.test.ts`, and the live drive.
- Live drive (High tier): `pnpm dev` with the mock (`PUBLIC_API_MOCK=all`), signed in as a mock player. At 320, 375 and 1280 wide, in both themes: open Rankings from the Menu and the side nav, switch formats, set a region, a too-small city, a city with no region, Show everywhere, Show more until the end line, open a profile and go Back; keyboard only for one full pass; an offline or failing request (DevTools request blocking) for the error and Show more failure states.
- Criterion 17, non-text contrast of the meter, from the token hex values in `src/routes/layout.css` (WCAG relative luminance). Ivory: page `primary` #f7f3e8, track `line` #d8d1bf; `confirmed` #3b5c12 is 6.95:1 against the page and 5.06:1 against the track; `warning` #b45309 is 4.53:1 and 3.30:1. Black: page #000000, track #3d3d3d; `confirmed` #bad446 is 12.59:1 and 6.51:1; `warning` #fbbf24 is 12.58:1 and 6.51:1. All pass 3:1, so no new token. The track itself is 1.37:1 (ivory) and 1.93:1 (black) against the page; the value is also given in words, so the track's edge carries nothing on its own.
- Measured on `origin/main` (`8e28b41`): trial sync then `pnpm check`: `0 ERRORS 0 WARNINGS`; tree restored after. Baseline `pnpm test`: 424 files, 4088 tests passed. `grep -rn -i ranking app/src` outside the API schema finds only the privacy settings rows.

## Decisions

- Area input is two free-text fields, not the place search. The backend matches region and city as text, and the profile's city field uses Photon, which the Privacy Policy describes only for typing a location at sign-up. Using Photon here would need a policy change, so the page uses native inputs.
- No dedupe of repeated players across pages: the app shows what the backend sends (hard rules 2 and 6).
- Default format Doubles, matching the Ratings page.
- Rankings sits after Ratings in the nav and in the Menu, not in the tab bar (`app/AGENTS.md`: a new page goes in the Menu unless it earns a tab).
- Each row is one link, the whole row, as on the Players page (`Item` with a chevron), not only the name: the row is then a 44px tap target, and its name reads the rank, the name and the figures. Rows are keyed by their place in the list, so a repeated player shows twice.
- The section title names the pick: "Doubles everywhere", "Doubles in Quenmarch" or "Doubles in Zorvale, Quenmarch", in the words the player typed.
- The address leaves `format` out for Doubles, as the Ratings page does, so Doubles everywhere is plain `/rankings`. A `city` with no `region` in the address reads as everywhere, because the page never sends a city alone.
- The mock's made-up ranking players have no profile in the mock store, so opening one shows "not found" in dev. The fixture players with an established rating (Oren and Tamsin in Doubles, Bea in Singles) come from the store, with their profile and privacy settings, so the e2e test opens Oren.
- The privacy line sits at the end of the page, after the list, so the keyboard reaches it last.
- Owner decision: reliability 60 or greater counts as reliable (the meter's color and level). The engine's default `established_reliability_threshold` is also 60, but `established` also needs 3 verified matches, so a rating can be 60+ and not established; on Rankings every entry is established, so they agree there. The meter does not read `established`.
- The meter's below-60 fill is `warning`, not `muted`: both pass 3:1, and amber tells the two levels apart by hue as well as by the words, where `muted` is close to `confirmed` in the ivory theme. The level words are "Reliable" and "Not yet reliable", which fit a 320px row next to the rating.
- The meter shows the value rounded, as `formatReliability` does, and decides the level on the value as sent. So 59.6 reads "60 · Not yet reliable". The backend sends whole or near-whole numbers today; if that line ever confuses players, round before comparing, which is an owner call.
- The meter is our own code (an SVG bar), not a native `<meter>`, which Chromium and WebKit style differently.
- The meter's bar is `w-12` and its words do not wrap. At `w-16`, the 320px live drive showed "Not yet reliable" wrapping under the bar in the app shell (188px for the rating line next to a rank of two digits). `e2e/rankings.spec.ts` "at 320px" holds it to one line.
- A pick replaces the address with `goto(url, { replace: true, reset: false })`, not a shallow `replaceState`. The shallow one left `page.url` and the history entry's URL at the old address, so Back from a profile opened on Doubles everywhere, and the page read its props only once, so the nav link changed the address but not the page. Now the route passes `data` straight through, and the page's format and area are writable `$derived` values of those props: a pick shows at once, and the next navigation sets them from the address. The area is rebuilt only when its text changes, so an equal area from a new navigation neither resets the Region and City fields nor loads again. A second pick while the first navigation is out is compared with the first, not with `page.url`, so it is never skipped. `reset: false` keeps focus on the control used and the scroll where it was.
