# Plan: Show how a score would move a rating (issue #806)

**Status:** done. Approved on 2026-12-26 with option 2a, as recorded on issue #806. The session that runs the backlog passed the answer on.

Risk tier: High. No forced trigger applies. It starts at Low, and goes up for a form whose focus and layout a unit test cannot fully exercise, for moving markup out of the record form, and for more than a few files. It only reads, and changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on the new strings. A changed string is changed here too.
- context7: only for a library API the repo does not already use.
- dataviz: not applicable, one number shown as text, no chart.
- frontend-design, impeccable: not applicable, built from existing parts and tokens.
- Django, allauth, Celery, ninja, Expo, React, payment and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/me/rating-simulation` (`get_rating_simulation`, openpickleball/backend#736 and #853, ADR 0160, message changed in #856) is on backend `main` (1d83a1f0) and not in v0.2.0, the latest release. Production answers 404. It is off there until match predictions are on and a published Privacy Policy describes it. The app's schema snapshot does not have it.
- Query: the prediction's (`format`, `team` with your own code, `opponents`, `scoring_type` side-out only, `game_target`, `win_by`, `best_of`) plus the required `match_type` (`tournament`, `league`, `rec_verified`, `self_reported`) and `games` (`11-7`, your team first, repeated). No score cap.
- Answer: `outcome` (`estimated`, `unrated`, `repeat_limit`, `not_counted`), `change` (yours only, not rounded, null unless `estimated`), `explanation`, `unrated`, `provisional`, `demonstration`, `note`, and the question without the teams.
- Order of the backend's checks: off is a 404 before everything, then sign-in, then the throttle (10 a minute, 100 a day, each request counts), then a wrong team 422 (`query.team`), then a wrong score 422 (`query.games.0`), then one 404 for a player who can't be shown, then the ratings, then 503. The 503 also means that another score, by anyone, is being tried at that moment.
- A win can lower a rating, and a loss can raise one. Only the first has an `explanation`.
- The page is Check your chance (`features/match-chance/`, `plans/match-chance/`). Its `RecordForm` already holds `games`, `gameTarget` and `winBy` with the record form's rules, unused there.

## Decisions

Approved with the plan, except two that the review added later: that a refusal goes with its question, and that an answer belongs to the account too.

- **Where:** on Check your chance, under your team's estimated chance, only once that shows a percentage. So the players are already picked and checked, and every one has a rating. Two sections: "Try a score" (the form) and, after a press, "Your estimated change". Even teams stays last.
- **Nothing shows when it is off.** When the first percentage shows, the app asks one question that is wrong on purpose (you on both sides), as Check your chance does for predictions: 422 is on, 404 is off, anything else is not known. Off shows no section and no words. Not known shows the form. The answer is kept for the page load, because the question uses one of the 100 a day.
- **The form:**
  - Kind of match: a `NativeSelect` with nothing chosen. Tournament, League, Verified rec play (`EVENT_KIND_LABELS`), Self-reported. Required, never assumed.
  - Games to 11, 15 or 21, and Win by 2 or 1: `Segmented`, starting at 11 and 2.
  - The score rows of the record form, 1 to 5 games, your team first. `best_of` is what the domain's `validateMatch` infers.
  - The button "See the change". Only a press asks. Pointer focus, the first wrong field and the scroll clear of the bars work as in `player-form.svelte`.
- **The score rows become a shared part.** `record-form.svelte`'s rows, with Add and Remove, move unchanged to `record-match/components/game-rows.svelte`, used by both forms. The record form's tests stay unedited.
- **The change** is a large "+0.02" or "−0.02", to two decimals like everywhere else (`formatDelta`), colored by its sign (`deltaClass`). One that rounds to 0.00 reads "Under 0.01", and its sentence still says up or down. Exactly 0 reads "No change". The new rating is never worked out (hard rule 2), and neither is who won.
- **`explanation` shows exactly as sent**, right under the change, or in its place for `repeat_limit` and `not_counted`.
- **The app says the facts of `note` in its own words** (option 2a, the maintainer's choice), as Check your chance does. The API's text says "demonstration ratings", and the app says pilot ratings. `note` itself isn't shown.
- **An answer belongs to what it was asked for.** Another player, format, kind, target, margin or score drops it, a late one too. A refusal goes the same way, so it is never copied to the form: any change lets the next press ask. The typed score stays while the page is open. Nothing goes in the address, storage or a log.
- **An answer belongs to the account too.** The backend answers for whoever the cookie signs in, and another tab can change that. So a press asks the backend who is signed in (`stillSameAccount`) before the question, and again before anything of the answer is used, a refusal included. That is two session reads per press, and none for Check your chance or Find even teams. For another account nothing shows, and the page follows that account. When nobody can say who is signed in, the shared failure words show, never the ones about trying a score.
- **One Pilot rating label**, by "Your estimated change", only with a change and `demonstration` true. "Your estimated chance" keeps its own, as each section has one.
- **`provisional` is not shown apart.** The note says that the real change can differ.
- **Simple view** gets no version, because it has no Insights.
- **Not done:** other players' changes, rally scoring, a score cap, a table of scores.

### Words

`{Format}` is Doubles or Singles.

| Where | Text |
| --- | --- |
| Form title | Try a score |
| Intro | Enter a final score to see an estimate of how it would change your {Format} rating. |
| Kind of match | Label "Kind of match", first choice "Choose one", hint "A tournament counts most and a self-reported match counts least." |
| Nothing chosen | Choose the kind of match. |
| Button | See the change |
| Loading | Working out the change… |
| Answer title | Your estimated change / No estimate yet (`unrated`) / No change (`repeat_limit`, `not_counted`) |
| Sentence | By our estimate, your {Format} rating would go up by 0.02. / go down by 0.02. / go up by less than 0.01. / go down by less than 0.01. / stay the same. |
| What was asked | For 11–7, 9–11, 11–5 in a league match, best of 3 games to 11, win by 2, with side-out scoring. |
| Unrated | `unratedSentence`, as for the chance |
| 404, still on | `problemText`, as for the chance |
| 404, turned off | Trying a score isn't available right now. |
| 503 | We can't try a score right now. / Someone else may be trying one, or ratings are being recalculated. Try again in a moment. |
| 429 | Too many requests in a short time. / Try again in 20 seconds. |

The note is: "This is an estimate from pilot ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too." Self-reported adds "It assumes that both teams confirm the match." Singles adds "It hasn't been checked on singles matches yet."

## Acceptance criteria

1. After a percentage shows on Check your chance, the player enters a finished score and the kind of match, presses once, and sees their own change as sent, up or down.
2. The answer is called an estimate wherever it shows. No betting language in the app's strings.
3. The kind of match is never assumed: with none chosen, a press asks nothing and goes to the box.
4. A score that is unfinished or not possible is refused under its game, with no request. A 422 on a game lands on the same row.
5. `explanation` shows word for word when sent. The facts of `note` always show with an estimate.
6. Loading, empty (before a press), sparse (`unrated`), full (up, down, under 0.01, 0, a win that lowers, a loss that raises), `repeat_limit`, `not_counted` and error (404, 422, 429, 503, no connection) each have a test.
7. With simulations off, the page looks as it does today. Turned off between, a press says so and focus is not lost.
8. No request before a press except the one question per page load, and that one not before a percentage shows.
9. An answer never shows beside another player, format, kind or score than it was asked for.
10. No other player's change, and no new rating, is shown or worked out.
11. Works in both themes, at 320, 375 and 1280px, at 320px with 200% text, by keyboard and with a screen reader. axe finds nothing.
12. Players, scores and answers are never in the address, storage or a log.
13. The record form looks and behaves as before. `pnpm check:size` passes with the limits unchanged.
14. Made-up players only. `app/AGENTS.md` describes the sections. The full gate passes.

## Files that change

Under `app/`. In `src/lib/features/match-chance/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: the backend's `openapi/openapi.json` at 1d83a1f0, with `BACKEND_DIR` at a copy of `origin/main` in a scratch directory (`pnpm api:pull`, `pnpm api:gen`). PRs #980 (#769) and #981 (#920) carry the same snapshot, so whichever lands later has nothing left to add.
- `src/lib/mocks/handlers/open.ts`: the snapshot makes `rating_change_explanation` required on `GET matches/{code}`. Send null until #769 fills it.
- `src/lib/features/record-match/components/game-rows.svelte` (new, with a test), `record-form.svelte`, and the export in `index.ts`.
- `score-change.ts` (new): the types, `fetchScoreChange(question)`, and its availability.
- `services.ts`: `createChanceAvailability` takes the wrong question to ask, so both features share one implementation.
- `score-change.svelte.ts` (new): `ScoreCheck` on `EstimateCheck`.
- `match-chance.svelte.ts`: `EstimateCheck` can ask whether the account is still the same, for Try a score only.
- `score-change.svelte` (new): both sections. `match-chance.svelte` shows it after the percentage and gives it the `RecordForm`, so the score outlives a dropped chance.
- `copy.ts`: the words, under the same check as `copy.test.ts`'s, in `score-copy.test.ts`. `index.ts`: the doc comment.
- `src/lib/mocks/handlers/rating-simulation.ts` (new, with a test), `handlers/index.ts`, and `store.ts`: `simulationsOff` and a made-up answer a test can set. The backend's order of checks, the domain's score rules, and fixed changes, never worked out. The off handler goes with the predictions' one, before the sign-in gates.
- `src/lib/mocks/handlers/match-prediction.ts`: its checks of the teams move to functions that both handlers use.
- Tests beside each file, `e2e/score-change.spec.ts` (new), and `e2e/large-text.spec.ts` with the answer open.
- `AGENTS.md`: the Check your chance bullet and the list of labelled sections. PRs #980 and #981 edit this file too.

## Order of work

1. The schema and the mock's null, in one commit.
2. `game-rows.svelte` out of the record form, with its tests unedited and green, in a commit of its own.
3. The mock and its test.
4. The fetch, the shared availability and `ScoreCheck`, then the words, test first.
5. The component state by state, then the page.
6. e2e, `AGENTS.md`, the full gate, `pnpm check:size`, the live drive. Set the status to done.

## Risks

- **Riskiest: moving the record form's rows.** Focus after Remove, the error ids and the summary's links depend on them. The ids stay, and every record form test and e2e runs unedited.
- **A win that shows a fall** can look like a bug. The API's sentence sits right under the number.
- **The daily limit.** The availability question and a 404's second look count toward the 100.
- **503 is ordinary**, since OPEN tries one score at a time. The form keeps everything, so pressing again is enough. The app never repeats it by itself.
- **First download.** Home is at 227.6 of 228 KB and Sign in at 202.2 of 203 KB. Neither has this page, but a moved shared part can shift a file. If one goes over, find the bytes in this change.
- An app release before the backend's shows nothing new, which is safe.

## Hold

The pull request waits for two things:

1. The backend release with `get_rating_simulation` (after v0.2.0) is live and turned on in production. That needs match predictions on and a published Privacy Policy that describes it. The wording is collected on #778.
2. The merge freeze in #954 ends, once the new app tag is live.

## Proof

- Criteria 1 to 7, 9 and 10: component tests per state that read the whole section, and unit tests of the words, the query and a late answer. A made-up answer whose change doesn't fit its score proves that the app prints what was sent.
- Criterion 10, for another account in the same browser: `score-account.svelte.test.ts` (a switch before the press, during it, with each kind of refusal, and a check that fails). `score-refusals.svelte.test.ts` proves that a refusal goes with its question.
- Criteria 8, 11 and 12: e2e that counts the requests, at the three widths in both themes with axe, by keyboard only, with the address and both storages read after an answer.
- Criterion 13: the record form's own tests, unedited, and `pnpm check:size`.
- Live drive on the mock dev server (High): every state, simulations off and turned off between, doubles and singles, 5 games, at 320, 375 and 1280px in both themes and at 200% text, by keyboard and touch. The record form once, for its rows.

Measured on `origin/main` (09fc1c4f), 2026-12-26, Node 26.13.1:

- `pnpm test`: 1144 files, 11530 tests passed.
- `pnpm check:size`: Sign in 202.2 of 203 KB, Home 227.6 of 228 KB. Check your chance is 252.2 KB, with no limit of its own.
- `git grep -n -i -E "rating-simulation|rating_simulation|try a score|estimated change" origin/main -- src e2e ../plans ':!src/lib/api'`, run in `app/`, finds nothing. So a test that the sections are absent can only fail on this change, and each one sits beside a test that they are present.
- The snapshot differs from the backend's in three changed paths and two new ones (the match map and this one).
