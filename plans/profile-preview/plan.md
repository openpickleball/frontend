# Preview your profile as other players see it (issue #467, with #638)

**Status:** done

Risk tier: High. It changes what existing pages show, depends on reads that finish in any order, needs a browser to prove, and touches many files.

Domain skills: none apply beyond the repo's own rules (no Django, payments or email work). `app/AGENTS.md` ("Reuse before you build") decides the design.

## Goal

A player can check what their privacy settings show. "See how others see your profile" opens a page built from the backend's own preview (`view_as=signed_in`, backend ADR 0098), so it shows exactly what another signed-in player gets. The app copies no visibility rule.

## What is wrong today

`/players/{your code}` says "This is your profile as other players see it." (#621), but no read passes `view_as`, so it shows the owner's view: 28 matches for the mock player Tamsin, where another player gets 19. Its Insights link opens the owner's Insights.

## Acceptance criteria

1. Your own `/players/{code}` is always the preview. Its profile, ratings, stats and match reads, Show more included, send `view_as=signed_in`. The callout stays as it is, with one more sentence about Compare.
2. `/players/{code}/insights`, `/insights/history` and `/insights/partners` are the preview when the address has `?preview=1` and the code is yours. Every player read they make (profile, ratings, rating history with each page of it, stats, partners) sends `view_as=signed_in`. They show the same callout.
3. Without `?preview=1`, your Insights pages stay your own view, and so does Home. They never send `view_as`.
4. `?preview=1` on another player's code does nothing: no read sends `view_as`, no callout shows, and links on the page drop it.
5. Links inside the preview stay in it: Insights, All changes, Partner stats, each breadcrumb step, and each format pick. The ways out are the callout's links (Home, Profile visibility), the Players step, the nav, and a partner's own profile.
6. The preview never shows owner data, and Home and your own Insights never show preview data, going either way with in-app navigation, Back and Forward, with slow reads too.
7. On a page that may be the preview (the profile, and the Insights pages with `?preview=1`), while the app does not know whose page it is, the page shows its loading state and reads nothing for it. If your own player can't be read, the app asks the backend with one `view_as` profile read: an answer means the page is yours, and a 404 or a 422 `not_own_player` means it is not. Any other failure shows "This player didn't load." with Try again, which asks again. It never falls back to the owner's view.
8. A preview read that loads, fails or is refused keeps the callout. Try again reads the preview again.
9. In the preview no match, chart point or rating change links to a match page, and the text speaks about the player by name, as for another player.
10. The nav marks Players, not Home, on the preview's Insights pages.
11. The mocks answer `view_as` as the backend does on all seven reads (below).
12. (#638) Every test in `e2e/breadcrumbs.spec.ts` passes with each `GET /api/v1/players/{code}` held back 600 ms, and with `--repeat-each=5` without the delay, with every assertion as strict as before, no fixed wait and no longer timeout.

## Design

- **One address for the profile, one parameter for the rest.** The profile at your own code has no other use (Home is your view), so it needs no parameter, and every link to it is right. Insights at your own code is the page Home opens, so the preview needs `?preview=1` there.
- **`PREVIEW_PARAM = 'preview'`**, on only for the value `1`. A helper in `features/players/preview.ts` reads it from a URL and adds it to a query string (with `?format=`), so no page builds the string by hand.
- **Services.** The app's fetchers for six of the seven reads (`fetchPlayerProfile`, `fetchRatings`, `fetchRatingHistory`, `fetchPlayerStats`, `fetchPartnerStats`, `listPlayerMatches`) take an optional `viewAs?: 'signed_in'` (the generated type) next to `api`, sent as `query.view_as`. Left out, the request is the same as today. `fetchHeadToHead` is not changed: see below.
- **Whose page it is.** One small rune class, used by the profile and the three Insights pages in place of the four copies of the `mine` effect: given the page's code, it says `loading`, `ready` with `own: boolean` and your code, or `failed` with `retry()`. It uses `myCode.code` when known, else `fetchMyPlayer` (never creates a player), else the one `view_as` read of criterion 7. A code compares through `parsePlayerCode`, so any case or form matches. When `myCode` resets (another account), it starts again.
- **`preview`** is `own` on the profile, and `own && ?preview=1` on the Insights pages. Each view the page builds reads it when it fetches.
- **`PlayerProfile`** takes `preview` and the page's identity state, as one `owner` prop (see Decisions). It loads again when the code or `preview` changes, and loads nothing while the identity is needed and not known. Until then it draws its loading state even if it has an older answer, so one view's data never shows under the other. The Insights pages without `?preview=1` don't wait: they load at once, as today.
- **`PreviewNote`** (`features/players/`): the callout moved out of the route, with the same text, links and `data-testid="own-profile-note"`. On the profile only, it adds: "Other players also see Compare with you, which shows them their own record against you."
- **`addressPick`** keeps `preview=1` in the address by the rule links follow (`PageOwner.query`): while it is not known whose page it is, and on your own page, through a load, a reload and a format change. Once the page is known to be another player's, it replaces the address without it, with no new history entry. It never does so while the player is on the way to another page, since that would cancel their navigation.
- **Nav.** The root layout passes no own code to the shell on an address with `?preview=1`, so `isCurrent` treats the page as any player's. `nav.ts` changes only in its comments.

### Head-to-head

Compare is always your own record with someone else, read from your side, and either of the two players always sees it whatever the settings (backend ADR 0078). The app has no page where a third player sees a record between two others, which is the only view `view_as` answers there. With your own code twice the backend answers zero matches. So the preview has no Compare page and no Compare button, your own compare address keeps going to your Insights, and the callout says what others get. The mocks still model `view_as` on that read.

### Mocks, after backend `apps/players/preview.py` and its tests

In order: 401 signed out; 404 for a malformed code; 422 on `query.view_as` for any value but `signed_in`, the empty one too (code `invalid_choice`, as the mocks' other bad choices); 422 `not_own_player` with "You can only preview your own player." for any well-formed code that is not the caller's, an unknown one and a caller with no player included; else the read's own code with a stand-in viewer: an active account that owns no player, played no match and belongs to no organizer. The stand-in is never in the saved state, and no rule is written a second time. Paging still applies. Check the generated schema test (`schema-drift.test.ts`) for the parameter.

## Files that change

- `app/e2e/breadcrumbs.spec.ts` (#638)
- `app/src/lib/mocks/`: `validation.ts`, `store.ts`, `handlers/open.ts`, `handlers/player-stats.ts`, `fixtures.ts` (two made-up players with more than 20 matches), a new `preview.test.ts`, `schema-drift.test.ts`
- `app/src/lib/features/players/`: `services.ts`, `preview.ts`, the identity class, `preview-note.svelte`, `player-profile.svelte`, `player-profile.svelte.ts` (a comment), `index.ts`, and tests
- `app/src/lib/features/matches/services.ts` and its test
- `app/src/routes/players/[code]/`: `+page.svelte`, `insights/+page.svelte`, `insights/+page.ts`, `insights/history/`, `insights/partners/`, `insights/address-pick.svelte.ts`
- `app/src/routes/+layout.svelte`, and comments in `app/src/lib/ui/app-shell/nav.ts`
- `app/e2e/profile-preview.spec.ts` (new), `app/e2e/players.spec.ts` (two tests, below)
- `app/AGENTS.md`, this plan

## Order of work

1. #638, alone in its own commits. Reproduce it red with the 600 ms delay, then make the checks retry: `steps()` becomes a retrying comparison, and `walkUp()` and the 320px tests wait until no step of the trail is a placeholder. This comes first because waiting for your code makes the name arrive later.
2. The mocks, with `preview.test.ts` first.
3. The services.
4. The identity class, `PlayerProfile`, `PreviewNote`, the four pages, `addressPick` and the layout.
5. The e2e spec, the two changed tests and the docs.

## Existing tests that change

The maintainer's run coordinator approved both on 2026-12-13. They asserted owner-only data on the page whose callout says it is what others see. Only these assertions change:

- "shows more of your own matches by keyboard, every status included": now exactly 19 matches, every row confirmed, no Show more. Its Show more checks (20 rows first, "Showing 20 of N", Enter loads the rest, focus on row index 20, the button gone) move to an e2e test on a made-up player with more than 20 confirmed matches. That player and their opponent are new, play only each other, and stay out of search and rankings, so no other test's numbers change. "Every status" for the owner must be asserted on Matches: confirm it, or add it there.
- "shows your own profile, with your city and ratings": the Insights link is exactly `/players/{tamsin}/insights?preview=1`.

The callout test stays as it is and must pass.

## Risks

- Riskiest: owner data under the preview's callout, when only `?preview=1` changes and the page component stays. Tested with slow reads, both ways, with Back and Forward.
- A direct load of any player's profile now waits for your code before it reads the profile. In-app navigation already knows the code, so only a first load is slower, by one small read.
- `addressPick` compares whole query strings. A wrong comparison could loop or drop the parameter. Tested by picking formats in the preview and reloading.
- Not done: a list of what each setting hides, a signed-out preview (signed-out visitors see none of these reads), and any new link to the preview besides the one on Profile visibility.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 2, 3, 4 | e2e that records every `/api/v1/players/{code}` request on each page and checks `view_as` on all or on none; unit tests of each fetcher's query |
| 5 | e2e that walks every link and breadcrumb, and a format pick with a reload |
| 6 | e2e with stats and city set to private: Home, preview, Home, owner Insights, preview Insights, with Back and Forward and delayed reads |
| 7, 8 | unit tests of the identity class; component tests of `PlayerProfile`; e2e with `me/player` failing, and with a preview read failing |
| 9, 10 | e2e on the three Insights pages |
| 11 | `preview.test.ts`: for each read and several settings, the preview equals what another account gets, and differs from the owner's answer for some setting; each refusal |
| 12 | the spec with the delay, then with `--repeat-each=5` |

The live drive covers the preview at 320px and from `lg`, in both themes and by keyboard, with loading, empty and error states, and every in-app link to your own code (search, rankings, partner rows, the scoreboard's names).

Run on 2026-12-13: the breadcrumbs spec passes with the 600 ms delay (13 tests) and with `--repeat-each=5` (65), and every check that CI runs passes. The live drive ran at 320px and 1280px in both themes. At 320px the loading spinner sat behind the tab bar under the callout. That is now corrected. The mock rankings do not list Tamsin, so for that link the script put her code on the first row's answer.

Measured on the default branch (ea9f4145), with a throwaway test on `createMockStore()`, for Tamsin's code as the owner and as `organizer@example.com`:

- matches: 28 and 19
- rating history rows that name a match: 8 of 13 and 2 of 13
- stats: four formats and two
- `matches_played` and `last_played` on the doubles category ratings: sent and null
- profile: the same, because all her settings are `signed_in`, so the privacy tests must change a setting first

## Decisions

- 2026-12-13: the design above, with the profile always the preview and `?preview=1` on the Insights pages.
- 2026-12-13: `PlayerProfile` takes one `owner` prop (a `PageOwner`) instead of `preview` and the identity state as two props, because the second decides the first and both come from the same object. The page passes it nothing it could contradict.
- 2026-12-13: `PageOwner` sends the one `view_as` question only on a page that may be the preview. Your Insights without `?preview=1` must never send `view_as` (criterion 3), so there a failed `me/player` read leaves the page unmarked as yours, as before.
- 2026-12-13: while it is not known whose page it is, links keep `preview=1`. They drop it once the page is known to be another player's.
- 2026-12-13: with private stats, the profile shows others no Insights link (the rule of frontend#550 needs the stats), so the preview shows none either. The e2e opens the address instead.
- 2026-12-13: the owner's every-status list was already asserted on Matches, in `e2e/matches.spec.ts` ("lists each match under the one pill its tag belongs to, and every match once"), so that file does not change.
