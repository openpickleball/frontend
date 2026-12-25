# Put an organizer's work first on Organize and an Event (issue #870)

**Status:** active. Mocks only. Nothing is built until a maintainer approves them.

Risk tier: Low. This part adds a prototype, its pictures and this plan. No file under `app/` or `site/` changes.

Domain skills: none apply. The prototype uses the app's own components and tokens, so there is no new visual direction (`frontend-design`, `impeccable`: not applicable). `test-driven-development`: not applicable, because no code that runs in the app changes.

## Goal

An organizer who opens Organize or an Event on a phone sees their Events, their matches or the file field first, not notices, a form and a list of rules.

## Which form the mocks take

`design/simple-view.html` (#818, for the epic #757) is the precedent: a prototype in `design/`, opened through the `design` entry in `.claude/launch.json`, with a plan in the same PR that records the choice. This one is `design/organizer-work-first.html`. Earlier issues approved "from mocks" (#386, #390, #408) set the widths and themes (320 or 375, and 1280, black and ivory) but kept no mocks in the repository.

GitHub does not draw an HTML file, so the pictures that go in the issue comment are in `design/organizer-work-first/`. The comment links them at a commit.

## What is out of date in the issue

The audit was at `62e1c30e`. On `main` at `dca74048`:

- The pager with one page is only on the Events list. Matches and Uploads use `PageNav`, which hides then.
- The Event page also has Uploads, between the upload form and Matches (#838). The issue's order doesn't place it.
- Choosing a file starts a review before anything is recorded (#838). The form says so in one more line above the rules.
- The `matchNumber` notes are already in a closed `<details>`. The six rules and the two links are still open above the file field.
- Organize has a Clubs section at the end (#518), and Held matches and Disputed voids after the disputes.
- "OPEN player ID" is still in the form's first rule.

## Acceptance criteria (this part)

1. The prototype draws Organize and an Event, each as `main` has it today and as proposed, from the app's own markup.
2. Organize is drawn for a member of a verified, a trial and a waiting organizer, for a member with no player profile, and for one without two-factor. An Event is drawn for a verified and a trial organizer, and with no matches yet.
3. It works in both themes, and at 320, 390 and 1280 px wide, with no sideways scroll.
4. For a trial organizer at 390 x 844, the first Event's name is in the first screen of the proposed Organize, above the tab bar.
5. In the proposed Event page the file field comes before the detailed rules. Every rule in `UPLOAD_NOTES`, `SAME_DAY_NOTES`, `SAME_DAY_REPORT_INTRO` and `SAME_DAY_REPORT_NOTES`, and both links, is on the page word for word, except that "OPEN player ID" reads "OPEN Code". Every sentence of the notices on Organize is kept too.
6. No proposed screen shows a pager for one page.
7. Where the order has a real alternative, it is drawn, with one recommendation.
8. Only made-up players and organizers, no competing rating system, and nothing called an OPEN rating.

## The proposal

### Organize

Order (recommended, "A"): Events, Disputes to settle (then Disputed voids and Held matches, only when there are any, as today), Your organizers, Clubs.

Alternative "B": Your organizers right after Events. It puts Members and Platforms nearer the top, but pushes disputes, which wait for the organizer, further down.

- **Notices** stay above the Events. The long one, the trial's, becomes one sentence with a closed `<details>` named "What this means":
  - Trial: "{name} is in its trial: 3 of 10 matches confirmed." Behind it: `TRIAL_TEXT`, the progress bar and `trialEnd`.
  - Waiting: as today, "{name} is waiting for verification. You can create Events once OPEN verifies it." with See request for an admin. It is already short: folding its one extra sentence made the page 24 px longer at 390 px.
  - No two-factor: "Organizer actions need two-factor authentication." with Set up two-factor. It is one sentence today, so it only gets more compact.
- **New Event**, then the Events, as today. No pager when there is one page.
- **Event rows**: the Event's name becomes the link to its page. Upload results opens the same page at the upload form (`#upload-results`). Without this, A on the Event page would send a press on Upload results to a list of matches.
- **Disputes to settle, in the trial**: "Matches recorded during your trial aren't listed here." The other two sentences of `DISPUTES_TRIAL_NOTE` go behind "What this means".
- **Disputes to settle, with no player profile**: "You need a player profile to see disputes and held matches here." and the link "Finish your player profile", to Profile details (`/profile/details`), which has the same form. It takes the place of the form, and of "Check your details", which the same gate shows in the same place to a member whose sign-up details still need a check. The prototype draws only the first.

### An Event

Order (recommended, "A"): Matches, Upload results, Uploads.

Alternative "B": Upload results, Uploads, Matches. The file field is then in the first screen with no press, and the matches are below the form and the uploads. Matches then has no Upload results button, because the form is above it.

- **Matches** starts with two buttons, Upload results (goes to the form) and Add a match. In the trial the note stays where Add a match was.
- **Upload results** is a section with a title. From the top:
  1. `CHECK_FIRST`: "You see every match in the file before anything is recorded."
  2. The file field, with its limit.
  3. Three key rules: every player needs an OPEN Code, the 30 days, and only rows without problems are recorded.
  4. The two links, The CSV format and A template to start from.
  5. Two closed `<details>`: "Duplicates and uploading a file again" (the other three rules), and "Two matches of the same teams on one day" (as today).
  6. Game target, "Win by and score cap", Location and Check the file, as today. The row came after the mocks were drawn (frontend#956, `plans/results-file-rules/`), so they don't show it.
- **Uploads** is as today, right under the form that fills it.

### Measured

Distance from the top of the page in px, in the prototype. It draws 8 matches. For 20, the rows were repeated while measuring.

An Event of a verified organizer at 390 px wide. The tab bar starts at 780 on an 844 px high screen.

| Version | File field, 8 matches | First match, 8 matches | File field, 20 matches | First match, 20 matches |
| ------- | --------------------- | ---------------------- | ---------------------- | ----------------------- |
| Today   | 884                   | 1814                   | 884                    | 1814                    |
| A       | 2243                  | 391                    | 4715                   | 391                     |
| B       | 421                   | 1695                   | 421                    | 1695                    |

In A the file field is one press away, through Upload results at the top.

Organize for a trial organizer: at 390 x 844 the first Event's name is at 468 in A (716 today), above the tab bar. At 320 x 568 it is at 492 in A (788 today), and the tab bar, which starts at 504, still cuts it. Each state draws one organizer. A member of two organizers that each have a notice gets both notices, and the Events start lower.

## Files that change

- `design/organizer-work-first.html`: the prototype. New.
- `design/organizer-work-first/*.webp`: the pictures for the issue comment. New.
- `plans/organizer-work-first/plan.md`: this plan.

## Order of work

1. Copy `app/` to a scratch directory outside the repository and change the copy to the proposal, with the app's own components. The copy is never committed.
2. Run it with the API mocks, sign in with made-up accounts, set each member state with `window.__openMock.edit`, and save the markup of each block.
3. Put the blocks in the prototype, with controls for the page, the version, the member state, the theme and the width. It draws the page in an iframe of the chosen width, so the app's breakpoints work. The styles are the app's own, compiled for this markup only.
4. Check the criteria with a script, then take the pictures.
5. Post the pictures on #870 and wait for the choice.

## Risks

- The markup drifts from `main` while the choice waits. The issue comment and the prototype's source name the commit they show.
- A rule gets lost between the page and the `<details>`. Criterion 5 is checked by comparing the strings with `copy.ts`.

## Proof

A script opens every screen of the prototype in Chromium: criteria 2 to 6, and no error in the console. Looking at the pictures covers 1, 7 and 8. The app's own checks do not cover `design/` or `plans/`, and run in CI.

## For the build, once an order is chosen

- While a file is reviewed, the review takes the place of the form and of every section, under the trail and the title. In A that includes Matches, which is then above the form. After Cancel the sections are made again and focus goes to the file field, so Matches loads above a field that has focus. The field must stay in view.
- Two more links lead to an Event for its form, and should go to `#upload-results`: "You can upload the right file now." on an upload's page (`void-progress.svelte`) and "Upload a fixed file" on the report (`results-report.svelte`).
- Each "What this means" needs hidden text that says what it is about, because the trial page has two or more.
- `app/AGENTS.md` says where Uploads and Your organizers are, so it changes with the order.
- "OPEN player ID" is also in made-up answers of the mocks, which copy the backend's words. They change only when the backend does.
- Tests that pin today's order: `organizer-page-order.test.ts`, `organizer-events.svelte.test.ts`, `event-page*.test.ts`, `upload-form*.test.ts`, and the organizer specs in `e2e/`. `e2e/organizer-disputes.spec.ts` and `e2e/organizer-held-matches.spec.ts` fill in the profile form.
- The two `organizer-events-*` screenshots on openpb.org show Organize, so building this means taking them again (#822).

## Steps

- [x] Mocks for both pages, posted on #870.
- [ ] A maintainer chooses the order of each page.
- [ ] Build it.

## Decisions

None yet. The order of each page is the maintainer's choice.
