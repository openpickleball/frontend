# Plan: Show and share a season recap (issue #807)

**Status:** active

Risk tier: High. Low, raised for a page and drawn pictures that a unit test cannot fully exercise, and again for more than a few files. No auth, stored data or request that changes anything.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- dataviz: not applicable. The recap is plain figures, with no chart.
- frontend-design, impeccable: not applicable. The page reuses the app's tiles, sections and share card.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable. Nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: backend release. `get_my_season_recap` is on the backend's `main` (backend#770) but not in a release. Don't merge until a release with it is live in production.

## Background

- `GET /api/v1/me/insights/recap?year=` answers with one calendar year of the signed-in player's own matches, by the date played. The app's schema snapshot does not have it yet.
- `state` is `empty`, `sparse` (under 5 matches: counts only, no ratings) or `ready`, with `minimum` and `needed`. `partner` is null with no doubles. `ratings` has up to one item each for singles and doubles, and a format can be missing for good.
- OPEN sends no difference between the two ratings (backend ADR 0101). The app must not work one out (hard rule 2).
- Share cards are `ShareCard` objects in `app/src/lib/features/players/share-card.ts`, all shown by `share-card-dialog.svelte` (frontend#797, #805). "Check your chance" (`/players/[code]/insights/chance`) is the pattern for a page under Insights that is yours only.

## Decisions

- **Address:** `/players/[code]/insights/recap?year=2026`, `ROUTES.playerInsightsRecap`. Yours only, built as `chance/+page.svelte` is: `pageOwner`, `PlayerProfile` with `detail`, trail Home > Insights > Season recap, the page name "Season recap". Another player's page and your own preview replace the address with that player's Insights, keeping `?format=`, and ask the backend nothing about a recap.
- **No format picker.** The backend counts singles and doubles together. `?format=` is only carried back to Insights in the trail.
- **Year switcher:** a `Segmented` ("Year", label hidden) with this year and last year, by the device's calendar, this year first. `?year=` holds the pick, replaced in the address with no new history entry. Anything but those two years shows this year. OPEN is too new for older years, and the API does not say which years have matches.
- **The way in** is a "Season recap" section on your own Insights, after When you play and before Community. It shows only when this year's recap is `ready`, or else last year's, and links to that year. It says "Your 2026 so far, in numbers." (or "Your 2025, in numbers."), and its link is "See your recap". Not offered otherwise, as the backend's Insights plan says. While the read is out, or after it fails, nothing shows. At most two reads.
- **Every state is on the page**, because the address can be opened with any amount of play.
- **Choosing cards:** each card has its own Share button, which opens the one share dialog. Nothing is selected or shared by default. That is the opt-in for each card, and it adds no second dialog.
- **Under 18, or a birth not known:** the page shows, with no Share button (`canShareCard`). The backend's comment on the issue says only the share cards wait for 18.
- **The page's figures** come from one helper that also makes the cards, so a tile and its picture can't differ:

  | Tile | Figure | Caption on the page | Left out when | Card offered |
  | --- | --- | --- | --- | --- |
  | Matches | 23 | matches played | never | always |
  | Days | 18 | days played | never | always |
  | Best run | 5 | wins in your best run | no win | from 3 wins (`STREAK_CARD_MINIMUM`) |
  | Close games | 5 of 8 | close games won | no close game | from 5 close games |
  | Partner | 12 of 20 | doubles matches with your most frequent partner | `partner` is null | always |

  A count of 1 takes the singular, by the total in "1 of 1". With one doubles match in the year, the partner card's text is "I played my 1 doubles match on OPEN in {Year} with my most frequent partner." The two minimums are those of the same cards on Insights, so one card has one rule. The recap sends no state for close games, so the app compares a count (`CLOSE_GAMES_CARD_MINIMUM = 5`, the backend's own minimum on the summary).
- **Card words.** `{Year}` is "2026 so far" for this year and "2025" for last year. Nothing on a card, in its text or in its file name names another player.

  | Card | Button and dialog | Kicker | Figure and caption | Share text | File |
  | --- | --- | --- | --- | --- | --- |
  | Matches | Share your matches played | {Year} | 23, matches played | I played 23 matches on OPEN in {Year}. | open-2026-matches-played.png |
  | Days | Share your days played | {Year} | 18, days played | My matches on OPEN in {Year} were on 18 days. | open-2026-days-played.png |
  | Best run | Share your best run | Best run · {Year} | 5, wins in a row | My best run on OPEN in {Year} is 5 wins in a row. | open-2026-best-run.png |
  | Close games | Share your close games | {Year} | 5 of 8, close games won | I won 5 of 8 close games on OPEN in {Year}. | open-2026-close-games.png |
  | Partner | Share your partner matches | {Year} | 12 of 20, doubles matches with your most frequent partner | I played 12 of my 20 doubles matches on OPEN in {Year} with my most frequent partner. | open-2026-partner-matches.png |

- **Long captions wrap** to a second line on the picture. Today's captions stay on one line in the same place, so today's pictures do not change.
- **Rating tile and card**, one per format sent, Doubles first: the two ratings side by side, each with its own label, two decimals and its own reliability ring and level. Labels: "Before 2026" (or "First in 2026" when `first_rated`) and "Latest in 2026". With `before` null there is only "Latest in 2026". No difference, arrow, sign, color or word such as "up" anywhere. The card has the format as its kicker, both numbers in one size, and the "Demonstration rating" pill. Title "Share your Doubles rating in 2026", file `open-2026-doubles-rating.png`, text "My Doubles rating on OPEN in {Year}. It is a demonstration rating."
- **Sections when ready:** "Your 2026 so far" (or "Your 2025"), with the figures and one note: "Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. A close game is one won by 1 or 2 points." Then "Your ratings in 2026" with one `DemonstrationBadge`. That section is left out, with no text about why, when no rating was sent.
- **Empty and sparse** (`ChartUnlock`), using `minimum` and `needed` as sent:
  - This year, empty: "You have no matches that count in 2026 yet." "Your recap shows here after 5 matches." with Record a match.
  - This year, sparse: "OPEN has 3 matches for your 2026 recap so far." "Play 2 more to see it." with Record a match.
  - Last year: "You have no matches that count in 2025." or "OPEN has 3 matches for your 2025 recap." then "A recap needs 5 matches." with no button.
- **Never "matches that count" for the matches in a recap.** The backend's `counted()` also takes a player's own report that an organizer or an app confirmed, which is not rated until a player on each team confirms it. The empty text keeps "no matches that count", which is true.
- **A failed read of your player** shows `AccountError`, as Matches does, so only a network failure says to check the connection (frontend#867). `chance/+page.svelte`, which this page was copied from, had the same fault, so it is fixed the same way here.
- **Copy:** plain, no praise, no streak nudges. The page never calls a rating an OPEN rating.
- **Simple view:** the page opens inside the Simple layout as Insights does. No Simple version, as the Insights plan decided.
- No cookie or storage name is added.

## Acceptance criteria

1. Your own recap page shows the figures and ratings as sent for the year in the address, and the year switcher changes both the page and the address.
2. The player chooses which cards to share: each card has its own Share button, opening the existing dialog with that card's exact picture, name off.
3. The partner card says "your most frequent partner". No card, share text, file name or page text names another player.
4. Loading, empty, sparse, full and error states each have a test. The error has Try again and says offline apart from a fault on our side, and focus stays in the section after a retry. An answer for another year or account, or one that lands after leaving, is dropped.
5. No Share button before 18 or when the birth is not known, with a test at the boundary.
6. Both ratings show with their own reliability level and one Demonstration label for the section, and the pill on the picture. No difference between them is worked out or shown.
7. A missing format, no ratings at all, `before` null, no partner, no close game and no win each leave their part out cleanly.
8. The way in shows on your own Insights only when a recap is ready, never on another player's page or the preview, and neither page asks for a recap there.
9. Works in both themes at 320, 375 and 1280px, with no sideways scroll, nor at 200% text at 320 and 390px, by keyboard and with a screen reader (axe finds nothing, each button and picture has a name).
10. The mock answers by the backend's rules: 401, 422 for a missing or out-of-range year, the counted matches of the year, states, `no-store`.
11. `pnpm api:gen` leaves no diff. The rating, close games and best run pictures from before do not change.
12. `app/AGENTS.md` describes the page. The full gate passes.

## Files that change

- `app/src/lib/api/schema/open.json` and `app/src/lib/api/generated/open.d.ts`: refreshed from the backend's `main`. It also brings two description changes about Event end dates, with no change in types.
- `app/src/lib/domain/routes.ts`: `playerInsightsRecap`.
- `app/src/lib/features/players/types.ts`, `services.ts`, `index.ts`: `SeasonRecap`, `fetchMySeasonRecap(year)`, exports.
- `app/src/lib/features/players/own-page.ts`, with its test in `player-profile-own.svelte.test.ts`: "Your season recap didn't load." when your profile fails on this page (frontend#867).
- New `app/src/lib/features/players/season-recap.ts`: pure helpers for years, words, tiles and cards. New `season-recap-view.svelte.ts` (`load(player, year)`, `retry`, `cancel`, on the pattern of `ActivityView`) and the lookup for the way in. New `season-recap.svelte` and `season-recap-link.svelte`. Tests beside each.
- `app/src/lib/features/players/share-card.ts`: the recap rating spec and its drawing, wrapped captions, `CLOSE_GAMES_CARD_MINIMUM`.
- New `app/src/routes/players/[code]/insights/recap/+page.svelte` and `+page.ts`. `insights/+page.svelte`: the way in. `insights/chance/+page.svelte`: the failure text of a failed read of your player, the fault this page copied from it. `page-failed-read.svelte.test.ts` beside both.
- `app/src/lib/ui/app-shell/nav.ts`: Home is current on your own recap page.
- New `app/src/lib/mocks/handlers/season-recap.ts`, sharing the counting helpers in `insights-summary.ts`, registered in `handlers/index.ts`.
- New `app/src/lib/features/players/season-recap-testing.ts`, made-up recaps for the tests, and `season-recap-words.svelte.test.ts`. `share-card-dialog.svelte.test.ts`, `app-shell.test.ts` and `routes.test.ts`: the new cards and page.
- New `app/e2e/season-recap.spec.ts`. `insights.spec.ts` and `match-chance.spec.ts`: the order of the sections on Insights, with the clock fixed in 2026. `breadcrumbs.spec.ts`, `large-text.spec.ts` and `a11y.test.ts`: the new page.
- `app/AGENTS.md`: a Season recap bullet, and the Large text, Two ways to narrow, Demonstration, Share card, Breadcrumbs and Insights bullets. The Large text bullet also gets "Check your chance" back after "Insights": its test checks that page, and a merge lost it from the list.
- This plan.

## Order of work

1. Schema and generated types from the backend's `openapi/openapi.json` on `main`.
2. Mock handler and service, each test first. The mock places a rating history row by `recorded_at`, because its fixtures have no `last_played`, and checks only a live update's own match against the matches that count, because they have no number of matches either. A newest row of kind `removed` leaves the format out.
3. The helpers and the view.
4. The pictures: wrapped captions, then the two-rating card. Prove that the existing cards' pictures do not change.
5. The component state by state, the route, the way in, nav.
6. e2e, `app/AGENTS.md`, the full gate, the live drive.

## Risks

- Riskiest: `drawCard` is shared by three live cards. Compare their pixels before and after.
- The caption "doubles matches with your most frequent partner" and "First in 2026" must fit the picture's 920px, in the real fonts.
- A retry or a year switch while a read is out: the newest pick wins.
- Fixture matches are in 2026. Every test that depends on "this year" fixes the clock, or it fails in 2027.
- Insights gets one or two more reads. e2e that counts reads or lists headings may need the new section, and nothing else about those tests changes.
- Before the backend release the page shows its error and the way in stays hidden. The merge hold covers the page.
- Not chosen: sharing several pictures at once. Many share sheets and apps take one, and it needs a second dialog.

## Proof

- 1, 4, 6, 7: component and helper tests, plus the view's tests for late answers.
- 2, 3, 5: card spec tests, component tests with and without a sharer, `canShareCard`'s own tests, and an e2e test that saves and shares a picture.
- 8: e2e that records requests on your own Insights, another player's and the preview.
- 9: e2e at the three widths in both themes with axe, and large text.
- 10: handler tests. 11: `api:gen` and a pixel check. 12: the gate.
- Live drive on the mock dev server: every state, both themes, the three widths, keyboard, year switch, share dialog for each card, offline then Try again, another player's page, the preview, a player under 18, Simple view.
- Measured on `origin/main` (927d793f): `grep -rni "recap" app/src app/e2e` finds nothing but `scoreCap`, so each "absent" test sits beside a "present" one that differs in one condition. Unit tests: 976 files, 9055 tests, all passing.
