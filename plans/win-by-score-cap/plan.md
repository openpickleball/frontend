# Win by 1 or 2, and a score cap

Status: done

Issue: frontend#571. Branch `issue-571-win-by-score-cap`. Backend: openpickleball/backend#572, in backend `v0.1.3`.

Risk: medium. It changes a match's score rules, the API contract and the form every player uses. The backend checks every submission again, so a wrong rule here refuses or lets through a form, and never a match.

## Goal

A player can record a game that ended at a score cap (15-14), or one won by a single point. A player who plays the usual rules sees no more than today.

## Design

### The rules

`app/src/lib/domain/scores.ts` is a port of the backend's `_game_issue` and `validate_match` (`apps/matches/services.py` at `v0.1.3`), and stays one: same order, codes, fields and messages.

- `win_by`: 1 or 2, 2 when none is given. Anything else is `invalid_choice` on `win_by`.
- `score_cap`: none, or a whole number above the game target. Anything else is `invalid` on `score_cap`: "Enter a score cap above the game target, or none."
- A score above the cap is `above_score_cap`. A game that reaches the cap ends there, with the loser within the margin, otherwise `capped_score_unreachable`. Below the cap, today's rules hold with the chosen margin.
- As on the backend, the score rules need a valid target and win-by. With either missing, only the shape of the scores is checked, and a best-of is not worked out.

### Record a match

- The Scoring section keeps "Games to" and "Scoring". Below them, one row, "Win by and score cap", opens two settings. It is a native `<details>`, closed at first (see Decisions).
- Inside: "Win by", a segmented control with 2 and 1, 2 chosen. "Score cap (optional)", a number field (`inputmode="numeric"`), empty for none, with one line of help: "The score a game ends at, even without the win-by margin."
- It opens by itself when either setting is not the usual one (a draft, a correction) or has an error, so an error is never hidden. Focus on the first error reaches a field inside it. The row says what is set when it is closed and something is, for example "Win by 1, score cap 15".
- A player who doesn't know the row is told about it. When win by is 2 and a game is refused as `not_won_by_two` or `played_past_target` with one team ahead by exactly 1 (11-10, 12-11, 15-14), the error summary ends with one link: "Played to a score cap, or win by 1? Set it in Scoring." It opens the row and moves focus to it. It shows once, outside the list of errors, and doesn't change the count. The backend's messages stay as they are.
- A backend error on a game goes when that game's score, the game target, the win-by or the cap changes, since each of them can fix it.
- The draft keeps both settings. An older draft without them reads as 2 and none, and is not dropped. The offline queue keeps and sends both, and a match queued by an older version still sends.

### Correcting and settling

- Both flows use the same form and start from the match's own win-by and cap.
- They always send both values. The backend keeps the old cap when the field is left out, so clearing it has to send null.

### The match page

- Details shows "Win by" only when it is 1, and "Score cap" only when there is one.
- A match from a backend older than `v0.1.3` has neither field. The app reads it as win by 2 with no cap, so its page and its correction look as they do today.

### The API snapshot

- `schema/open.json` and the generated types move to backend `v0.1.3`. It also brings organizer match routes, organizer listing and the `match_voided` notification kind. This PR uses only the two match fields, and keeps every other behavior. The mocks serve the new required fields.

## Acceptance criteria

1. The app accepts and refuses the same games as the backend for both win-bys, with and without a cap, at each target, with the backend's codes and messages. 15-14 with a target of 11 and a cap of 15 passes.
2. A player can record that match, and the request carries `win_by: 2` and `score_cap: 15`. An ordinary match sends 2 and null.
3. The two settings are closed for an ordinary match, and open when one is set or has an error. A keyboard and a screen reader can open them, and each field's error is tied to it.
4. A draft, a reload, and the offline queue keep both settings, and older stored ones still work.
5. A correction and a settlement start from the match's own settings and send both, with null to remove a cap.
6. The match page shows the settings only when they are unusual.
7. The snapshot is `v0.1.3`'s, and rerunning `pnpm api:gen` leaves no diff. A notification of the kind `match_voided` never breaks the list or shows an empty row.
8. Nothing overflows at 320px, in both themes.
9. A refused score that a cap or a win by 1 could explain gets one line in the error summary that opens the settings and moves focus to them, when recording, correcting, settling and fixing a refused queued match. No other refused score gets it.
10. Changing a setting clears a backend error on a game, so the match can be sent again.
11. A match from a backend older than `v0.1.3` shows neither setting, and its correction starts from 2 and none.

## Files that change

- `app/src/lib/api/schema/open.json` and `generated/` (generated).
- `app/src/lib/domain/`: `scores.ts`, `models.ts`, `mappers.ts`, `schemas.ts`, and their tests, the property tests included.
- `app/src/lib/features/record-match/`: `draft.ts`, `form.svelte.ts`, `service.ts`, `components/record-form.svelte`, and the offline queue's stored shape.
- `app/src/lib/features/matches/`: `components/match-view.svelte`, `components/correct-view.svelte` and `settle*` where they build the request.
- `app/src/lib/mocks/`: the store, fixtures and validation.
- `app/e2e/`: recording a capped game, and the settings staying closed.
- `app/AGENTS.md`, only if a line there becomes wrong.

## Order of work

1. The snapshot and generated types, alone in one commit. Type errors are expected until step 3.
2. Failing tests for criteria 1 to 7, committed red.
3. Mocks and mappers, then the rules, the form, the draft and queue, the two correcting flows, and the match page.

## Risks

- An app released before backend `v0.1.3` is live offers settings the older backend doesn't know, so that backend still refuses capped and win-by-1 scores. Everything else works against it. The PR says to release the app after it.
- A correction that leaves out `score_cap` silently keeps the old cap.
- PR #600 changes `match-view.svelte` and `correct-view.svelte` too, so whichever merges second needs a rebase.

## Not in this PR

- Win-by and a cap for an organizer's results file, and showing them in its report. Done later in `plans/results-file-rules/` (frontend#956).
- Organizer match changes and the words for a voided match (frontend#573). Criterion 7 only keeps the list working.

## Proof

Tests, by criterion:

1. `src/lib/domain/win-by-cap.test.ts`: the backend's cases, and every game the rating engine (1.0.0) accepts up to 7 points past each target, for both win-bys, with and without a cap.
2. `record-match/win-by-cap.test.ts` (the request bodies) and `e2e/win-by-cap.spec.ts`.
3. `record-form-win-by-cap.svelte.test.ts`, `record-form.svelte.test.ts` (the closed row's name) and `e2e/win-by-cap.spec.ts`.
4. `record-match/win-by-cap.test.ts` (older drafts included) and `e2e/win-by-cap.spec.ts` (a reload, and offline). `offline/send.test.ts` already sends a queued body without the two fields as it is.
5. `record-match/win-by-cap.test.ts`, `record-match/service.test.ts` and `mocks/win-by-cap.test.ts`.
6. `match-view-win-by-cap.svelte.test.ts` and `e2e/win-by-cap.spec.ts`.
7. `pnpm api:gen` leaves no diff, and `schema/open.json` holds the same JSON as backend `v0.1.3`. `notifications/wording.test.ts` covers `match_voided`.
8. `e2e/win-by-cap.spec.ts` checks the open form with an error at 320px in both themes, for overflow and with axe.
9. `record-form-settings-hint.svelte.test.ts` (recording, correcting, settling, a refused queued match, and the scores that don't get the line) and `e2e/win-by-cap-hint.spec.ts` (by keyboard at 320px, with axe in both themes).
10. `record-match/game-error-settings.test.ts`.
11. `domain/mappers-older-backend.test.ts`.

Driven by hand (a Playwright script against the mock build, at Pixel 7, 320px and 1280x720, in both themes): an ordinary match, 15-14 with a cap of 15, 12-11 with win by 1, each refused case by pointer and by keyboard, a reload, an offline match sent later, a correction that clears the cap, and a settlement that does the same. The bodies sent had 2 and null, 2 and 15, 1 and null, and null after a cleared cap. A closed row opened on an error after submit, from the rules and from the backend, and the summary link moved focus to the cap field or the chosen win-by. Chromium's accessibility tree gave the row its name and expanded state, and each error as its field's description. No screen reader was run. A `match_voided` row opened the voided match and was marked read.

Review round 1 was driven the same way, at the same sizes and themes, by pointer and by keyboard. The line showed for 15-14, 11-10 and 12-11 and not for 15-12, 11-11 or 9-8, and led to the open row, when recording and when correcting. A backend error on a game went when the cap and then the win-by changed, and the match was sent. With the two fields taken out of every match answer, the match page showed neither setting, and the correction opened with the row closed and the cap empty. Settling, a refused queued match and a changed game target are covered by the tests only.

A separate check compared `scores.ts` with the backend's own rules at `v0.1.3` (47,187 cases, no difference) and drove every criterion in Chromium and WebKit at 320px, Pixel 7 and 1280x720 in both themes (2,166 checks, none failed). It found that the row's arrow still turned slowly with reduced motion on, which is fixed.

## Decisions

- 2026-12-12: the project owner chose to keep the two settings behind one row in Scoring, since most players never change them.
- 2026-12-12: the project owner chose to show them on the match page only when they are unusual.
- 2026-12-12: the row is a native `<details>`. The app used neither that nor a Collapsible, and `app/AGENTS.md` puts the platform first. While a setting has an error, pressing the row doesn't close it.
- 2026-12-12: `OrganizerMembershipOut` gained a required `listed` (the public organizer listing). The app doesn't use it yet, so the session's `OrganizerMembership` type leaves it out, and only the mocks serve it.
- 2026-12-12: `match_voided` has no words of its own until frontend#573. Its row shows the existing fallback, "Something changed" and "Open it to see what.", and opens the match.
- 2026-12-12 (review round 1): the line about a cap and a win by 1 is a link after the list of errors, not an entry in it, because it is not an error. It goes to the row itself, not to the cap field, since either setting could be the answer.
- 2026-12-12 (review round 1): a missing win-by or cap in an answer is read as 2 and none in `toMatch`, though the types say both are always there, because the app can meet a backend older than the snapshot.
