# Show an upload's matches after they are recorded (issue #838, part 2)

**Status:** done

Risk tier: High. An organizer can void up to 1000 other players' matches in one press (the backend decides who and which), it needs a recent two-factor step, it polls a background job, and it adds a route and a schema refresh.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the page reuses Section, Table, Badge, Dialog and the void dialog). dataviz (not applicable: no chart). django and its API, Celery and allauth skills (not applicable: the backend doesn't change). security-review (not applicable as a skill: the Phase 5 security finder covers it).

This run was autonomous. Brad has not reviewed this plan.

## Goal

An organizer can open a past upload, see each match it recorded as it stands now, see why rows failed, and void a wrong upload in one action.

Part 1 of the issue (the review before recording) waits for backend#760. The table built here takes plain rows, so part 1 can use it.

## What the API says

From `openapi/openapi.json` on the backend's `main` at `4103979c` (backend#762 and backend#761, not released).

- `list_event_results_files`: `GET organizer/events/{code}/results-files`, newest first, `limit` (20, at most 100) and `offset`. Items: `code`, `status` (`pending`, `done`, `failed`), `error`, `created_at`, `processed_at`, `recorded`, `duplicates`, `failed`, `can_read_report`. A pending file counts the rows so far.
- `list_event_matches` with `results_file`: only that file's matches, in the order of the file. Unknown for this Event: 422 on `query.results_file`. Each match has `event_label`, empty when there is none. A corrected match stays as `voided`, and its replacement is not in this list.
- `get_results_file`: the uploader only, 404 for anyone else.
- `void_results_file`: `POST organizer/results-files/{code}/void` with `reason` (1 to 1000), 202 with the run. Refusals: 403 `reauthentication_required` before any lookup, 404, 409 `change_window_closed`, 409 `conflict` while an earlier void runs, 422. It works in the organizer's trial, where only a match still waiting for confirmation is voided. It works on a pending file, which then fails with `voided`.
- `get_results_file_void`: `status` (`running`, `finished`), `total`, `voided`, `already_voided`, `refused`, `corrected_matches`, `created_at`, `finished_at`. 404 until a member voided the file.
- Any member of the verified organizer with two-factor may do all of it except read the report. There is no read of a single file's summary.

## Acceptance criteria

1. The Event page has an Uploads section between the upload form and Matches: newest first, 20 at a time with Newer and Older, and loading, empty, past the end and error states of its own. A failure there never hides the form or the matches. Each row shows when the file was uploaded, its counts (recorded, duplicates, failed) and, in words, whether it is still being checked or failed as a whole. The row opens the upload.
2. `/organizer/events/{code}/uploads/{file}` shows the upload to any member: when it was uploaded, the counts from when it was processed, and the counts of its matches now by status (Confirmed, Pending, Disputed, Voided). The second set is counted from the matches, never from the file. Trail: Organize › Event › Upload.
3. All of the upload's matches (up to 1000) show in one table, in the order of the file, grouped by the file's event column. Each row has the winners, the losers, the date, the game scores and a badge in words with the status now. The winners come first and their column says so. A match with no winner says so and names the teams without calling either the winners. The row links to the match's organizer page, where it can be corrected or voided. With no labels there are no group headings.
4. The rows that failed show under the matches for the uploader, with the row number and each reason in words. Another member sees how many failed and that only the member who uploaded the file can see why, and no request for the report is sent. No name shows for a failed row.
5. States: a file still being checked (with Check again), a file that failed as a whole (with the reason), a file with only failed rows, a file with no recorded match, a file that isn't one of the Event's (not found), loading, and an error with Try again.
6. The results file report links to its upload page.
7. "Void this upload" shows while the change window is open and a match that isn't voided, or a file still being checked, is left. After the window one sentence says why it can't be voided. It opens a dialog that says up to how many matches it voids (for a file still being checked, the matches recorded from it so far, with no number), that voided matches don't count and their players are told, and asks for a reason, with the note that it is kept for good and must not name a player.
8. The dialog also says, only when it applies: that a match played more than 30 days ago can't be uploaded again and is better corrected; and that in the organizer's trial only matches still waiting for confirmation are voided and none can be corrected. It always says to wait until the void has finished before uploading the right file.
9. Every void asks for a two-factor step when the backend wants one, keeps the reason on Cancel, and sends once more after it. Each refusal has its own message next to the reason and takes focus. After an answer that got lost, the app reads the void's state and shows it when a new one started, and otherwise says that it can't tell.
10. After the 202 the page shows how far the void is and reads it again until it has finished, with Check again after five minutes. A void started earlier, or by another member, shows the same when the page opens. When it has finished, the page says how many were voided, were voided before, and were left as they are and why, links each corrected match that still stands, says the right file can be uploaded now, and reads the matches again.
11. An answer for an account, Event or file that the page has left changes nothing. Non-members and members without two-factor get what they get on the Event page today, and no organizer request goes out for them.
12. The member's own copies of the upload's matches and the bell's count follow a finished void, in this visit or when the upload page opens again.
13. An upload to an Event that ended more than 30 days ago is refused (409 `change_window_closed`). The form says so in plain words and offers no other try.
14. A player's page of a voided match, and the text of its dispute, no longer promise that the organizer settles the dispute: for a match recorded in the trial nobody can. The same goes for the text above a player's disputed voids and for the notification and push of a disputed void. The words for a file that failed with `voided` no longer say that a moderator did it.
15. Nothing here says that a match counts, only its status, because a confirmed match can be on hold. No state is shown by color alone. Nothing is kept in browser storage.
16. Everything works at 320px, at 200% text, with the keyboard alone, in both themes, with no sideways page scroll and no WCAG 2.1 AA violation, and with 1000 matches.

## Files that change

All under `app/` unless said otherwise.

- `src/lib/api/schema/open.json` and `generated/open.d.ts`: no change left. PR 891 brought the backend's snapshot at `068417e1`, which has everything in the one at `4103979c` that this work was built on.
- `src/lib/domain/`: `EventMatch.eventLabel` (string, empty for none), `UploadSummary` and `UploadVoid` types beside `ResultsFile`, and their mappers. An unknown status is a `MappingError`, as for `ResultsFile`.
- `src/lib/features/organizer/services.ts`: `listEventUploads`, `findEventUpload` (pages the list, as `findEventMatch` does, matching with `looseCode`), `listUploadMatches` (every page of 100, one after the other, at most 10), `getUploadVoid` (null on 404) and `voidUpload`. Reads go through `forThisAccount` and `readOrRefresh`, and the void also through `withReauth` with `stepUp()`.
- `src/lib/features/organizer/poller.svelte.ts`: the timing, account and error rules of `ResultsPoller`, made generic. `ResultsPoller` keeps its public shape on top of it, and its tests stay as they are. `VoidPoller` (`void-poller.svelte.ts`) follows a void.
- `src/lib/features/organizer/paged-list.svelte.ts` and `components/page-nav.svelte`: the read, turn and focus logic of `EventMatches`, shared with the Uploads section. `EventMatches` keeps its behavior and its tests.
- `src/lib/features/organizer/components/`: `event-uploads.svelte` (the section), `upload-page.svelte` (the page body: `EventLookup`, `LookupGate`, then the upload), `upload-matches.svelte` (its content), `match-table.svelte` (the table), `failed-rows.svelte`, `void-upload.svelte` (the button, or why it is not there), `void-upload-dialog.svelte`, `reason-dialog.svelte` (shared with `void-dialog.svelte`), `void-progress.svelte`.
- `src/lib/features/organizer/`: `upload-copy.ts` (every string), `upload-rows.ts` (matches to table rows, groups and status counts), `match-table.ts` (the plain rows), `event-match-copy.ts` (the trial refusal now says "one by one"), `change-window.ts` (`windowClosed(event)`, used by `changesBlocked` too), `event-match-problem.ts` or a sibling for the void's refusals, `index.ts`, `copy.ts` (the `voided` file error), `event-match-answers.ts` and `event-lookup.svelte.ts` (the new `eventLabel`), `results-report.svelte` (the link).
- `src/routes/organizer/events/[code]/uploads/[file]/+page.svelte` and `+page.ts`, guarded as the Event page is, and the Event page's route, which passes the section in as it does `EventMatches`.
- `src/lib/features/organizer/components/upload-form.svelte` and `event-matches.svelte`: their buttons wrap, so the Event page fits at 200% text.
- `src/lib/features/organizer/upload-form.svelte.ts`: the refusal of an upload to an Event that closed.
- `src/lib/features/matches/status.ts` and `src/lib/features/notifications/copy.ts`: the words of a void's dispute.
- `src/lib/mocks/`: `results-files.ts` (the list), `results-file-void.ts` (the void and its progress), `events.ts` (the change window), `event-matches.ts` (`status` and `results_file` filters, file order, `event_label`), `results-csv.ts` and `store.ts` (the label), `handlers/events.ts`, `validation.ts`.
- `AGENTS.md`, `README.md` if it lists the mocks, `e2e/`, `src/routes/routes.test.ts`.

## Design

**The table** (`match-table.svelte`) takes rows with plain values: a key, an optional `href`, the two teams' names, which one won or none, the date, the scores, a badge (label and variant), and notes in words. It knows no `Match` and no service. Part 1 can then pass rows it read from the chosen file, with "Check name" as the badge and the reason as a note. Notes render under the row's other values, never behind an icon. Part 2 passes none.

It is the shared shadcn `Table`. From a container width of `@xl` (36rem) it is five columns. Below that each row is a block with a small visible label before each value, so nothing is off the side of a phone. The container query grows with the text, as the top bar's does, so it isn't a new breakpoint. A `display` change takes a table's roles away in some browsers, so the elements carry their roles. The column heads stay for a screen reader and the small labels are hidden from it. The link is on the winners' names (for a row with no winner, the first team's), with an accessible name that has both teams and the date.

**1000 rows.** The app reads every page (10 at most) and draws each row as plain markup, as the report does. The per-status counts need all of them anyway. The matches of a file are never deleted and keep the file's order, so the pages line up.

**The void's state** belongs to the page: one `VoidPoller` per account, Event and file. It reads once when the page opens. `voidUpload` reads the state right before each send, the one after a two-factor step too. After a network error or a 5xx it reads the state again, and a run with another `created_at` than before the send means that the void started. When the read before the send fails, nothing is sent, and the page says so. A 409 `conflict` reads the state and shows the void that is running.

**After it has finished**: a finished run that the page has not handled (another `created_at`) is handled once, whether or not the page saw it running. Only one that the very first read finds is taken as over before the page opened. Handling it drops the copies in `matchCache` of the matches the page knows that the member played in, calls `needsYou.refresh()` and reads the upload and its matches again. After every load, whatever caused it, a copy with another status than the fresh match is dropped too, with a `needsYou.refresh()` if there was one. Check again on a file still being checked reads the void's state too, because another member can have voided it.

**A final refusal** takes the button's place, with focus and the two-factor link when it has one. After a 409 `conflict` the button comes back once the other void is over.

**Not sure of the state.** `VoidPoller` alone decides whether the void's state is known. `sure` is false before the first answer, after a failed read, after the account left, from a 409 `conflict` until the next answer, and from a send with no clear answer (a network or server error, or a cause the app doesn't know) until the next answer. Both of those sends call `readAfresh()`, which drops a read that is out and reads at once, whether the dialog is then sent again, cancelled or left open. `VoidNotSent` doesn't, because nothing started. `unread` is true once a read has failed for good and until one works.

What the page shows, where "result" is the box of the void it holds. "Left" means that a match isn't voided yet or that the file is still being checked. A file that is done and one that failed show the same.

| Void held | Read | Something left | Nothing left |
| --- | --- | --- | --- |
| none | first one out | the section, no button | nothing |
| none | good | the button | nothing |
| none | failed | couldn't check, Try again | couldn't check, Try again |
| older, finished | ordinary one out | result, "upload the right file", the button | result, "upload the right file" |
| older, finished | out after an unclear send or a 409 | result, the section, no button | result |
| older, finished | good | result, "upload the right file", the button | result, "upload the right file" |
| older, finished | failed | result, couldn't check, Try again | result, couldn't check, Try again |
| running | out or good | how far it is | how far it is |
| running | failed | how far it was, with Check again in that box | the same |

A final refusal, a closed window, or nothing this member may void puts its sentence in the button's place, and "couldn't check" stands above it. After the window has closed, no result says "upload the right file". While Try again reads, "Checking whether this upload is being voided…" stands in for the message.

After an unclear send the dialog stays open for another try, and a second try that never went out still says that the app can't tell. The dialog closes, with focus on the result, once it has nothing more to send: when the read finds a running void, or when the state is known and the fresh matches leave nothing that this member may void (none left, the trial, a dispute of a match they played in, or a closed window). Until those matches have landed it stays open. On Cancel focus goes to the button, or to the section while the state isn't known.

The limit: the backend stores the run in a transaction that ends before it answers the POST (`void_results_file` in `apps/matches/api.py` at `4103979c`), so one good read after any answer is enough. A request that is still on its way when the network fails can start a void after that read. The page then shows the old state until it is read again, and a second send gets the 409 while that void still runs. After it, a second one voids nothing twice, but its reason is kept too.

**The count in the dialog** is "up to N", except for a file still being checked, whose matches the page may not all have: matches not voided yet, leaving out a disputed one the member played in, and in the trial only the pending ones. The backend can still refuse some, for example a match recorded in a trial that has ended, which the API doesn't show.

## Order of work

1. Schema, types, mappers and mocks, with tests against the mock in the backend's order of checks.
2. `poller` and `paged-list`, extracted with the existing tests green and unchanged.
3. Services.
4. The table, its rows and groups.
5. The Uploads section, the upload page and its states, the report's link, the trail and the route.
6. The void: dialog, refusals, progress, end.
7. The words of a void's dispute, and the file error.
8. e2e, `AGENTS.md`.

Each step: a failing test, then the code. Commit each step.

## Risks

- **A void of the wrong upload.** It can't be undone in one press. The dialog names the upload by its date and says how many matches, and a reason is required.
- **A void sent twice.** The backend refuses a second one while the first runs, and one after that voids nothing twice.
- **The extraction from `ResultsPoller` and `EventMatches`.** Their tests don't change, which proves it.
- **Release order.** The app must not be released before a backend with `list_event_results_files`, the `results_file` filter and `event_label` of `list_event_matches`, `void_results_file` and `get_results_file_void`. The PR is held for it.
- **PR 886** refreshed the same schema files and merged first. This branch was rebased onto it, with the schema of backend `4103979c`, which has all of its paths and schemas.
- **PR 891** brought a newer whole snapshot (`068417e1`, which contains `4103979c`) and merged first. This branch was rebased onto it and keeps that snapshot.

## Not in this change

- Part 1: the review before recording (backend#760).
- Filtering the table by status. The counts and the badges in words are there, and the browser's search finds a status.
- Warnings on recorded rows. They stay in the uploader's report, which the page links.
- A link from a match's page to its upload.

## Proof

| Criterion | Proof |
| --- | --- |
| 1, 5 | component tests of the section and the page, one per state |
| 2, 3 | unit tests of `upload-rows.ts` (groups, counts from matches, no winner), component test of the table, 1000 rows included |
| 4 | component test as uploader (reasons shown) and as another member (no request for the report) |
| 6 | component test of the report |
| 7 to 10 | service tests against the mock, component tests of the dialog and the progress with fake timers, e2e with a real two-factor step |
| 11, 12 | service and component tests with an account change and a late answer, as the event-match tests do |
| 13 | component test of the form, mock test of the order of the refusals |
| 14, 15 | copy tests |
| 16 | e2e at 320px and 200% text, axe in both themes, keyboard |

The live drive must show, against the mocks at 320px, Pixel 7 and 1280px in both themes: an upload with recorded, duplicate and failed rows; the same upload as another member; a file with only failed rows; a match corrected and then its upload; a void with the two-factor step cancelled and then confirmed; a void in the trial; a lost answer; a void already running; the window closed; and 1000 matches.

The default branch before the change: `pnpm test` in `app/` on `a6837efb`, 988 files and 9224 tests pass. No planned test says that two inputs behave alike or that a phrase the default branch has is absent, apart from the words in criterion 14. `grep -n "event's organizer" src/lib/features/matches/status.ts` on `a6837efb` finds the promise in `disputeCopy` ("asks the event's organizer to look at the void again") and `voidedCopy` ("The event's organizer can settle it until"), and `copy.ts` has "An OPEN Moderator voided this upload's matches."

Results on 2026-12-22, at `e70dc397`. The gate passed: generated types unchanged, format, lint, check, 998 test files with 9345 tests, a build with the mocks off, `check:build`, 1078 e2e tests and 6 PWA tests.

The live drive was a Playwright script with Chromium against `PUBLIC_API_MOCK=all pnpm dev`, with made-up matches put in the mock's state. The first item ran at 320px, 412px (the Pixel 7's width) and 1280px in both themes. The others ran at 412px in the dark theme, unless they say otherwise.

- Recorded, duplicate and failed rows: the Uploads section, the upload page, the dialog and the finished void had no sideways scroll, no axe WCAG 2.1 AA violation and no page error.
- Another member: "2 rows failed. Only the member who uploaded the file can see why.", with no request for the report and no link to it.
- Only failed rows: "This upload recorded no matches.", the two rows with their reasons, and no void button.
- A corrected match: the upload showed 1 voided. The void then said 3 voided and 1 voided before, and its link opened the corrected match, still confirmed.
- Two-factor: Cancel kept the reason and showed no error. After the code, the void ran, and the finished message had the focus.
- The trial: the dialog said up to 1 match. 1 was voided and 3 were left, with the reason. A sentence then took the button's place.
- A lost answer: when the void had started, the page followed it to the end. When it hadn't, the dialog said "We can't tell if the void started." and kept the reason.
- Already running: the refusal said so, and the page then followed that void. A page opened while a void ran showed "2 of 4 matches done." and then the end.
- The window closed: a sentence and no button.
- 1000 matches: all rows drawn in about 2 seconds at 320px and 1280px, with no sideways scroll. At 1280px, a void of all 1000 finished.
- A CSV file uploaded through the form at 320px, then "See this upload's matches": both good rows in file order, winners first, and the bad row with its reason.

The drive found two faults, fixed in `e70dc397`: a score broke after its hyphen in the 1280px table, and "This upload was voided" stood above matches that were left.

The Event page scrolled 32px sideways at 320px with 200% text, because the labels of "Upload results" and "Add a match" didn't wrap. The default branch has the same fault. Both wrap now, and `e2e/large-text.spec.ts` checks the whole Event page, also with the upload form's notes open and no file chosen.

After the rebase onto `7685bff3` and the review's first fixes, at `88f64adf`: generated types unchanged, format, lint and check passed, with 1003 test files (9417 tests) and 1081 e2e tests. The live drive was not repeated.

After the second review round, at `2b3de61c`: format, lint and check passed, with 1009 test files (9443 tests) and the 85 e2e tests of the uploads, breadcrumbs, large text, void disputes, results files, Event matches and Events specs. The rest of the e2e tests, the build with the mocks off, `check:build` and the PWA tests were not repeated. A live drive of the changed paths, in the dark theme at 412px unless it says otherwise, with no page error where it looked for them:

- A 409 for a void that was over already (the drive gave the 409, because the mock starts a new void then): after Close the page said "4 matches voided.", the table and the counts showed 4 voided, and the button was gone.
- A file still being checked, at 320px in both themes: the dialog gave no number. Another member's void was found on Check again, the button went, and the counts followed at the end. With no match yet the page said "No matches recorded yet."
- A final refusal, at 320px in both themes: the 30 days ended while the dialog was open. The reason took the button's place, with focus. The two-factor link of a refusal is in component tests only.
- The read before the send failed: "The void wasn't sent.", and no POST went out.
- A file with a row labelled "No label" and one with no label: two groups with that heading.
- The trial: 1 voided and 3 left, with the reasons, and the Event page said that matches can't be added or changed one by one.

After the fix of a hidden failed read: format, lint, check, the 1008 tests of the organizer feature and routes, and the 7 e2e tests of the uploads passed. The live drive, at 320px in both themes, with an older finished void on screen and a void by another member: the mock answered 409, and the drive made the read after it fail with a 500. After Close the section said "We couldn't check whether this upload is being voided.", with focus, Try again and no button, and "upload the right file" was gone. Try again showed the other void's result, and the button came back.

After the last review round, on `8b9531c2` (the commits named above are from before this rebase): format, lint, check, 1018 test files with 9489 tests, and the 43 e2e tests of the uploads and large text passed at `9e0fcf6a`. Three component tests were added after that, and their file passes. A build with the mocks off, `check:build` and `check:size` passed (Sign in 198.1 KB of 203, Home 223.0 KB of 228). The other e2e tests and the PWA tests were not repeated.

A live drive at 320px and 1280px, in both themes, with no axe violation, no sideways scroll and no page error:

- A send whose answer was lost, with every read after it failing and an older finished void on screen: after Cancel the page said once that it couldn't check, with Try again and focus in that section, and showed no button and no "upload the right file". Try again showed the void running, with focus, and then 4 voided.
- A first read that failed with nothing left to void: the same message. A second failure showed it again, and then Try again showed the void's result, with focus.

After the fix of the dialog for "up to 0 matches", rebased onto `e832de9b`, at `43a615c1`: generated types unchanged, format, lint, check, 9630 tests and the 64 e2e tests of the uploads, large text and breadcrumbs passed. The other e2e tests, the build with the mocks off, its two checks and the PWA tests were not repeated.

A live drive at 320px and 1280px, in both themes: an organizer in its trial, an upload with 1 pending and 3 confirmed matches, and a void whose answer and next read were lost but which had finished by the read after that. The dialog closed by itself, focus went to "1 match voided. 3 were left as they are.", and the section said that the trial leaves nothing to void. No axe violation, no sideways scroll, no page error. The dispute and the closed window are in component tests only.

The whole gate then passed at `f6ebb23f`: generated types unchanged, format, lint, check, 1025 test files with 9630 tests, a build with the mocks off, `check:build`, `check:size` (Sign in 198.1 KB of 203, Home 223.0 KB of 228), 1086 e2e tests and 7 PWA tests.

A new verifier then checked the criteria against the running app with the mocks, at 320px, 768px and 1280px in both themes, and at 320px with 200% text. It found no wrong void, no lost or wrong data and no page that can't be used, and one small fault, the first item below. Nothing was run against a real backend, in WebKit or with a screen reader.

## Known leftovers

- At 320px with 200% text, the "Void this upload?" dialog is wider than the screen (389px), because "Void the upload" doesn't wrap, so its lines are cut off until the dialog is scrolled sideways. The dialog for one match does the same. The page behind it doesn't scroll sideways. The results file report scrolls 83px there, because of "Upload a fixed file". frontend#862 is about pages like these.
- After a lost answer the dialog still says "Reload this page before you try again", though the page now checks by itself. If matches this member can void are left once the void is known, the dialog stays open with that text.
- While the app tries again after a network error (about 2.5 seconds), the button can go before the page says that it couldn't check.
- After a send with no clear answer and then one that finds a void already finished, focus can go to the button instead of the result.

## Decisions

- 2026-12-22: "Void this upload" is part of this change. It shares the page, the table and the poller, so leaving it out would save little review.
- 2026-12-22: the upload has a page under its Event, beside the report at `/organizer/results-files/{code}`. The report is for its uploader only and follows the file while it is checked. Its address has no Event, which any other member's read needs.
- 2026-12-22: the existing status words are kept ("Pending" for a match that waits), so an upload and the Event's Matches section say the same.
- 2026-12-22: `void-dialog.svelte` and `void-upload-dialog.svelte` share `reason-dialog.svelte` (the reason, the send, a refusal and focus), instead of a second copy of the same form. The void dialog's tests didn't change.
- 2026-12-22: when matches are left but this member can void none of them (in the trial with only confirmed ones, or only disputed ones the member played in), a sentence says why, instead of a dialog for "up to 0 matches". The button and the sentence are in `void-upload.svelte`.
- 2026-12-22: "Void this upload" waits until the void's state is known, because another one may be running. A failed read says so, with Try again.
- 2026-12-22: what a finished void changed is worked out from the void's `created_at` and the matches as they are now, not from what the page happened to see before. The first design missed a void that was over by the time the app read of it.
- 2026-12-22: "Void this upload" sits above the matches, not under them, because an upload can have 1000.
- 2026-12-22: the finished void's title is "The void finished" and the date, not "This upload was voided", because some of its matches can be left as they are.
- 2026-12-22: a refused upload to a closed Event shows `CHANGES_CLOSED`, the words the Matches section uses, and Back to Organize instead of Upload results. Before, it said to reload the page and try again, which can't work.
- 2026-12-22: the notification of a disputed void goes to the players who didn't dispute it and to the members who may settle it. So it says "For some event matches, the event's organizer can settle the dispute.", which is true for both. The match page shows a member who may settle it how.
- On 2026-12-22 Brad chose one more round to fix both defects, then a pull request on hold for the backend release (his answer is recorded on issue #838). He has not reviewed this plan or the wording.
- On 2026-12-22 Brad approved fixing the dialog for "up to 0 matches" after a lost answer, and one last review (his answer went to the coordinating session, after the question on issue #838). He has not reviewed this plan or the wording.
