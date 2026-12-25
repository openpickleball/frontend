# Win by and a score cap for a results file (issue #956)

**Status:** done

Risk tier: High. The settings apply to every match in a file, so a wrong or lost one stores many other players' matches under the wrong rules, or refuses them. The change touches stateful UI, alters what every upload sends, shares a part of the Record a match form, and spans more than a few files.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive: a disclosure row, focus on errors, 320px and large text). frontend-design and impeccable (not applicable: the layout is Record a match's, reused). dataviz (not applicable: no chart). django, django-ninja-api, django-celery and django-allauth (not applicable: the backend doesn't change). security-review (not applicable as a skill: the security finder covers it). email, payments and Expo skills (not applicable: none of that here).

This run was autonomous. Brad has not reviewed this plan or the wording.

## Goal

An organizer whose games were played win by 1, or to a score cap, can upload them in a results file, and OPEN stores them with the rules they were played by.

## Acceptance criteria

1. The upload form has Win by (2 or 1, 2 chosen) and Score cap (optional, empty) behind one row, "Win by and score cap", right after Game target. The words, the layout and the way the row opens are Record a match's, from one shared component. Record a match looks and works as before.
2. The open row says that both apply to every match in the file, and that matches played under other rules need a file of their own.
3. The check and the recording send the same `win_by`, always, and the same `score_cap`, only when there is a cap. The recording sends what was reviewed, whatever the form has by then.
4. A press checks that the cap is a whole number above the game target chosen at that moment, so also after only the target changed. A cap that isn't sends nothing, opens the row, shows "Enter a score cap above the game target, or none." on the field and moves focus there. With no file chosen as well, both errors show and focus goes to the file.
5. A 422 from the check on `win_by` or `score_cap` (with or without `form.` in front) shows on its own field, opens the row and moves focus there. A 422 on one at the recording shows in the review's alert, as other fields do there.
6. An error on Win by goes when Win by changes. One on Score cap goes when the cap or the game target changes. The row can't be closed over an error, as on Record a match.
7. Changing either setting while a check is out drops the answer, with the message there is today.
8. Cancel keeps both settings, as it keeps the target and the location. The row is then open when one isn't the usual.
9. The review and the upload's report always show Game target, Win by and Score cap ("None" with no cap), in that order.
10. An 11-10 game with target 11 and win by 1 is ready and recorded, and the match is stored with win by 1. A 15-14 game with target 11 and a cap of 15 is ready and recorded, with the cap. With neither setting changed, both fail as they do today, and an ordinary file works as today.
11. The form, its open row with an error, the review and the report don't scroll sideways at 320px, also with 200% text, in both themes, and pass axe.

## What the API says

Checked on `origin/main` (94beca49), in `app/src/lib/api/schema/open.json`, so the snapshot doesn't change:

- `create_results_file` and `preview_results_file` take the multipart fields `win_by` (integer, 1 or 2, default 2) and `score_cap` (integer or null, not required), beside `file`, `game_target` and `location`.
- `ResultsFileOut` (`get_results_file` and the 202) requires `win_by` (integer) and `score_cap` (integer or null). `ResultsPreviewOut` and `ResultsFileSummaryOut` have neither.

In the backend (`origin/main`): a cap at or below the target is a 422 on `form.score_cap`, "The score cap must be above the game target." A wrong win-by is a 422 on `form.win_by`. Live since v0.2.0.

## Design

**One shared part.** `features/record-match/components/win-by-and-cap.svelte` (`WinByAndCap`) takes the `<details>` out of `record-form.svelte`, with its state (open, opened by an error, the text of the closed row), and `SCORE_CAP_HELP`. Props: `winBy` and `scoreCap` (bindable), `winByError` and `scoreCapError` (strings, empty for none), the ids of the row and the two fields, and an optional `note`. With a `note`, the open row starts with it as a paragraph, and both controls name it in `aria-describedby`. An exported `show()` opens the row and moves focus to it, for the error summary's link. `record-form.svelte` uses it with the ids it has today (`win-by-and-cap`, `win-by`, `score-cap`), so its tests and e2e specs pass unchanged. It is exported from the feature's `index.ts`. `capOf` (the typed text as a number, null for empty, NaN for anything else) moves out of `form.svelte.ts` to where both can import it, and is exported too.

**One rule for the cap.** `domain/scores.ts` exports `scoreCapProblem(cap, target)`: the existing message for a cap that isn't a whole number above the target, else null. `validateMatch` uses it with the same results as now, and the upload form uses it.

**`UploadForm`.** New state: `winBy` (2) and `scoreCap` (the text as typed, empty). `Chosen` and `sameChoice` get both, the cap as trimmed text. `ResultsUpload` gets `winBy: WinBy` and `scoreCap: number | null`. `UPLOAD_FIELDS` becomes `file`, `game_target`, `win_by`, `score_cap`, `location`, which is the order on the page and of focus. In `check()`, the cap is checked with the file checks that need no read, so both errors show at once, and nothing is read or sent with a wrong cap. For criterion 6 the form gives the two errors through a getter that compares what the messages are about (`about`, now reactive) with what is chosen.

**The body.** `uploadFields` always has `win_by`, and `score_cap` only for a cap. `toFormData` writes them as `game_target` is written. Both calls keep sharing it.

**Review and report.** `gameRules({ gameTarget, winBy, scoreCap })` in `copy.ts` gives the three lines, "11 points", "1 point" or "2 points", "None" or "15 points", to both. They always show, not only when unusual as on the match page: a check that the settings are right is what the review is for, and an organizer who forgot win by 1 sees "2 points" there. The issue leaves this open ("at least when").

**`ResultsFile`** gets `winBy: number` and `scoreCap: number | null`. The mapper reads a missing one as 2 and none, as `toMatch` does.

**New words** (the rest is Record a match's): "Both apply to every match in the file. Matches played under other rules need a file of their own."

**Mocks.** `resultsUploadIssues` reads both and refuses a wrong type or choice. `results-files.ts` compares the cap with the target after the two-factor step, the Event and the size, which is where the backend's model does. `ResultsInput` and `MockResultsFile` get both (optional on the stored file, since an older snapshot in the session has none), `processResultsCsv` checks the games with them, `recordFileMatches` stores them on the match, and `resultsFileOut` sends them.

## Files that change

In `app/`:

- `src/lib/domain/`: `scores.ts`, `results-file.ts`, `mappers.ts`.
- `src/lib/features/record-match/`: new `components/win-by-and-cap.svelte`, `components/record-form.svelte`, `form.svelte.ts`, new `score-cap.ts` (`capOf`), `index.ts`.
- `src/lib/features/organizer/`: `upload-form.svelte.ts`, `services.ts`, `copy.ts`, `components/upload-form.svelte`, `components/upload-review.svelte`, `components/results-report.svelte`, `testing.ts`.
- `src/lib/mocks/`: `validation.ts`, `handlers/events.ts`, `results-files.ts`, `results-csv.ts`.
- Tests beside each, and a new `e2e/results-win-by-cap.spec.ts`. `e2e/organizer-results-files.spec.ts` (the keyboard walk has one stop more) and `e2e/results-review-panel.spec.ts` (see Decisions).
- `AGENTS.md` and `README.md` where a line on results files needs it, and one line each in `plans/win-by-score-cap/plan.md` and `plans/review-before-recording/plan.md`, whose "Not in this" lists name this. The same in `plans/organizer-event-matches/plan.md`, and the row in the list of the form's parts in `plans/organizer-work-first/plan.md` (#870).

## Order of work

1. Domain: `scoreCapProblem`, the model and the mapper.
2. The shared component, with Record a match on it and every one of its tests unchanged and green.
3. The mocks.
4. The service body, then `UploadForm`.
5. The form, the review and the report.
6. e2e, then docs.

Each step: a failing test, then the code, then a commit.

## Risks

- **Record a match breaks in the move.** Its tests and specs (`record-form-win-by-cap`, `record-form-settings-hint`, `win-by-cap`, `win-by-cap-hint`, `large-text`) must pass with no edit.
- **The recording sends other rules than the review showed.** Both use the one frozen `sent`, with a test that changes both settings in between.
- **Focus on a field in a closed row is lost.** The row must be open before focus moves. Tested in the browser for the client's error and the backend's.
- **Issue #870 reorders this form next.** Nothing here moves a section, a rule or the location.

## Not in this change

- Rules per row, and judging scores in the app (both out of scope in the issue).
- A hint in the review that a refused 11-10 may be win by 1. Record a match has one. The issue doesn't ask for it here.
- The two settings on an upload's own page (`/organizer/events/{code}/uploads/{file}`): the backend's summary doesn't send them.
- https://partner.openpb.org/match-results-csv/ (openpickleball/partner-docs), which changes once this is live.
- The order and the notes of the form (#870).

## Proof

| Criterion | Proof |
| --- | --- |
| 1 | the unchanged Record a match tests and specs; component tests of the upload form |
| 2 | component test: the note shows in the open row, and both controls are described by it |
| 3 | `results-services.test.ts`: the names and values in both bodies, with and without a cap; `upload-form-win-by-cap.test.ts`: the settings change after the review, and the recording sends the reviewed ones |
| 4, 5, 6 | `upload-form-win-by-cap.test.ts` and component tests: a cap below, at and above the target, not a number, after a target change, together with no file; a 422 on each field; focus and the open row |
| 7 | `upload-form.test.ts`, for both settings |
| 8 | `upload-form-win-by-cap.test.ts`, and `upload-win-by-cap.svelte.test.ts` for the row after Cancel |
| 9 | component tests of the review and the report; the mapper's tests |
| 10 | mock tests and `e2e/results-win-by-cap.spec.ts`, through to the stored match; the same rows with neither setting changed |
| 11 | `e2e/results-win-by-cap.spec.ts`: 320px, 200% text, axe, both themes |

The live drive must show criterion 10's two files from the form to the stored match's page, criterion 4 and 5's errors by pointer and by keyboard, Cancel, and Record a match's row as before.

Measured on the default branch:

- `results-services.test.ts` pins today's body as `file`, `game_target`, `location`. So `win_by` in every body is new. It changes nothing for an untouched form, because the backend's own test (`test_results_files_api.py`) stores 2 and null when neither is sent, and 2 is what the form sends.

## Decisions

- 2026-12-24 (Claude, not reviewed by Brad): the note about every match sits in the open row, not beside it, so the closed form gains one line only.
- 2026-12-24 (Claude, not reviewed by Brad): the review and the report always show all three rules.
- 2026-12-24 (Claude, not reviewed by Brad): the two lines more put the review's list 56px lower. On a 390 x 844 phone it now starts just under the middle of the room between the bars, so Tab onto it moves its start to the top, as it does for any list that starts there (`show-start.ts`). `results-review-panel.spec.ts` checks a list that starts higher, so it uses a 932px tall phone now.
