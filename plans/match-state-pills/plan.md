# Plan: State pills on Matches (issue #335, Parts 1 and 2)

**Status:** done

Risk tier: High. Started at Low and raised once for each: stateful UI with navigation (pills, paging, the address), the API schema snapshot (`list_my_matches` must be in it), changed behavior for old `?show=disputed` and `?show=on-hold` links (they land on All today), and more than a few files. No auth, permission or money logic: the backend decides which matches are in each state.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard, 320px, both themes).
- frontend-design, impeccable: not applicable because the pills reuse `Segmented`, the tokens and the type scale.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part 1 was built first, and its PR said "Refs #335". Part 2 (one state tag per match) waited on `viewer_state` (backend#423, merged in backend#433) and is now built too, in the PR that closes #335. See "Part 2" below.

## Goal

Matches has a pill for every state the backend's `show` filter on `GET /api/v1/me/matches` (`list_my_matches`, backend#407) supports, and each pill lists only the signed-in player's matches in that state, paged like All.

## Acceptance criteria

1. `app/src/lib/api/schema/open.json` and `app/src/lib/api/generated/open.d.ts` include `list_my_matches` with its repeatable `show` query (`MyMatchState`: `needs-you`, `waiting`, `disputed`, `on-hold`, `confirmed`, `voided`). They come from `pnpm api:pull` and `pnpm api:gen` only, never hand edits.
2. A service `listMyMatches(states, offset, { limit, cache, api })` in `features/matches/services.ts` reads `GET /api/v1/me/matches` with `show` repeated once per state, typed by the generated types, returns a `MatchPage`, and puts every match in the cache (as `listAwaitingConfirmation` does).
3. `MATCH_FILTERS` is, in this order: All, Needs you, Waiting, Disputed, On hold, Confirmed, Voided. The values match `MyMatchState` (`waiting`, `disputed`, `on-hold`, `confirmed`, `voided`), and a test pins them to the schema's `MyMatchState` enum, so a new backend state fails the test until it gets a pill.
4. Waiting, Disputed, On hold, Confirmed and Voided each fetch `listMyMatches([state])`, newest first, with the backend's `count` and paging (`?show=<state>&page=N`). All is unchanged (`list_player_matches`).
5. Needs you keeps today's list and count (the app's `needsYou`, the same number as the nav badge and Home). It does not switch to `show=needs-you` (see Decisions, open question 1).
6. `?show=waiting`, `?show=disputed`, `?show=on-hold`, `?show=confirmed` and `?show=voided` open their pill. A missing or unknown value is still All.
7. Each new pill has its own empty state that names it ("No disputed matches", and so on) with "See all matches". Needs you keeps "Nothing to confirm or vouch for". The page title and list label read "Matches, Disputed" and so on, as Needs you does now.
8. At 320px the seven pills wrap inside the page column, with no horizontal page scroll, and each pill keeps its 44px tap height. The group stays one radio group named Show: Tab reaches the checked pill, the arrow keys move and pick, and focus stays on the chosen pill after the navigation.
9. The API mocks serve `GET /api/v1/me/matches` with the backend's rules: only the account's player's matches, `show` values combined as "any of", each match once, newest first, paged with a true `count`, 422 for an unknown or empty `show` value, an empty page for an account with no player. States follow backend#407: `needs-you` (pending and no one on the player's team confirmed, or held with no Event and no Club and the player's team has not vouched), `waiting` (pending and the player's team confirmed), `disputed`, `confirmed`, `voided` (status), `on-hold` (not voided and held).
10. Tests: filter unit tests, the service test, mock handler tests, `HistoryView` component tests for a new pill (list, paging, empty state, title), and e2e on the Pixel 7 project for picking a state pill, an old `?show=disputed` link, axe on the new pills, and 320px with no horizontal scroll.
11. Docs that this makes wrong are corrected: the `MATCH_FILTERS` comment in `filter.ts`, and any comment or README line that says Disputed and On hold links land on All.
12. The full gate passes in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, a `PUBLIC_API_MOCK=off` build with `pnpm check:build`, and `pnpm e2e`.

## Files that change

- `app/src/lib/features/matches/services.ts`, `services.test.ts`: `listMyMatches`. Also fixed in this file: `listMatches`, `listMyMatches`, `listAwaitingConfirmation`, `listMyDisputes` and `listMyHolds` skip the cache when the account changed while the page was on its way, as `listOrganizerDisputes` does (`list-mine-account-changed.test.ts`), and `findHold` ends a cached hold only for the same account (`find-hold-account-changed.test.ts`).
- `app/src/lib/features/matches/filter.ts`, `filter.test.ts`: the new filters, their fetchers, empty-state copy.
- `app/src/lib/features/matches/components/history-view.svelte`, `history-view.svelte.test.ts`: the empty state per filter, the pills wrap. The test file imports `routes/layout.css`, because the 320px wrap test needs the real styles.
- `app/src/lib/features/matches/index.ts`: the feature notes name the seven filters and say why Needs you keeps its own list.
- `app/src/lib/features/matches/needs-you.svelte.ts`: its comment says the same.
- `app/src/lib/mocks/store.ts`, `app/src/lib/mocks/validation.ts` (`MY_MATCH_STATES`, `showQuery`), `app/src/lib/mocks/handlers/open.ts`, a mock test (`integration.test.ts` or a new `my-matches.test.ts`), `schema-drift.test.ts` (pin `MyMatchState`).
- `app/e2e/matches.spec.ts`: the `pill()` helper takes the new names, and the new tests.
- `app/src/lib/features/matches/back-link.test.ts`: a back link from a state pill keeps its filter now, as it does for Needs you (it went to All while those links landed on All).
- `plans/home-ratings-profile/plan.md`: a note after #333's two-pill decision, which stays as it was.
- This plan.

`match-row.svelte`, `status-panel.svelte` and `scoreboard.svelte` (#129's scope) are not touched.

## Order of work

1. Schema: if `main` already has `list_my_matches` (PR #377 brings backend `6faaa1a`, which includes backend#407), skip. Otherwise `BACKEND_DIR=<backend checkout at origin/main> pnpm api:pull && pnpm api:gen`, then fix what the refresh breaks (51 type errors measured, see Proof), in its own commit.
2. Mock store and handler for `list_my_matches`, test first.
3. `listMyMatches` service, test first.
4. `MATCH_FILTERS`, `fetcherFor`, `filterFromSearch`, empty-state copy, test first (the existing "sends the old Disputed and On hold links to all" test changes, because the issue now asks for those pills).
5. `HistoryView`: empty state per filter, `class="flex-wrap"` on the pills (with a radius that suits two rows), component tests.
6. e2e: new pill tests, axe, 320px.
7. Docs (criterion 11), full gate, live drive in `PUBLIC_API_MOCK=all` at 320px and 1280px, both themes, keyboard only.
8. Multi-select chips (after #385, Decision 7): the Show switch becomes "All matches" and "Needs you N". Under All matches, the five states are toggle chips (shadcn-svelte toggle-group, restyled to our tokens), any number on, with Clear. The address keeps them as repeated `?show=`, paging and the back link keep them, and `listMyMatches` gets every chip that is on. #385's tests change where the behavior does, and new ones cover the chips, the keyboard and 320px and 375px. Done.

## Risks

- **Schema refresh overlap with PR #377.** Refreshing from backend `origin/main` today also brings unrelated changes (`OrganizerMembershipOut.in_trial` and `trial`, `RatingHistoryItemOut.delta` and `match`, and more), which break 51 type checks in 45 files, mostly test fixtures. PR #377 makes the same refresh and fixes. Doing it here too means a large conflict. Building on `main` after #377 merges avoids it.
- **Seven pills at 320px.** `RadioGroupItem` is `whitespace-nowrap` and the track is `rounded-full`, so without wrapping the row overflows. Wrapping keeps it in the column, but the rounded track around two rows needs a smaller radius.
- **Needs you mismatch.** The backend's `needs-you` and the app's `needsYou` differ (an organizer member's holds on matches they did not play in, and holds already vouched for are counted differently). Keeping the app list keeps the pill and the badge in agreement.
- **Overlapping states.** A held confirmed match is in Confirmed and On hold. That is the backend's rule and is expected.

## Decisions

Maintainer answers, 2026-11-29, approving this High-risk plan:

1. Needs you keeps the app's own `needsYou` list, so the pill, the nav badge and Home show the same count. Switching all three to the backend's `show=needs-you` together is a follow-up, named in the PR.
2. Labels and order: All, Needs you, Waiting, Disputed, On hold, Confirmed, Voided. "Waiting" is the pill label.
3. Old `?show=disputed` and `?show=on-hold` links land on their own pills.
4. PR #377 merged (`226db39`), so `main` already has `list_my_matches` in the schema and this PR does not regenerate it. Step 1 of the order of work is skipped and the schema files do not change.
5. Review finding, fixed here: a page of the player's own matches that lands after A signed out and B signed in was cached under B, and a match page shows the cached copy first. Every own-match list now compares `session.email` before and after the request, as `listOrganizerDisputes` already did. `findHold` also ends a hold in the cache only when the account is unchanged (`find-hold-account-changed.test.ts`).
6. The On hold pill can list a held Event or Club match whose row shows no hold tag. `MatchOut` has no hold field, and the only hold source for a player (`list_my_holds`) leaves those matches out. Inferring a hold into the cache would also feed `match-view.svelte`'s status panel, so this waits for Part 2 (`viewer_state`).
7. Replaced by Decision 8. Maintainer decision after reviewing mocks, 2026-11-30: the states are multi-select chips, not single pills. Seven pills in one radio group read as one choice among equals, but Needs you is a different kind of list from the five states, and a player often wants more than one state at once (for example Disputed and On hold, the matches that don't count yet).
   - The Show switch has two options, "All matches" and "Needs you N" (option A). The chips show only under All matches. The other option, a "N matches need you" link row above the chips, was turned down: Needs you would disappear at 0, and going back to every match is less obvious.
   - The chips are Waiting, Disputed, On hold, Confirmed and Voided, in that order. Any number can be on, and a match in any of them is listed once: the backend's repeatable `show` ("any of"). No chip on is every match, read from the history as before.
   - Each chip is a button with `aria-pressed`, from Bits UI's ToggleGroup via shadcn-svelte's toggle-group. The arrow keys move between chips, and Space or Enter presses one. A chip that is on is filled and shows a check, so the state never rests on color alone. Chips are 44px tall and wrap.
   - Clear shows when a chip is on, and moves focus to the first chip once it goes. The row it sits in keeps its height, so the chips don't move.
   - The address holds every chip that is on as a repeated `show`, in chip order (`?show=disputed&show=on-hold`). Old `?show=disputed` and `?show=on-hold` links turn on that one chip (Decision 3 still holds). `?show=needs-you` opens Needs you, which has no chips.
   - One chip keeps its #385 empty state ("No disputed matches"). Several say "No matches with these statuses". The title and list name join the chips with "or", such as "Matches, Disputed or On hold".
   - Needs you stays the app's own list (Decision 1). frontend#387 moves it, the nav badge and Home to the backend's `show=needs-you` together.
   - The shadcn-svelte CLI downgraded `tailwind-variants` and added `@internationalized/date`. Both were reverted: toggle-group needs neither. Its spacing variant, sizes and `style` attribute were dropped, because the chips use one size and the content security policy allows no `style` attributes.

8. Maintainer decision after reviewing Part 2 mocks, 2026-11-30, replacing Decision 7: one row of multi-select pills, and one tag per match.
   - The "All matches / Needs you" switch is gone. The pills are Needs you (with its count), Waiting, On hold, Disputed, Confirmed and Voided, in that order, one ToggleGroup named Show. They wrap, each 44px tall. No pill on, or every pill on, lists every match from the history.
   - There is one Needs you pill, not two: confirmation and vouch are not split (backend#444 was closed). Needs you alone still reads the app's own `needsYou` list, so the pill, the nav badge and Home agree (Decision 1). frontend#387 moves all three to the backend. Needs you with any other pill is the backend's list of those states.
   - Home's "See all" opens Matches with the Needs you pill on (`?show=needs-you`). Old `?show=` links keep working: each known value turns on its pill.
   - Each match shows one tag, from `MatchOut.viewer_state`, in its row (Matches and Home's Needs you) and at the top of its page: "Needs your confirmation" (needs-you on a pending match her team has not confirmed), "Needs your vouch" (any other needs-you), "Waiting for the other team", "On hold", "Disputed", "Confirmed", "Voided", and the match's own status when `viewer_state` is null. The status panel on the match page keeps the full status and hold details. Rows no longer read the holds list, so Decision 6 no longer applies.
   - backend#445 will make `show` filter on each match's one `viewer_state`, in the backend order (voided, disputed, needs-you, on-hold, waiting, confirmed), so each pill lists exactly the matches with its tag. The app keeps sending `show=` as it does, so nothing changes in the app when it lands. Until then the live backend tests each state on its own, and a held confirmed match is listed under both On hold and Confirmed. The mock store already uses the one state, so the mocks, tests and e2e show the intended behavior.

9. Owner decision for frontend#387, 2026-12-05 (option A), replacing Decision 1 and the Needs you parts of Decisions 7 and 8. backend#445 is merged (backend PR #494, ADR 0100), so `show` filters on each match's one `viewer_state`.
   - Needs you (the Matches pill, the bell's badge and the Notifications "Needs you" row) comes only from `GET me/matches?show=needs-you`, read in full into the app's one `needsYou` list. The three still read that one list, so their counts agree. A match stays in it only while its cached `viewerState` is `needs-you`, so a confirm or a vouch, which caches the match the API answers with, takes it out at once.
   - An organizer member's holds on matches they did not play leave Needs you. The member still gets the hold notification, which links to the match. A place for them in the organizer area is frontend#472.
   - A disputed match that is also held and not vouched for is under Disputed, matching its tag (ADR 0100).
   - The list stays oldest first, as before.
   - No schema sync: `list_my_matches` and its `show` query are already in the schema.
   - Review finding, fixed here: the root layout's background reads for the agreements hold named the two old lists, so a refused Needs you read would have counted as the page's own and mounted the page again after an accept. A background entry may now carry a query (`/api/v1/me/matches?show=needs-you`), matched on those parameters only, so the Matches pills' own reads of the same path still count as the page's (`agreements-background.test.ts`). The stale holds entry is gone: the match page's `findHold` is its own read.

## Part 2

- [x] Schema refresh from backend `origin/main` (`766f60d`) with `viewer_state`, and the mock fixes it needed (new privacy settings, data export lists, search result city, region and ratings), in its own commit.
- [x] `Match.viewerState`, `matchTag` with one tag per state, rows and the match page.
- [x] One row of six pills on Matches, Needs you with its count, Clear, the address, paging and the back link.
- [x] Mock store `show` filter on the one `viewer_state`, as backend#445 will be.
- [x] Tests: `matchTag` per state, the pills (order, count, wrap at 320px, every pill lists every match, Clear), Home's link, the mock's single-state filter, and e2e on Matches (axe in both themes, keyboard, 320px and 375px with no sideways scroll).
- [x] Feature docs in `features/matches/index.ts`.

## Part 3: Needs you from the backend (frontend#387)

Risk tier: Medium. Changes behavior (where Needs you comes from) in stateful UI read by three places; no auth, permission or schema change. Domain skills: superpowers:test-driven-development, invoke; frontend-design, impeccable, django and the rest, not applicable because no UI or backend changes.

Acceptance criteria:

1. `needsYou.load()` reads `listMyMatches(['needs-you'])` page by page to the end (page cap kept), and no longer reads `awaiting-confirmation` or `holds`.
2. `needsYou.matches` lists the loaded matches whose cached `viewerState` is `needs-you`, oldest first. A match the API answers with another state after a confirm or vouch leaves it, and the count with it.
3. The Needs you pill alone, the badge (on the bell since #471) and the Notifications row show the same count.
4. A test checks that each pill lists exactly the matches whose tag belongs to it, and that the six pills together list every match once (the filter lists and the match tags agree).
5. Comments and feature docs that say Needs you is the app's own merged list are corrected.
6. The full gate passes in `app/`.

Files: `app/src/lib/features/matches/needs-you.svelte.ts` and a new `needs-you.test.ts`, `filter.ts`, `filter.test.ts`, `index.ts`, `components/history-view.svelte.test.ts`, `app/e2e/matches.spec.ts`, `app/src/routes/+layout.svelte` (`BACKGROUND_READS`), `app/src/lib/api/client.ts` and `app/src/lib/features/auth/agreements.svelte.ts` (a refusal carries its query), `agreements-background.test.ts`, this plan.

- [x] `needsYou` reads `show=needs-you`, test first.
- [x] Agreement test: e2e on every pill, and a unit test that the list keeps only `needs-you` matches.
- [x] Docs and comments.

## Proof

- Criteria 1, 3: `filter.test.ts` pins `MATCH_FILTERS` to the schema's `MyMatchState`, and `schema-drift.test.ts` pins the mock's `MY_MATCH_STATES` to it. The `MATCH_FILTERS` pin sits in `filter.test.ts` because files under `src/lib/mocks/` may not import from `features/` (`eslint-plugin-boundaries`).
- Criteria 2, 4: `services.test.ts` (repeated `show`, cache), `filter.test.ts` (each fetcher).
- Criteria 5, 6: `filter.test.ts`, `history-view.svelte.test.ts`, e2e old-link test.
- Criteria 7, 8: `history-view.svelte.test.ts`, e2e at 320px with axe and keyboard.
- Criterion 9: the mock handler tests.
- Live drive: in `PUBLIC_API_MOCK=all`, signed in as `player@example.com`, each pill lists only its state's matches, paging and reload keep the pill, at 320px and 1280px, black and ivory, keyboard only.

Measured on `main` (`c8204e5`), 2026-11-29:

- `pnpm api:pull` (`BACKEND_DIR` at backend `origin/main` `48c0ba5`) then `pnpm api:gen`, then `pnpm check`: 51 errors, 0 warnings, in 45 files. The tree was restored after.
- `filterFromSearch(new URLSearchParams('show=disputed'))` is `all` today (the existing test "sends the old Disputed and On hold links to all").
