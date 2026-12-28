# Plan: Let players find others by region and city (issue #1000)

**Status:** done. The plan was approved on 2026-12-28.

Risk tier: High. It starts at Low and goes up for stateful UI that unit tests can't fully cover (a form, paging, a 429 wait, focus, Back and Forward), for changing a page every player uses, and for well over a few files. No forced High item applies: the backend decides who is listed and enforces the limits.

Domain skills: chrome-devtools a11y-debugging: invoke, for the live drive (keyboard, names, live region). humanizer: invoke, for the new text. frontend-design and impeccable: not applicable, because the page reuses existing parts and tokens. context7: invoke only if a SvelteKit or Bits UI API is unclear. django, allauth, email and payments skills: not applicable, because the backend doesn't change.

## Goal

A signed-in player can list the players in a city or a region on `/players`, with or without a name, using `GET players/search` as it is in backend v0.3.0.

## Design

- Under the page's h1, a segmented control labelled "Search by" has two choices: "Name or OPEN Code" (as today) and "Place". The Place choice shows a form of its own and no rankings. Name or OPEN Code stays exactly as it is, rankings included.
- The Place form has:
  1. **City**, the city field from sign-up (`LocationField`), with the same suggestions from Photon. It starts with the player's own city and region when they have a region, exactly as stored. Nothing is sent to Photon until the player types.
  2. **Look in**, a `NativeSelect` with the picked city ("Austin") and "All of Texas". This is how a player searches a whole region. It shows only when a place with both a city and a region is picked.
  3. **Name (optional)**.
  4. **Search**, the page's one filled button.
- Nothing is searched until Search is pressed (or Enter), because an account has 100 of these searches a day. Typing, picking a city and changing Look in send nothing to OPEN.
- Results are a section with the title "Players in Austin, Texas" (with " · kit" after it for a name), one "Pilot rating" label, the shared `PlayerRow`, and Show more. A page is 20 players, the most the API gives, so 200 players take 10 searches.
- Picked places use Photon's spelling, the one sign-up and Profile details store. So picking is what makes the spelling match. Free text is never sent to OPEN as a place.

## Acceptance criteria

1. "Search by" switches between the two searches. The name typed carries over both ways. Under Name or OPEN Code, the search, the rankings, `?q=`, `?format=`, `?area=`, and Back and Forward work as on `main`.
2. A press on Search with a city sends `region` and `city`; with "All of {region}" it sends only `region`; with a name it adds `q`. A blank value is never sent. No other action sends a search.
3. The City field starts with the player's own place when they have a region. A read that comes late never overwrites what the player typed. A failed read leaves the field empty, with no error.
4. A press that can't be sent sends nothing, shows an error at the field and puts focus there:
   - no city picked: "Choose a city from the list."
   - a city with no region, such as Berlin or Tokyo, which the API can't search: "We can't search this city, because the list gives no region for it. Choose another city."
   - a name of 1 or 2 letters: "Type at least 3 letters of a name, or leave it empty."
   - an OPEN Code, whole or part: "To find a player by OPEN Code, search by name or OPEN Code."
5. Results keep the backend's order. Each row shows the place and ratings as sent, each rating with its reliability level. One "Pilot rating" label is above the list, only when a rating shown is a demonstration.
6. Show more appears while `has_more` is true. `offset` is the number of players the backend sent so far, a row the app couldn't read included. Focus goes to the first new row. A failure keeps the rows and says why. Under the list: "A search by place lists at most 200 players."
7. A new press wins over an earlier one, and a late answer is dropped. Leaving the page cancels the read.
8. Each state has its own words: before a search nothing, "Searching…", the count ("3 players found", or "First 20 players" while more follow), none found, too many searches with the wait, signed out, no connection, the agreements hold, and any other failure.
9. None found reads "No players found for Austin, Texas. Try all of Texas, or another place.", or for a region "No players found for Texas. Try another place.", or with a name "No players found for that name in Texas. Check the spelling, or leave the name empty." Nothing says or hints that somebody was left out or that nobody plays there. The invite for a friend doesn't show.
10. After a 429 the text is "Too many searches. Try again in 5 hours.", from `Retry-After`. The app doesn't search again by itself. It doesn't say that a search by name still works, because the same answer also comes from the limit both searches share. A wait here doesn't block the name search in the app, and the other way round.
11. The address keeps `?by=place` and never the city, the region or the name. A reload opens the Place form with the player's own place and no results. None of them goes in storage or a log.
12. Back and Forward to the page show the form, every row loaded and the scroll position again, with no new search. They are in memory only, given back to the same account only, not after it saved its settings, and dropped on a sign out.
13. It works with a keyboard and a screen reader. Nothing scrolls sideways at 320px with 200% text, in both themes.
14. Under the results or the form: "You choose whether other players find you this way in Privacy settings." On Profile visibility, City and region says for an adult who shows them: "While you're in player search, other players can also find you by them."
15. Sign in and Home stay within their download budgets (`pnpm check:size`), with no limit raised.
16. Simple view's Find a player doesn't change. With Simple view on, `?by=place` does nothing.

## Files that change

In `app/src/`:

- `lib/features/find-players/search.ts`: `searchByPlace({ region, city, q, offset }, options)`, which answers `{ ok: true, items, sent, hasMore }` or the same failure as `searchPlayers`. The mapping of a row and of a failure moves into functions both use. `searchPlayers` sends and returns what it does today.
- `lib/features/find-players/place-players.svelte.ts` (new): `PlacePlayers`, a runes class with `search`, `more`, `cancel`, `kept` and `restore`, built like `RankingFeed`. It holds the wait after a 429.
- `lib/features/find-players/place-text.ts` (new): the strings and checks above, as plain functions.
- `lib/features/find-players/players-by-place.svelte` (new): the form and the results.
- `lib/features/find-players/index.ts`: an export that loads the component with `import()`, for `Late`. The order of the exports stays (`load-order.test.ts`).
- `lib/features/players/kept-lists.ts` (new) and `players/index.ts`: the memory in `rankings/kept-rankings.ts`, for any list, with `forgetKeptLists`. `rankings` uses it, and `routes/+layout.svelte` calls it in the two places it calls `forgetRankings`. One module instead of two keeps the layout's own code the same size.
- `routes/players/+page.ts` and `+page.svelte`: read and write `?by=place`, the segmented control, and the `keepScroll` readiness for the Place results.
- `lib/features/players/settings.ts`: the sentence in criterion 14.
- `lib/ui/radio-group/radio-group-item.svelte`, found by the large text test: a choice in a segmented control that is wider than its track now wraps inside its pill. "Name or OPEN Code" is wider than a 320px or 390px phone at 200% text. This is the pill of every segmented control. A choice that fits looks as before.
- `lib/mocks/handlers/search.ts` and `lib/mocks/fixtures.ts`: `region`, `city`, `offset`, `has_more`, the depth of 200, the 422s and the limit of 100 a day, as in the backend at v0.3.0. Enough made-up players in one made-up region for a second page, kept out of name searches in existing tests.
- Small supporting changes: `isCode` in `find-players/player-search.svelte.ts` and `areaText` in `lib/mocks/rankings.ts` are exported, for the check of a code and for the mock. `placeInput` is exported from `players/index.ts`. The mock search answers 422 with the backend's codes. `lib/mocks/handlers/photon.ts` has two more made-up cities, in the made-up region with a second page.
- Tests beside each, `e2e/players-by-place.spec.ts`, `e2e/players-by-place-back.spec.ts` and `e2e/players-by-place-status.spec.ts` (new), a test each in `e2e/large-text.spec.ts` and `e2e/a11y.test.ts`, and a line each in `e2e/focus-clear-of-bars.spec.ts` and `e2e/read-once.spec.ts` (which `app/AGENTS.md` asks for with a new page).

Docs: the `/players` part of `app/AGENTS.md`, its lists for large text and for the Demonstration label, the City field in `app/README.md`, the name of the kept lists' file in `plans/club-page/plan.md`, comments that name who uses the City field and the own place, and this plan. The policy pages are not edited here.

## Order of work

1. Mocks for the API's place search, with tests.
2. `searchByPlace`, then `PlacePlayers`, tests first.
3. The kept lists move, with the rankings tests unchanged except for import paths.
4. The form and results, then the route and the address.
5. Profile visibility's sentence.
6. E2E, docs, the full gate, the live drive.

## Risks

- **The page's address code.** Two effects keep `?q=` and the box in step. The Place form holds its own name and leaves `query` empty, so neither effect can clear it. This is the riskiest step.
- **An import cycle.** `LocationField` is in `features/auth`, and find-players must load before players. Loading the form late keeps it out of the cycle.
- **Download size.** Home has 0.5 KB left and Sign in 1 KB. The form loads late, and the check runs before the review.
- **The count.** The API gives no total, so no text may read as one while more players follow.
- **Two limits, one answer.** A 429 doesn't say which limit it is, so the text gives only the wait.

## Not done here

Search by distance, a map, sorting or filtering by rating, a place in Simple view, a region picked without a city, and places that Photon gives no region for (backend work).

## Proof

- Criteria 2 to 10: unit tests for `searchByPlace`, `PlacePlayers` and the strings, and component tests for the form.
- Criteria 1, 11, 12, 13, 16: `e2e/players-by-place.spec.ts`, and the existing `players-search`, `rankings`, `simple-find-player` and `invite-friend` specs, unchanged.
- Criterion 14: the settings tests. Criterion 15: `pnpm check:size`.
- Live drive on the mocks, at 320, 390 and 1280, in both themes: a city, the whole region, a name, Show more, none found, a 429, no connection, Back from a profile, a reload, and the keyboard only.
- Criterion 13, large text: the test in `e2e/large-text.spec.ts` was committed first, failing in both themes with "the form scrolls sideways: DIV.inline-flex w-fit max-w-full flex-wrap r | BUTTON.flex min-h-11 cursor-pointer items-cente", expected 0, received 93. With the pill fixed, the same test failed with "a long name scrolls sideways: H2.section-title", expected 0, received 1364, so the results' title wraps anywhere too.
- The test "wraps a label wider than the track inside its pill, with large text" in `segmented.svelte.test.ts` does not show the pill's defect. It passed before the fix, because it compares the pill with the track, and the track grew with the pill.
- Measured with the public Photon service on 2026-12-27: Austin gives the region "Texas" and London "England". Berlin, Tokyo and Singapore give none.

## Decisions

The maintainer approved this plan on 2026-12-28, with every recommendation in the [plan comment on #1000](https://github.com/openpickleball/frontend/issues/1000#issuecomment-8138126299):

1. **City suggestions come from Photon, as at sign-up.** The backend matches the exact spelling, and players' places came from that list. The Privacy Policy has to name this use first. The wording is [on #778](https://github.com/openpickleball/frontend/issues/778#issuecomment-8154972489), and the PR isn't merged until version 32 is live on openpb.org with it.
2. **The City field starts with the player's own city.** Nothing is sent until they press Search.
3. **The place stays out of the address.** It holds only `?by=place`. Back and Forward bring the results back from memory.
4. **Only a press on Search searches,** because an account has 100 of these searches a day.
5. **Profile visibility says it in one sentence** under City and region: "While you're in player search, other players can also find you by them." Players who turned that setting on did so before this search existed.

The build added four texts that the criteria don't have:

- "Find players in a city or a region." is the line above the form.
- "That search is not valid. Try another place or name." shows when the backend refuses the search itself.
- "The search by place didn't load." shows when the form's code can't load, with Try again.
- "Loading the search…" shows beside the spinner while that code loads.

Implementation notes, from the review of the build. The criteria stay as approved:

- **Criterion 8, the count.** The backend lists at most 200 players for a place, and says `has_more` false there. So once it has sent 200, the count keeps the form "First 200 players", because "200 players found" would read as a total. A place with exactly 200 players reads the same way.
- **Criterion 8, the line in view.** On a small phone the line under Search is behind the tab bar. So a press brings it clear of the bars, once for "Searching…" and again for the answer, which can take more lines. It scrolls the least it can, and not at all when the whole line shows. Focus stays where it is. An answer that was dropped, by a later search or because the player left, doesn't scroll, and neither do Show more, Back and Forward.
- **Criterion 7, the same search again.** While a search is out, a press for the very same place, Look in and name sends nothing, because each one counts toward the 100 a day. A different search still wins at once, and the same one can be sent again after its answer.
- **Criteria 3 and 12, the own place.** The form knows whether City still waits for the player's own place. A form left before that read answered, or after it failed, reads it again on Back. A City that the player emptied stays empty. When the own place comes in, it takes away an error from a press before it.
- **Criterion 12, one form for each entry.** Two history entries can both have `?by=place`, and SvelteKit then keeps the page as it goes from one to the other. So the page gives each Back or Forward a new form (`onNavigate` and a `{#key}`), and nothing of one search shows in the other: no city, name, players, or message under City. SvelteKit keeps what the old form held before `onNavigate` runs, and gives the other entry's value to the new form after. The page scrolls once the new form has its rows. A switch of "Search by" and the page's own change of the address keep the form.
