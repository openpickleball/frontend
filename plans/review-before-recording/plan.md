# Review a results file before it is recorded (issue #838, part 1)

**Status:** done

Risk tier: High. A mistake here can show the wrong match beside a result, or record other players' matches from a file nobody reviewed. It changes how every upload works, has async states, refreshes the schema and touches many files.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the page reuses Section, Table, Badge, Alert and shadcn Tabs). dataviz (not applicable: no chart). django and its API, Celery and allauth skills (not applicable: the backend doesn't change). security-review (not applicable as a skill: the security finder covers it).

This run was autonomous. Brad has not reviewed this plan or the wording.

It builds on part 2 (`plans/uploaded-matches/plan.md`, frontend#902, merged), whose matches table it uses.

## Goal

An organizer who chooses a results file sees every match in it, with its problems, before anything is recorded. Then they record it, or cancel with nothing saved.

## Acceptance criteria

1. The upload form's button checks the file with `preview_results_file`. Nothing is recorded and nothing is stored by the app. A file that would fail as a whole, and every refusal, stays on the form with the words the app already has for it.
2. The review shows three tabs with counts from the answer: Ready, Duplicates, Can't record.
3. Each row shows both teams, the date and the game scores, read from the chosen file, its row number, and a badge in words. A row that would be recorded, or is a duplicate, has the winning team first. A row that can't be recorded names no winner and shows its cells as typed.
4. Every issue and warning is on the row in words. "Check name" and "Would be held" have their own badge, a row with both shows both, and one switch shows only the rows with a warning.
5. Rows are grouped by the file's event column, in the order each label first comes up, in each tab.
6. A bar with "Record N matches" and Cancel stays in view, above the tab bar, and says how many rows are left out. No focused control, `#anchor` or scroll target is hidden behind it. With nothing to record it has no Record button.
7. Record sends the very bytes that were reviewed, with the same options. A file or option that changes while the check is out drops the answer. After Record the upload's own report shows, whatever the review said.
8. Cancel sends nothing, forgets the file and goes back to the form, with the options as they were.
9. The rows of the file line up with the answer's by `row` and `sequence`, as the backend numbers them: quoted line breaks, blank lines, a byte order mark, CR, LF and CRLF. When one row of the answer doesn't line up, the review shows no team, date or score at all, only row numbers with their results and reasons.
10. No cell of the file is ever in an address, browser storage, a log, an error or another request than the upload's own. Cells show as text only.
11. Both the check and the recording can ask for a recent two-factor step. Cancel there keeps the form or the review as it was.
12. It works at 320px, with 200% text, with 1000 rows, with the keyboard, in both themes and in the Simple layout. No state is shown by color alone.

## What the API says

`POST /api/v1/organizer/events/{code}/results-files/preview` (`preview_results_file`), from `openapi/openapi.json` on the backend's `main` at `23880608` (backend#777, ADR 0155, not released). The same form as `create_results_file`. 200 with `ResultsPreviewOut`: `error` (code of a file that fails as a whole, then no rows) or null, `recorded`, `duplicates`, `failed`, `rows` (`ResultsRowOut`). `match` is null on a `recorded` row and on a duplicate of an earlier row of the file. Refusals are the upload's: 403 `reauthentication_required`, 404, 409 `change_window_closed`, 413, 422, 429.

A `failed` or `duplicate` row can have warnings too.

How the backend numbers rows (`apps/matches/csv_format.py`): `data.decode("utf-8-sig")`, then `enumerate(csv.reader(io.StringIO(text, newline=""), strict=True), start=1)`. Blank records count in `row` and are skipped. The first record that isn't blank is the header. `sequence` is the place among the match rows, from 1. The 22 columns (and `matchNumber`) are in a fixed order, checked by the backend, so the app reads cells by position. Cells are stripped with Python's `str.strip()`.

## Files that change

In `app/`:

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: `BACKEND_DIR` at a backend checkout of `23880608` or newer `main`, `pnpm api:pull`, `pnpm api:gen`. Only `ResultsPreviewOut`, the new path and descriptions differ from the snapshot here.
- `src/lib/domain/csv-rows.ts`: a `strip` like Python's, and `matchRecords(text)`: each match row as `{ row, sequence, cells }`. `countMatchRows` uses it.
- `src/lib/domain/results-file.ts`, `mappers.ts`, `index.ts`: `ResultsPreview` and its mapper.
- `src/lib/features/organizer/`: `services.ts` (`previewResultsFile`), `upload-form.svelte.ts` (check, review, record, cancel), new `review-rows.ts` (the join and the table rows), new `review-copy.ts` (every new string), `copy.ts` (the form's button and notes that change), `match-table.ts` and `components/match-table.svelte` (optional row number, a second badge, and a word other than "No winner" for a row that can't be recorded), new `components/upload-review.svelte` and `components/review-bar.svelte`, `components/upload-form.svelte`, `components/event-page.svelte`.
- `src/lib/ui/tabs/`: shadcn-svelte's Tabs, added with the CLI and restyled to our tokens, in the way of the other `ui` folders.
- `src/routes/layout.css`: the scroll padding for the bar.
- `src/lib/mocks/`: `results-csv.ts`, `results-files.ts`, `handlers/events.ts` (the preview).
- Tests beside each, `e2e/organizer-results-files.spec.ts` and each spec that presses "Upload results" in the form, `e2e/large-text.spec.ts`, `e2e/a11y.test.ts`, new `e2e/results-review.spec.ts`.
- `AGENTS.md`, `README.md` (what the mocks do).

## Design

**The snapshot.** On submit the form reads the chosen file's bytes once (`arrayBuffer()`), and from then on uses only those: one `new File([bytes], name, { type })`, sent for the preview and again for the recording, and the same bytes decoded for the table. A browser may read a file that changed on disk after it was chosen, so the chosen `File` itself is never sent. The file box decides which file is chosen: the form reads it at the press, on `change` and on `cancel`, because Chromium fires only `cancel` when a file fixed on disk is chosen again at the same path. The snapshot also fixes the options: `{ file, gameTarget, location }`, one frozen object passed to `previewResultsFile` and to `createResultsFile`. It lives in memory (`$state.raw`) and goes on Cancel, after a recording and when the page goes. The Event page already drops the form when the account or the Event changes.

**Decoding.** `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`. `csvRecords` drops one byte order mark itself, as `utf-8-sig` does. Letting the decoder drop one too would drop two (measured, see Proof). A file that isn't UTF-8 is still sent: the backend answers `not_utf8`, in the app's words. So the client checks stay what they were: no file, over 1 MiB, unreadable, over 1000 rows (when it can be decoded).

**States of `UploadForm`.** `review` is null (the form shows) or `{ sent, preview, rows }` (the review shows). `check()` sends the preview. When the answer lands and the form's file or an option isn't what was sent, the answer is dropped, with "You changed the file or an option while it was being checked. Check it again." After a cancelled two-factor prompt the form's messages come back, if they are about the same file and options. An answer with `error` puts `fileErrorCopy(error)` on the file field. `record()` sends `review.sent`. `cancel()` drops the review and the file and keeps the options. A press while something is out does nothing, Cancel included while the recording is out, because it couldn't promise that nothing is saved. Outcomes that arrive after the component is gone change nothing.

**The review takes the form's place** on the Event page, and the Uploads and Matches sections below it wait until it is over. They are made again after Cancel, so Uploads is fresh after a recording whose answer was lost. No address changes: a reload or Back drops the review, and nothing was saved.

The review, top to bottom: a `Section` titled "Check your matches" (focus goes to it when it opens); "Nothing is recorded yet." (gone after a recording that got no clear answer); the file's name, game target and location; an alert for a refused recording; the tabs; the panel of the tab that is on (only that one is in the page); the bar.

**The join** (`review-rows.ts`, pure). `matchRecords` of the snapshot and the answer's rows must have the same length and, at every index, the same `row` and `sequence`. If not, nothing from the file is shown: the review says so and lists "Row N", the badge and the reasons. Never a partial join.

**A row's values.** Teams: for each slot with a name or an ID, the name, or the ID as typed when there is no name. Joined as `teamNames` joins them. A team with no slot filled reads "No player", an empty date "No date" and a row with no score "No scores". For a `recorded` or `duplicate` row whose games all read as whole numbers, the winner is the team with more games won, which is what the backend's best-of rule gives (the last game decides). The points are the numbers read. Anything else (a failed row, or a game that doesn't read as numbers) has no winner: team A, then team B, each game as typed, with an empty cell as "?" . The date goes through `formatDate`, which gives back a text it can't read. A shown cell is cut at 100 characters with "…", because one cell can be 1 MiB. An event label is cut at 200, the most the backend takes, so two valid labels never look the same. The table's "No winner" text is wrong for a failed row, so the row carries its own lead text, "Can't record" rows having none. No row of that tab has a winner, so its table has one Teams column in place of Winners and Losers. A long typed date or score wraps.

**Badges.** Ready; Check name (`name_mismatch`); Would be held (`possible_duplicate`); Duplicate; Can't record. A ready row with a warning shows the warnings' badges and not "Ready". An unknown warning code shows "Check this row". Notes are `issueText` of each issue, then "Warning" and `issueText` of each warning: the backend's own messages, as the report shows them.

**Tabs.** Bits UI Tabs, each named with its count, "Ready (2)". They wrap at 320px. The first tab on is Ready when it has rows, else Can't record, else Duplicates. An empty tab says so in a sentence. The panel is a tab stop, and Tab or Shift+Tab onto a tall one shows its first rows (`lib/ui/tabs/show-start.ts`), because the browser alone shows its middle. A click, focus on something in the panel, and coming back to the window move nothing. "Only rows with a warning (N)" is a `Switch` over the Ready tab's table, only when there are both kinds.

**The bar** is `position: sticky` at the bottom of the review, above the tab bar where there is one (none from `lg` and none in the Simple layout). It has "Record 2 matches", Cancel, and "1 row will be left out." It says how high it is through a custom property that `layout.css` adds to the root's scroll padding, read from the element, since it wraps. When it and the tab bar under it would cover more than a third of the window (large text, a phone on its side) it isn't sticky and adds no padding.

**After a press of Record.** Taken: the app goes to the report, as before, and the report is what counts. Refused: the review stays, with the reason in the alert, which gets focus. After a network or server error the app can't tell whether the file arrived, so it says "We can't tell if your matches were recorded. Cancel, then look under Uploads before you try again." When a later press is clearly refused, the alert says the refusal and keeps that advice. Once the Event is closed and Cancel is gone, the advice is "Open this Event again from Organize, then look under Uploads." A recording that the backend refused before the two-factor prompt could open (`two_factor_unread`) was not sent, so it only gives its reason. A closed window (409) or a file that was taken without a readable answer takes both buttons away, and "Back to Organize" is in their place, with nothing said of rows left out. `AccountChanged` changes nothing. When the report's page doesn't open after a recording, the form comes back with no file, and Uploads has the report.

**Mocks.** The preview answers from the same `processResultsCsv` as the upload, in the same order of checks, and writes nothing to the store. `match` is null where the schema says so. The mock also gains the `possible_duplicate` warning (same teams and date as a stored match with other scores that the file doesn't list) and the score checks the app's own rules can already do (`checkMatch`), so a bad score fails there as in the backend.

## Order of work

1. Schema, domain (`matchRecords`, `ResultsPreview`), mock.
2. `previewResultsFile`.
3. `review-rows.ts`.
4. `UploadForm`'s states.
5. Table additions, Tabs, the review, the bar, the page.
6. e2e, docs.

Each step: a failing test, then the code. Commit each step.

## Risks

- **The wrong match beside a result.** The numbering is proven against Python's own `csv` module (Proof), and the join is all or nothing.
- **Recording something else than was reviewed.** One snapshot of bytes and options is used for both requests, with a test that changes the form's file and the original file in between.
- **A cell leaking.** No storage, no log, no address. A test searches the storage, the console and every request but the two uploads for a name of the file.
- **Every spec that uploads changes**, because an upload is two presses now.
- **Release order.** Part 2 is merged. The app's release still waits for a live backend with `preview_results_file` and part 2's operations.

## Not in this change

- Editing or leaving out a row in the app (the issue leaves both out).
- Win by and score cap as options: the form doesn't have them today, and both requests use the backend's defaults. Added later in `plans/results-file-rules/` (frontend#956).
- The Back button closing the review. It leaves the Event page, and nothing was saved.

## Proof

| Criterion | Proof |
| --- | --- |
| 1, 11 | service tests against the mock, form tests for each refusal, e2e with an old two-factor step for both presses |
| 2 to 5 | unit tests of `review-rows.ts`, component tests of the review |
| 6, 12 | component tests, e2e at 320px, 200% text, 1000 rows, a Tab walk with the bar, axe in both themes |
| 7, 8 | form tests (bytes compared, changed file, changed option), e2e where the report differs from the review |
| 9 | a committed fixture of texts with the rows Python's `csv` gives, compared with `matchRecords`; a mismatch test |
| 10 | e2e that searches storage, console, address and requests |

Measured on `origin/issue-838-uploaded-matches` (2d4c0434): 150,000 random texts of quotes, commas, CR, LF, CRLF, byte order marks and Unicode spaces, read by Python 3.13 as the backend does and by `csvRecords`. Of the 102,087 that Python accepts, 1,630 differ, and the ones looked at all start with two byte order marks, of which `TextDecoder` drops one and `csvRecords` the other. With `ignoreBOM: true` the difference is 0.

Built and measured:

- `matchRecords` against Python 3.13 on 200,000 random texts: Python accepts 125,504, and every row, sequence and cell is the same. The committed fixture (`csv-rows-fixture.json`, made by `csv-fixture.py` in this folder) has 22 named texts and 400 of the random ones.
- 1000 rows in Chromium with a 4x CPU slowdown: about 0.15 seconds from the answer to the table, and 0.4 seconds to change to a tab with 500 rows.
- The last check found that Tab onto a list of 200 rows showed rows 100 and 101. Fixed with a test that failed first (`e2e/results-review-panel.spec.ts`), in Chromium and WebKit.
- The review of the finished change found six more defects, each fixed with a test that failed first: a fixed file chosen again was ignored, a refusal hid the advice after a lost answer, a cancelled check hid the form's messages, long labels were cut too short, the mock didn't hold a match its report called held, and a recording that never left counted as unclear.
- The live drive found two defects, each fixed with a test that failed first: the file box went back to "No file chosen" at the press while the form still held the file (`Input`'s bound value), and the review still said "Nothing is recorded yet." after a recording whose answer was lost.
