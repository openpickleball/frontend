# Plan: Let a player check their chance in a match (issue #804)

**Status:** done

Risk tier: Medium. Low, raised one tier for an interactive page that a unit test cannot fully exercise (player search, focus, 320px, both themes, large text), and one more for touching several files across a new feature, a route, the Insights page and the mocks. Below High: it only reads, the backend checks who may be asked about, and nothing is sent to anyone.

Domain skills:

- superpowers:test-driven-development: invoke.
- humanizer: invoke on every new player-facing string.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- dataviz: not applicable. The issue asks for one percentage, shown as text. There is no chart.
- frontend-design, impeccable: not applicable. The page is built from existing parts (`PlayerProfile`, `PlayerSlot`, `Section`, `PlayerRow`) and tokens, and adds no new visual language.
- context7: invoke only for a library API the repo does not already use.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this is an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request. On 2026-12-22 he answered, through the session that runs the backlog, that this gets one more fix and check and then a pull request on hold, after the third check in the running app found the hidden box. He has not reviewed the plan or the wording.

Merge hold: the pull request waits for a backend release with `get_match_prediction` in production, and for Privacy Policy version 26 (frontend#840) to be live on openpb.org.

## Background

- `GET /api/v1/me/match-prediction` (`get_match_prediction`, backend#261, ADR 0146) is merged and not released. Query: `format` (`singles` or `doubles`), `team` (your own code included) and `opponents`, each code repeated, and optional `scoring_type` (`side_out` only), `game_target` (default 11), `win_by` (default 2) and `best_of` (default 1).
- The answer (`MatchPredictionOut`): `win_percent` (whole, 1 to 99, null when a player has no rating in the format), `players` (your team then the opponents, each `{ code, side, rating }`, `rating` null when there is none, no names), `unrated` (codes), `provisional`, `demonstration`, `note`, and the game format it used.
- Errors: 422 for a wrong team size, a repeated player or a team without you, checked before any other player is read. One 404 for an unknown code or a player whose account is inactive or deleted, which never says which. 503 while ratings are recalculated after an engine change.
- `MATCH_PREDICTIONS_ENABLED` is off by default. While it is off, every request gets that same 404, before sign-in or any check of the input. So a 404 to a real question can't be told from "a player can't be found".
- `app/src/lib/api/schema/open.json` and the generated types already have the operation, the same as the backend's `main` (compared on 2026-12-21). No schema or generated file changes.
- `docs/insights/03-proposal.md` in the backend, "My Insights": "Win chance: What are our odds? One percentage, minimum a rating for all players", and hidden until there is a rating.

## Decisions

- **Own page, yours only:** `/players/[code]/insights/chance` (`ROUTES.playerInsightsChance`), named "Check your chance". Trail: Home › Insights › Check your chance. It is `PlayerProfile` with `detail` and the usual format picker, so Doubles or Singles is picked where it is on every Insights page and stays in `?format=`. The backend answers only about a match you are in, so another player's code, or your own with `?preview=1`, replaces the address with that player's Insights page, keeping the format and the preview. This works as `/players/[code]/matches` does.
- **The way in** is a section on your own Insights, "Your chance in a match", right after Rating history: one sentence and a "Check your chance" section link that keeps the format. It shows only when estimates are on and your rating history has a change in the picked format. It is not last on the page: Stats, How you play, When you play and Community follow.
- **Finding out whether estimates are on.** The app asks one question that is wrong on purpose: singles, with you on both sides. Backend ADR 0146 fixes the order of the checks, so a backend with estimates on answers 422 before it reads any other player or rating, and one with them off answers 404. 422 is on, 404 is off, and anything else is not known. A known answer is kept for the page load, calls that overlap share one question, and an unknown answer is asked again next time. The way in shows only for on. The page shows the form for on and for not known, and "Estimates aren't available yet." for off. Alternatives: a build flag, which needs a frontend release on the day the backend setting changes, or always showing the link, which leads to a page that does nothing while the setting is off.
- **A 404 to a real question** asks again whether estimates are on, past the kept answer. Off shows the not available state. Otherwise the page says that a player can't be found or their account isn't active, without saying who, since the backend doesn't.
- **Asking is a press**, never automatic, so typing sends no predictions. Changing a player or the format drops the answer, a late one too: an estimate never shows beside players it isn't about. A press with the pointer leaves focus in the box until the press has checked every box, because a box that loses focus shows its error and moves the button away. Then focus goes to the button, or to the first box that is wrong, which the page scrolls clear of the top bar and the tab bar with its message, and with its team's name when it fits.
- **Game format is the API's default:** one game to 11, win by 2, side-out scoring. The page says so from the values in the answer. The issue asks only for the players. Best of 3 and games to 15 or 21 can follow.
- **Nothing is kept.** The players picked are not in the address or the browser's storage, and the answer lives in the page's memory only. So the Privacy Policy's storage list doesn't change.
- **Our words instead of the API's `note`.** The note says "odds" and "provisional between replays". The issue rules out betting language and app copy is plain, so the app says the same facts itself: it is an estimate from demonstration ratings, not a promise, it can change when ratings do, and for singles, it hasn't been checked on singles matches. No copy uses "odds", "bet", "favorite" or "underdog".
- **No math.** `win_percent`, each rating and each reliability level show as sent. No other team's chance is worked out (no "100 minus").
- **Reuse:** `PlayerSlot` is exported from `record-match` for picking a player by name or OPEN code. `RecordForm` drives the slots, as Simple view's record form does, with no draft store, queue or submit, so nothing is kept. `PlayerRow` shows each player, with a new optional `note` line for "No Doubles rating yet". The new code is in `src/lib/features/match-chance/`.
- **Simple view** gets no version: it has no Insights. The page still has to fit when opened in the Simple layout.

## Copy

Final wording goes through the humanizer skill and `app/AGENTS.md`. Departures are recorded here:

- Added, because the plan had no words for them: "Checking if estimates are available…" while the page finds out whether estimates are on, and "This player is already in the match." when a partner kept from doubles is picked again after a change of format.
- The tab title is "Check your chance · {name} · OPEN Pickleball", as on the other Insights pages.

- Way in: title "Your chance in a match", text "Pick who's playing to see an estimate of your team's chance to win.", link "Check your chance".
- Form: section title "Who's playing?", groups "Your team" (you, shown as in the record form, then "Your partner: name or OPEN code") and "Opponents", button "Check your chance".
- An empty slot on press: "Pick your partner.", "Pick your first opponent.", "Pick your second opponent.", or "Pick your opponent." for singles.
- Loading: "Working out the estimate…".
- Full: section title "Your estimated chance" with the Demonstration badge, a large "62%", then "Your team has an estimated 62% chance to win." (singles: "You have an estimated 62% chance to win."), then "For one game to 11, win by 2, with side-out scoring.", then the note above, then the players under group labels "Your team" and "Opponents", each with their rating and `ReliabilityMeter`.
- Sparse (a player with no rating): title "No estimate yet", and "Ada Finch has no Doubles rating yet. An estimate needs a rating for every player." ("You have" for you, and names joined with "and" for several), then the same players. A player with no rating has the line "No Doubles rating yet". The badge shows only when a rating shows.
- Errors, in an `Alert`: 404 "We can't estimate this match. One of the players can't be found, or their account isn't active. Check who you picked.", 503 "Estimates aren't available right now. Try again later.", 429 with the wait, no connection, held by the agreements or two-factor, and anything else in the app's shared words for that error.

## Acceptance criteria

1. On your own page you pick a partner and two opponents (one opponent for singles), by name or OPEN code, and one press shows one percentage, as the backend sent it, with each player's rating and reliability level as sent.
2. The answer is called an estimate wherever it shows, and carries exactly one Demonstration badge. No betting language.
3. A player with no rating in the format, you included, gives a clear message that names them, and no percentage.
4. Loading, empty, sparse, full and error states each have a test.
5. With estimates off (every request a 404), your Insights shows no way in, and the page says estimates aren't available yet. No error shows.
6. Another player's page and the preview never show the way in or the form, and never ask the backend.
7. An answer never shows beside other players or another format than it was asked for.
8. It works in both themes, at 320, 375 and 1280 pixels, at 200% text from 320 pixels, by keyboard, and with a screen reader (the answer is announced, focus is never lost, axe finds nothing).
9. The picked players are never in the address, storage or logs.
10. The mock follows the backend's order of checks, with made-up players only, and never works out a rating or a chance.

## Files that change

- `app/src/lib/features/match-chance/` (new):
  - `services.ts`: `fetchMatchChance({ format, team, opponents })` with `unwrap`, mapping to a plain `MatchChance` type, and `createChanceAvailability()`, which makes `chanceAvailable(own, { fresh })` answering `'on' | 'off' | 'unknown'` and never throws.
  - `match-chance.svelte.ts`: `ChanceCheck`, the state of one question (idle, checking, ready, failed, off). It drops late answers.
  - `copy.ts`: every string and the sentence builders.
  - `match-chance.svelte`: the form and the answer. `chance-link.svelte`: the way in.
  - `index.ts`, with the feature's doc comment, and tests beside each file. The state class is tested in `match-chance.test.ts` (node) and the component in `match-chance.svelte.test.ts` (browser).
- `app/src/lib/features/record-match/index.ts`: export `PlayerSlot`.
- `app/src/lib/ui/app-shell/nav.ts`, with its test: the page marks Home as current, like your other Insights pages.
- `app/src/lib/features/players/player-row.svelte`: optional `note`, with its test and `player-row-fixture.test.svelte`.
- `app/src/lib/domain/routes.ts`: `playerInsightsChance`.
- `app/src/routes/players/[code]/insights/chance/+page.svelte` and `+page.ts` (new). `app/src/routes/routes.test.ts`: its title.
- `app/src/routes/players/[code]/insights/+page.svelte`: the way in, in the `history` snippet after `PlayerRatingHistory`, only while `owner.yours`.
- `app/src/lib/mocks/handlers/match-prediction.ts` (new, with a test), its line in `handlers/index.ts`, and an optional `predictionsOff` in `MockState` (`mocks/store.ts`). The handler for estimates that are off comes before the handlers with the sign-in gates, because the backend answers that 404 first.
- `app/e2e/match-chance.spec.ts` and `match-chance-refusal.spec.ts` (new; the second is for a refusal that ended behind the tab bar, found in the live drive), `match-chance-asks-once.spec.ts` (new, with `overlapping-questions.test.ts` beside `services.ts`, for Insights asking twice, found in review), `match-chance-press.spec.ts` (new, for a press by mouse or touch that was lost while a box still had text, found in review), `match-chance-wrong-box.spec.ts` (new, for a refused press that went to a box behind the top bar on a short phone, found in the running app), `match-chance-clear-of-top-bar.spec.ts` (new, for the same defect), one row in `PAGES` in `large-text.spec.ts`, and one step in `breadcrumbs.spec.ts`.
- `app/AGENTS.md`: a bullet of its own after the Compare bullet, and the new page in the bullets on Demonstration labels, breadcrumbs and Insights.

PR #842 (#790), and #788, #789, #794, #795 and #805, merged while this was open, and main is merged into this branch. Main's versions of `section-link.svelte` and `player-slot.svelte` are kept whole, with their own fix for 200% text, so this change no longer touches either. The page gives the slots the `@container` that main's version needs. The order on your own Insights is Where you stand, Rating history, Your chance in a match, Stats, How you play, When you play, Community.

## Order of work

1. Mock handler and its test, against the backend's order: off is a 404 before sign-in, then sign-in and the existing gates, malformed codes 404, then 422 (`team_size`, `duplicate_player`, `invalid`, on `query.team` or `query.opponents`), an unlisted player 404, a player with no rating a null percent, otherwise a fixed made-up 62. Read the ratings with the store's own lookup.
2. Service and availability, with tests.
3. `ChanceCheck` and copy, with tests.
4. The component and the way in, with tests for every state.
5. The route, the redirect, and the Insights section.
6. e2e, large text, breadcrumbs, `app/AGENTS.md`.

## Risks

- **The availability question depends on the backend's order of checks.** ADR 0146 decides that order and the backend tests it. If it changed, the answer would be "not known" or "off", so the way in would hide. It could never show another player's data.
- **It leaves a 422 in the browser's network log** once per page load, and again after a question that gets a 404 while estimates are on. It is harmless, and a code comment says why.
- **The way in can appear a moment after the page.** It moves Stats down once. The availability question starts as soon as the app knows the page is yours.
- **Import order.** `find-players`, `record-match` and `players` import each other, and `load-order.test.ts` guards it. Nothing in those three may import `match-chance`.
- **`RecordForm` keeps a partner and a second opponent when the format changes to singles.** Only the slots in use may be sent.
- **Late answers**, after a format change, a removed player, leaving the page or a sign out, must do nothing.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 3, 4 | `match-chance.svelte.test.ts`: each state, doubles and singles. `services.test.ts`: the query and mapping. e2e picks real mock players by name and by code |
| 2 | Component tests: "estimate" in the text, one badge. `copy.test.ts`: no betting words in any string |
| 5 | `services.test.ts` (422 on, 404 off, other unknown and asked again). Component and e2e tests with `predictionsOff` |
| 6 | e2e: another player and `?preview=1` redirect, with no request to `match-prediction` |
| 7 | `match-chance.test.ts` for the state class: a late answer after a change is dropped |
| 8 | e2e at 320, 375 and 1280 in both themes with axe and a keyboard-only run, and `large-text.spec.ts`. Live drive |
| 9 | e2e: the address and both storages hold no picked code after an answer |
| 10 | `match-prediction.test.ts` in the mocks |

The live drive must show, on the mock dev server: a doubles and a singles answer, a player with no rating, the 404 text for a code no player has, estimates off, the way in from Insights and back by the trail, by keyboard, in both themes, at 320, 375 and 1280.

No planned test asserts that two inputs behave alike on the default branch. The phrases the copy test forbids are checked only in this feature's own new strings.

There are two specs for the box behind the top bar because the first, `match-chance-wrong-box.spec.ts`, has a mistake. It reads the hidden side nav's header, so it takes the top bar's edge to be 0 instead of 64. The workflow doesn't let a run change a test that already caught its defect without approval, so the first one stays as it was. It catches the defect that was found, but not a box partly behind the bar, or a message or a team's name behind it. `match-chance-clear-of-top-bar.spec.ts` measures from the header that is drawn.

`E2E_PORT=4186 pnpm e2e clear-of-top-bar` with `match-chance.svelte` from before the fix (e171052b), then with the fix, on 2026-12-22. Each line of the first run names what was behind a bar:

```
without the fix: 8 failed
  an empty partner box, by tap and by Enter: control, message, team
  an empty second opponent box, by tap and by Enter: team
  a repeated player, by tap and by Enter: team
  a box that has focus already, at 100% text: control, message, team
  a box that has focus already, at 200% text: control, message
with the fix: 80 passed (--repeat-each=10, beside 12 busy processes)
```

Baseline: `pnpm test` on `origin/main` at 41a78638, Node 26.13.1: 914 files, 8435 tests passed.
