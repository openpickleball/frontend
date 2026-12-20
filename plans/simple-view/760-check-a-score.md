# Plan: Check a score in Simple view (issue #760)

Risk tier: High. Stateful, multi-step UI that a unit test can't fully exercise (steps in the browser history, focus, a match that changes while the page is open), async actions against the match API, an existing route that changes for every player who turns Simple view on, and well over a few files. It touches score confirmation and disputes, which hard rule 6 calls security-sensitive, though the backend decides every one.

Approval: the maintainer asked for this run to go ahead without a pause, which stands in for the plan approval.

Domain skills:
- `context7-plugin:docs` (SvelteKit shallow routing `pushState`, `replaceState`, `page.state`; Svelte 5; Vitest browser mode; Playwright): invoke for any API this repo does not use yet. Shallow routing is new here, so check it.
- `chrome-devtools-mcp:a11y-debugging`: invoke in the live drive (focus on each step's h1, the error's role, button names, tap targets at 200% text).
- `frontend-design:frontend-design`, `impeccable:impeccable`: not applicable, the design is fixed by the chosen prototype (Option A) and the large parts from #758.
- `superpowers:test-driven-development`: invoke, every step below starts with a failing test.
- `humanizer`: not applicable as a skill run; player text follows `app/AGENTS.md` and the issue's own words.
- React, Expo, Django, allauth, Celery, ninja, FastAPI, Brevo, Sentry, DigitalOcean: not applicable, this is SvelteKit with no backend, email or hosting change.

Read before you start: `AGENTS.md`, `app/AGENTS.md` (all of it, and above all "Reuse before you build", "Layout", the match page bullets, "Simple view" and "Tests on a busy machine"), `CONTRIBUTING.md`, `CLAUDE.md` (Attribution, Git exception), `plans/simple-view/plan.md` ("How the pieces fit"), `plans/simple-view/758-switch-and-layout.md`, `design/simple-view.html` (Option A only: the `match`, `okDone`, `wrong`, `fix`, `fixAsk`, `fixDone`, `dispAsk` and `dispDone` screens and `matchCard`, `scoreBox`, `gameFields`), and issue #760. The backend's `CLAUDE.md` does not govern this repository.

## Acceptance criteria

1. With Simple view on (`simpleView.active`), `/matches/{code}` for a match that asks the player to confirm the score (the standard status panel would offer Confirm score, `matchStatusCopy(match, hold).actions` includes `confirm`) and is not known to be held shows the Simple page "Is this score right?". It says, in words: the format and the day played, where the match came from as far as the API says it (the event, the club, or the app that sent it, and which team confirmed the score already, since `MatchOut` names no submitter), both teams with every player's name ("Your team: You and ...", "Other team: ... and ..."; singles says "You" and "The other player"), every game ("Game 1: your team 11, other team 7") and who won ("Your team won, 2 games to 1.").
2. "Yes, the score is right" (filled) and "No, something is wrong" (outline) are never side by side: the No button is below the Yes button, with a large gap, at every width.
3. "Yes, the score is right" confirms through the existing `confirmMatch` and opens a done page titled "Thank you. The score is confirmed.", which says what happens next in the words the standard view already uses for the match as the API answered it (counts now, counts once the other team confirms, or still held), never claiming it counts when `countsNow` would not.
4. "No, something is wrong", when the player may correct the match (`canCorrect`), opens "What is wrong?" with two choices: "The score is wrong" and "The match did not happen, or the players are wrong".
5. "The score is wrong" opens "What was the right score?", with each game's two scores as large fields with "+ 1 point" above the number and "− 1 point" below it, typing allowed. "Check the new score" checks the scores with the record form's own rules (`RecordForm` in `features/record-match`, in its correcting mode), puts each error at its game and moves focus to the first one. With no error it opens "Send the right score?" with the corrected match in words, then "Yes, send the right score" (filled) above "No, change it again". Sending uses the existing correction call, and its end page is "Right score sent", which says the other team will be asked to check it.
6. "The match did not happen, or the players are wrong" opens "Say this match is wrong?", which says what a dispute does and, before the player presses, that a player can dispute a match only once and can't dispute it again after withdrawing. "Yes, say the match is wrong" disputes through the existing `disputeMatch`, and its end page is "You said this match is wrong", which says the match is now marked as disputed and how a dispute ends (the existing `DISPUTE_ENDS` or `DISPUTE_ENDS_EVENT`).
7. When the player can't correct the match (`canCorrect` is false: an event, a club, an app, or a hidden player), "No, something is wrong" goes straight to "Say this match is wrong?", which also gives the reason in the existing plain words (`CORRECT_EVENT_NOTE`, `CORRECT_CLUB_NOTE`, `CORRECT_APP_NOTE`, the hidden player sentence). When the API says the player can't dispute either (`canDispute` false), the check page says so with the existing sentence and offers no dispute.
8. Each ending (confirmed, right score sent, disputed) is its own Simple page built on `SimpleDone`, never a toast alone. When another match still needs the player (the `needsYou` list, read again after the action), the ending offers it with a filled button, worded so it is true for a held match too.
9. A held match (the holds list has it), and every other match the Simple page does not handle (confirmed, disputed, voided, waiting for the other team, an organizer's view, not found, signed out, a load error), opens the standard match page inside the Simple layout, under its "Back to Home". Chosen default for the held vouch: the standard page, which already explains the hold and the vouch.
10. When the match changed while the page was open, the action's answer decides: a 409 reads the match again and shows a Simple page "This match changed" with where it stands (the standard status panel's title and sentence) and the reason (`actionProblem`), with a button to see the match. Any other refusal shows the existing message (`actionProblem`, or the record form's `failure` and field errors for a correction) as a `SimpleError` on the step where the player pressed, with focus on it. An answer that lands after the account changed does nothing, as on the standard page.
11. The steps are in the browser's history (SvelteKit shallow routing), so the phone's back button goes back one step. A step whose conditions no longer hold (no corrected scores yet, the match is no longer one to check) shows the first step, or where the match stands, never a stale form. The page's own "go back" buttons go back one step too.
12. With Simple view off, `/matches/{code}` is the standard page, unchanged. Nothing reads `SIMPLE_VIEW_RELEASED` directly, and it stays `false`.
13. No new cookie or storage name. `site/public/privacy` and `site/public/terms` are not edited.
14. Tests cover all of the above: unit tests for the words, component tests for each step, ending, refusal and the changed match, the Yes and No layout at 320px and at 1280px, and an end-to-end test on the mocks that confirms one match, corrects one and disputes one in Simple view.

## Files that change

New:
- `app/src/lib/features/matches/simple-check.ts` and `simple-check.test.ts`: which Simple step a match can show (`simpleCheckable(match, hold)`), and the Simple words: the match in words (teams, games, result, source line), the done pages' next-step sentences, and the step titles. Plain functions over `Match`, reusing `matchStatusCopy`, `canCorrect`, `teamNames` style helpers and the `CORRECT_*` and `DISPUTE_*` constants from `status.ts`. No new rule about who may do what.
- `app/src/lib/features/matches/components/simple-match-view.svelte`: the Simple page and its steps. Renders `MatchView` for every match it does not handle.
- `app/src/lib/features/matches/components/simple-match-summary.svelte`: the match in words, from a `Match` and optional corrected games in the player's own view.
- `app/src/lib/ui/simple/simple-score-field.svelte`: one score with "+ 1 point" above and "− 1 point" below, typing allowed, a label, an error id for `aria-describedby`, and `aria-invalid`. Generic (no domain import), so #761 reuses it. Export it from `app/src/lib/ui/simple/index.ts`.
- Component tests: `simple-match-view*.svelte.test.ts` (split by area so each file stays short: confirm, correct, dispute, fallback, changed, layout), `simple-score-field.svelte.test.ts` (with the 320px and 200% text check, as `simple-narrow.svelte.test.ts` does).
- `app/e2e/simple-check-score.spec.ts`.

Changed:
- `app/src/routes/matches/[code]/+page.svelte`: `{#if simpleView.active}<SimpleMatchView code={params.code} />{:else}<MatchView code={params.code} />{/if}`.
- `app/src/lib/features/matches/index.ts`: export `SimpleMatchView`, with a line in the module comment.
- `app/src/lib/features/matches/components/match-view.svelte`: move `countsNow` (and only what both pages need, such as the vouch-free confirm and dispute answer handling if it can be shared without changing behavior) to a shared module, for example `features/matches/action-answer.ts`, and import it back. The standard page's behavior and words do not change.
- `app/src/app.d.ts`: `App.PageState` with the Simple check step (`simpleCheck?: SimpleCheckStep`), typed.
- `plans/simple-view/plan.md`: tick #760, and add a Decisions line for the held match (standard page) and for the source line (no submitter in the API).
- `app/AGENTS.md`: one short sentence in the Simple view bullet: the match page has a Simple version for a score to check, everything else is the standard page, and the steps use shallow routing.

Not changed: `site/public/privacy/`, `site/public/terms/` (batched weekly, see `plans/simple-view/plan.md` Decisions), `SIMPLE_VIEW_RELEASED`, the standard match, correct and settle pages' behavior.

## Order of work

Use TDD: a failing test first for each step, then the code. Commit each step on its own.

1. **Words and the checkable rule** (`simple-check.ts`). `simpleCheckable(match, hold)` is true when `match.viewerSide` is set, `hold` is undefined, and `matchStatusCopy(match, hold).actions` includes `confirm`. The summary words: format and `formatLongDate`; the source line (event name, club name, `sentBy(match).line`, or, for a match its players reported, which team confirmed already, taken from `confirmedBySide`); team lines with "You" for the player; each game from the player's side; the result from the games won (`gamesWon` or `winner` from the domain; no rating math). Done sentences reuse `matchStatusCopy(updated, hold).text` and `countsNow`. Singles words: "You", "The other player", "You won" and "The other player won".
2. **Score field** (`ui/simple/simple-score-field.svelte`). A native `input` with `inputmode="numeric"`, `autocomplete="off"`, a `maxlength` prop (the caller passes `SCORE_INPUT_MAX_LENGTH`), and two `SimpleButton`s: "+ 1 point" above, "− 1 point" below, each with an `aria-label` naming the team and game ("+ 1 point, your team, game 1"). Minus never goes below 0. An empty value plus one is 1. A value that is not a number is left for the rules to refuse. Fits 320px at 200% text with two fields side by side or wrapped (test it like `simple-narrow.svelte.test.ts`).
3. **Fallback and the check page** (`simple-match-view.svelte`). Load like `MatchView` does, but only what the Simple page needs: the cached copy at once, then `getMatch(code, { remember: false })` and `findHold(code)` side by side, adopting the answer into `matchCache` as `MatchView.adopt` does. While nothing is known, show `LoadingState variant="page"` inside `CodeGate`. Once known, `simpleCheckable` decides: false renders `<MatchView {code} />` (and so do a 404, a 401 and a load error: `MatchView` has the words for them). Once a step past the first has started in this visit, the page stays Simple whatever the match becomes. Reset everything when `code` changes (a `{#key}` on the code is fine).
   The check page: `SimplePage` titled "Is this score right?", the status sentence (`matchStatusCopy(...).text`), `SimpleMatchSummary`, then a `grid gap-12` with "Yes, the score is right" (filled, a check icon) and "No, something is wrong" (outline, an X icon). When `canDispute` is false and `canCorrect` is false, there is no No button, and the sentence says why (the status copy already does: "You withdrew your dispute, so you can't dispute this match again.").
4. **Confirm.** Busy state on the button (`aria-disabled`, "Confirming…"), then `confirmMatch`, adopt, then the confirmed ending. Refusals per criterion 10. Mirror `MatchView.act`'s `sentBy` check on `session.email`.
5. **Steps in history.** Forward steps use `pushState('', { simpleCheck: step })` from `$app/navigation`; the page reads `page.state.simpleCheck` from `$app/state`. In-page "go back" buttons call `history.back()` when the step was pushed in this visit, and otherwise set the step to the first one with `replaceState`. Endings replace the current entry (`replaceState`), so back from an ending never resends. Each step renders only while its conditions hold (criterion 11). Check `page.state` after a reload with context7 and in the live drive, and record what it does in the plan's Departures if it differs from this.
6. **Dispute.** "Say this match is wrong?" with the explanation from `disputeCopy(match).description` where it fits, the once-only rule, and the `canCorrect` reason when the player can't correct. "Yes, say the match is wrong" (filled) above "No, keep the match" (outline, goes back). `disputeMatch`, adopt, then the disputed ending only when `updated.canWithdrawDispute`; otherwise `DISPUTE_USED` as the error, as `MatchView` does.
7. **Correct.** Build a `RecordForm(own, { correcting: true })` and `restore(correctionDraft(match, own))` once, when the player opens "The score is wrong", and keep it for the visit. The fix step shows only its games, as `SimpleScoreField` pairs in a `fieldset` per game with a `legend` ("Game 1"), and add and remove a game with `form.addGame()` and `form.removeGame()` where `canAddGame` and `canRemoveGame` allow. "Check the new score" sets `submitted`, reads `form.summary`: game errors show at their game, any other error (date, win by, cap) shows as one `SimpleError` above the games with a sentence that the standard view can change the other details, and focus moves to the first error. With none, push "Send the right score?". Sending calls `form.send(...)` with the same correction submit the correction page uses (read how `CorrectView` and `RecordMatchForm` send a correction, and use that call, not a new one). On success: `rememberCorrection(result.match, code)` as `CorrectView` does, then go to the corrected match's address with the "Right score sent" ending as its state (`goto(resolve('/matches/[code]', { code: result.match.code }), { state: { simpleCheck: 'fix-sent' } })`). A 422 goes back to the fix step with the errors at their games. A 409 follows criterion 10.
8. **Next match.** On each ending, `needsYou.load()` (or `refresh()`), then the first match in `needsYou.matches` that is not this one. Offer it with a filled `SimpleButton` link, "Go to the next match that needs you", and a line with how many more need the player. Nothing when none, or when the read fails.
9. **Route.** Switch `/matches/[code]/+page.svelte` on `simpleView.active`, and test that the standard page is unchanged when it is off.
10. **End-to-end.** `app/e2e/simple-check-score.spec.ts` on the mocks: turn Simple view on with `page.addInitScript` writing `simple-view` = `on`, open a match that needs the player, confirm it and see the ending; correct one (change a score with "+ 1 point" and by typing, check, send, see "Right score sent"); dispute one; and open a held match and see the standard page. Change mock state only with `window.__openMock.edit(...)`, then reload. Import `test` and `expect` from `e2e/fixtures.ts`.
11. **Docs.** `plans/simple-view/plan.md` and `app/AGENTS.md` as listed above.

## Risks

- `MatchView`'s read logic is long because it covers organizers, settles and voids. Copying it would be a second home for those rules. Mitigation: the Simple page handles only a score to check, and hands every other case to `MatchView` itself. Shared logic moves to a module only when both pages need it.
- Shallow routing is new in this repository. A reload may drop `page.state`. Mitigation: every step checks its own conditions and falls back to the first step, and the live drive covers a reload on each step.
- `RecordForm` may assume the full form (for example, it may show errors for fields the Simple fix step does not show). Mitigation: non-game errors show in one `SimpleError` with a way to the standard view, and a test covers a 422 on a field other than a game.
- A late answer after the player left the match or the account changed. Mitigation: the same `code` and `session.email` checks `MatchView.act` uses, with a test.
- Focus: each step's `SimplePage` h1 takes focus on mount only when nothing has focus. A pressed button that unmounts leaves focus on the body, so the next h1 gets it. Test it for each step.
- The 200% text and 320px width: the score fields side by side. Test it as #758's narrow tests do.

## Proof

- Criteria 1, 7 (words): `simple-check.test.ts` (doubles and singles, an event, a club, an app, a hidden player, each team's confirmation).
- Criteria 1 to 8, 10, 11: `simple-match-view*.svelte.test.ts`, with the API mocked the way the existing `match-view*.svelte.test.ts` files do it.
- Criterion 2: a component test that measures the Yes and No buttons' boxes at 320px and 1280px and fails when they share a row.
- Criterion 5 (score field): `simple-score-field.svelte.test.ts`.
- Criterion 9: component tests for a held match, a confirmed match, a 404 and a load error rendering the standard page's content.
- Criterion 12: a route test with Simple view off.
- Criterion 13: `git diff --stat origin/main` lists nothing under `site/`.
- Criterion 14: `app/e2e/simple-check-score.spec.ts`.
- Live drive (mock dev server, made-up data only): confirm, correct with plus, minus and typing, dispute, a match that can't be corrected (an event match), a held match, the phone's back button on each step and after an ending, a reload on each step, a match changed in another tab before pressing Yes (409 path), both themes at 320px with 200% text, and the keyboard only.

Measured on the default branch: no test here asserts that two inputs behave alike or that a phrase is absent from existing output, so there is nothing to measure before the tests freeze.

## Departures

None yet.
