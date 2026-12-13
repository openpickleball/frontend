# Say that a match must be recorded within 30 days (issue #616)

**Status:** done

Risk tier: Medium. It stops the app's main form from sending some matches, and the limit depends on the day in UTC.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: no new look).

## Goal

The backend will refuse a new match played more than 30 days ago. A player should learn that at the date field, not after filling in the whole form.

## What is true today

Read from the backend's `main` (ADR 0133, not released yet; the latest release is `v0.1.3`).

- A new match is refused with a 422 on `played_on`, code `too_old`, when it was played more than 30 days before today, by the UTC date. Day 30 is accepted. The text is "A match must be sent to OPEN within 30 days of the date it was played."
- It covers a player's report, a match an organizer adds, and each row of a CSV file, which is judged by the day the file was uploaded.
- A correction may keep the match's date, however old. It may move the date only to one that was in time when the first match in its chain was recorded. The app doesn't know that day.
- `validateMatch` checks a date only for being in the future, and runs for new matches, corrections and the mock alike. The form adds its own check against the player's today.
- A queued match the backend refuses stays on the device, and the notice shows "Some details weren't accepted." and the backend's text, with "Fix and record again" and "Delete".
- `dateHint` warns about a date more than 25 years ago.

## Acceptance criteria

1. On Record a match, a date more than 30 days before today in UTC shows an error under the field and in the summary, and nothing is sent or queued: "A match must be recorded within 30 days of the day it was played." Day 30 is accepted, and the date picker starts at that day.
2. The same holds for an organizer adding a match. The event's own dates still apply: the picker starts at the later of the two days, and a date that is too old shows only this error.
3. A player's correction, an organizer's correction and a settle are never refused by the app for an old date. When the backend answers `too_old`, its text shows at the date field, as other answers do.
4. The limit is worked out again when the date field is used and when the form is sent, so a form left open past midnight is right.
5. A queued match the backend refuses with `too_old` says: "It wasn't sent in time. A match must be sent within 30 days of the day it was played." and "If the date is wrong, fix it and record the match again." Both buttons stay.
6. A queued match that is already too old opens to fix with its date error showing.
7. The organizer's CSV upload help says: "Upload each match within 30 days of the day it was played." The add form says the same for one match. A report row with `too_old` reads clearly.
8. The mock refuses new matches and CSV rows as the backend does, and follows the backend's rule for corrections.
9. A draft or queued match with an old date is kept as it is. Nothing is deleted or changed for the player.

## Design

- The rule lives in `domain/scores.ts`, as a function for the earliest date and an optional `earliest` input to the check. Without it nothing is checked, so a path that corrects a match can't refuse an old date by accident.
- The limit is on by default in the record form, and the mock checks every new match, so a new form or a new mock route has it without asking. `submitMatch` and `queueMatch` don't check it: code that calls them without the form gets the backend's answer instead.
- The app words the rule itself where it checks first, and passes on the backend's text elsewhere. The shared check gives the backend's text, as its other rules do, so the mock answers with it. The record form swaps in its own words.
- The date field shows one message about the age. When the form's own check refuses the date, the backend's answer about the same date is left out.

## Order of work

1. The rule and the mock, tests first.
2. The record form: new match, organizer's add, corrections.
3. The refused notice, the CSV help and the add form's note.
4. One e2e test, and the docs that say the backend has no age limit (`plans/offline-match-queue/plan.md`).

## Risks

- **Tests with fixed dates.** Many use dates in November 2026, which are passing the limit now. A test that records a new match sets its own clock or date, and checks what it did before. One test changes meaning: see Decisions.
- **UTC against the player's day.** The limit counts UTC days as the backend does, so near midnight the first day in the picker can be one off from the player's own count.
- **Order of release.** Until the backend releases the rule, the app is stricter than the backend. That is safe: it refuses nothing the next release would accept.

## Not in this change

- A warning while a match waits offline that its 30 days are running out.
- Any change to how long a queued match stays on the device.
- "reads the same for a member who played" in `event-matches.svelte.test.ts`, which will fail by itself once its fixed dates are old enough. The limit has no part in it.

## Decisions

- 2026-12-13: the project owner approved this plan.
- 2026-12-13: "Check the year" (`dateHint`) now shows only in a correction or a settle, since criterion 1 makes a date that old an error on a new match. The test "hints, without blocking, at a date long ago" used a new match, so it now uses a correction, with the same checks. A new test checks that the same date on a new match shows the error and no hint.
- 2026-12-13: "gives no hint for a recent date" in the same file checks where the hint starts, 2000-01-01. A new match with that date is refused and never gets a hint, so the test now uses a correction too.
- 2026-12-13: the project owner approved a shorter first line for the late notice, "It wasn't sent in time.", because the notice's title already says the match wasn't recorded. The two tests that hold the sentence, `queue-notice-too-old.svelte.test.ts` and `e2e/match-age.spec.ts`, changed with it.
- 2026-12-13: the device keeps the mark that a match came too late. A match refused before this change has no mark, and keeps the general words with the backend's text.
- 2026-12-13: the upload help also says that a row already recorded shows as too old, not as a duplicate, after 30 days. The backend checks a row's age before it looks for repeats.
- 2026-12-13: the project owner approved a one-line change to `e2e/match-age.spec.ts`. Since frontend#631 a typed code gets its player's name, and the Remove button is then named after the player, so the test finds the player by the code on their chip.

## Proof

Checked on 2026-12-13, against the mock. The backend has not released the rule, so nothing was checked against a real one.

- **Tests first.** 42 of the new tests failed before the code for them was written, each because the limit or its words were missing: 16 for the rule and the mock, 20 for the record form, 5 for the notice and the organizer's help, and the e2e test. The others guard what must not change, such as a correction with an old date.
- **After review.** 10 more tests failed first: 7 for the mark lost on reload, an impossible CSV date and the upload help, and 3 for the notice's new first line. The accessibility scan of the report failed once it checked for its recorded row, and passes with its clock set. The hint test fails when `>=` becomes `>` in `dateHint`.
- **Gate, in `app/`, on the code rebased onto frontend#631.** `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm build` and, after a build with `PUBLIC_API_MOCK=off`, `pnpm check:build` pass. `pnpm test`: 5619 passed and 1 failed, the rankings test "says the figures are demonstration ones, and never calls them OPEN rankings", which failed the same way before this change. `pnpm e2e`: 507 passed. `e2e/match-age.spec.ts` passed 20 times out of 20. Both suites needed a third run, with the machine under heavy load. In the first two, a few unit tests timed out or did not load, different ones each time, and the e2e test "Compare goes to the player's profile, then Players" (`breadcrumbs.spec.ts`) failed. That test reads the page before the player's name has loaded, and `main` without this change fails it too, 6 times out of 40.
- **Live drive.** The mock build in Chromium at Pixel 7, 320px and 1280x720, each in both themes, by touch or mouse and by keyboard. Every case passed in all six.
  - Days 29 and 30 are recorded. Day 31 is refused at the field and in the summary, and no request is sent. A typed date gets the same answer, and the browser's calendar stops at day 30.
  - With the browser at UTC+14 and at UTC-11, the first day moves at midnight UTC, not at the player's midnight.
  - A form left open past midnight UTC is refused when it is sent, without the date being touched.
  - An old draft opens with its date as it was, and is refused only when it is sent.
  - A match queued on day 30 and sent on day 31 shows the new notice, with the same words after a reload. One kept without the mark shows the general words. Either opens to fix with one message at its date, and is recorded once the date is right.
  - A player's correction, an organizer's correction and a settle keep an old date and save. A refusal from the backend shows its text at the date. For the last two the refusal was a faked answer.
  - An organizer's picker starts at the event's first day, or at day 30 when that is later, also for an event that has ended. A date that is too old and outside the event shows one message.
  - The CSV help shows the limit, and a report row that is too old reads "date: A match must be sent to OPEN within 30 days of the date it was played." A recorded row uploaded again is a duplicate, and after 30 days it is too old. 2026-02-30 is not a date.
  - axe found no WCAG 2.1 AA violation on the refused record form, the refused add form, the notice, the form opened to fix, the upload page and the report, and none of them scrolled sideways.
