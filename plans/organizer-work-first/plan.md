# Put an organizer's work first on Organize and an Event (issue #870)

**Status:** active. The mocks are done and the order is chosen (see Decisions). "The build" below builds it. The openpb.org screenshots are left for #822.

The mocks' risk tier: Low. That part added a prototype, its pictures and this plan. No file under `app/` or `site/` changed. The build has its own tier below.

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
- Tests that pin today's order: `organizer-page-order.test.ts`, `organizer-events.svelte.test.ts`, `event-page*.test.ts`, `upload-form*.test.ts`, and the organizer specs in `e2e/`. `e2e/organizer-disputes.spec.ts` and `e2e/organizer-held-matches.spec.ts` fill in the profile form too, but on Home, so they don't change.
- The two `organizer-events-*` screenshots on openpb.org show Organize, so building this means taking them again (#822).

## Steps

- [x] Mocks for both pages, posted on #870.
- [x] A maintainer chooses the order of each page.
- [x] Build it (see "The build").
- [ ] Take the openpb.org screenshots again (#822).

## The build

Risk tier: High. Started at Low and raised once each for stateful UI with navigation and scroll that a unit test can't fully show, for changing how two pages behave today, and for more than a few files. No API call, permission or stored data changes.

Domain skills: superpowers:test-driven-development (invoke). chrome-devtools-mcp:a11y-debugging (invoke for the live drive: focus, disclosures, 320px, large text). frontend-design and impeccable (not applicable: the mocks set the layout, from the app's own parts). dataviz (not applicable: no chart). The Django, email, payments and Expo skills (not applicable: nothing of theirs changes).

This run was autonomous. Brad chose the order of both pages from the mocks, and nothing else. Nobody has approved this plan or any wording.

The branch started from #961 (frontend#956), which changes the same form and has merged since.

### Acceptance criteria (the build)

1. Organize for a member shows Events, Disputes to settle (then Disputed voids and Held matches, only when there are any), Your organizers, Clubs, in that order.
2. A trial notice is one sentence, "{name} is in its trial: 3 of 10 matches confirmed.", with a closed "What this means" that holds `TRIAL_TEXT`, the progress bar and `trialEnd`, word for word. The waiting notices don't change. The two-factor notice holds its Set up two-factor link, and the page has one such link.
3. At 390 x 844, for a member of one trial organizer, the first Event's name is on the screen above the tab bar.
4. The Events list has no Newer and Older, and no range, when one page is all. With more than one page they are as today.
5. The Event's name in a row is a link to its page. Upload results in the row opens the same page at the form.
6. "Disputes to settle" in the trial shows the first sentence of today's note, with the other two behind "What this means". Each "What this means" has hidden text that says what it is about.
7. For a member whose player profile isn't finished, or whose sign-up details need a check, "Disputes to settle" shows "You need a player profile to see disputes and held matches here." and a link "Finish your player profile" to `/profile/details`, and no form. Every other state of the gate is as today. The disputes show after the profile is made.
8. An Event shows Matches, Upload results, Uploads, in that order. Matches starts with Upload results (filled, goes to the form) and Add a match. When no match can be added, the note is there in place of Add a match, and Upload results stays.
9. In the form, from the top: `CHECK_FIRST`, the file field, three key rules, the two links, two closed disclosures, then Game target, Win by and score cap, Location and Check the file. Every rule on the page today is still on it word for word, except that "OPEN player ID" reads "OPEN Code". `UPLOAD_FIELDS` still follows the page's order.
10. Each way to the form (the button in Matches, Upload results on Organize, "upload the right file" on an upload's page and "Upload a fixed file" on the report) ends with the Upload results section at the top of the room between the bars, or as near to it as the page's length lets it, and with focus on that section. It works on a full load of the address and on a second press too. Going Back or Forward to such an address doesn't jump to the form.
11. When Matches above the form finishes loading, what the organizer was looking at in the form doesn't move, while focus is in the form's section: after a jump to it, and after Cancel, when focus is on the file field. If the organizer moved away meanwhile, the page doesn't pull them back.
12. The review still takes the place of the form and all sections, and starts where it starts today, also with a long list of matches above the form. After Cancel all three sections are back, freshly read.
13. An error on a field of the form brings its message into view with the field: at 320 x 720 the score cap's message isn't behind the tab bar.
14. Both pages have no sideways scroll at 320px with 200% text, and no accessibility violation in both themes, with the disclosures open too.
15. No API call is added, and nothing is stored.

### Files that change (the build)

All under `app/` unless it says otherwise.

- `src/lib/ui/disclosure/` (new: `disclosure.svelte`, `index.ts`, a test): a native `<details>` with the summary style the form's `matchNumber` notes have today (chevron, `min-h-11`). Props: `title`, `about` (hidden text after the title, for a title used more than once) and `children`. Four places on these pages use it. Leave the other `<details>` in the app as they are.
- `src/lib/features/organizer/copy.ts`: `trialTitle(name, confirmed, required)`; split `UPLOAD_NOTES` into `UPLOAD_KEY_RULES` (the first three, with "OPEN Code") and `DUPLICATE_NOTES` (the other three) under `DUPLICATES_TITLE`, "Duplicates and uploading a file again"; `WHAT_THIS_MEANS` where both features can read it; `UPLOAD_ANCHOR`, `upload-results`.
- `src/lib/features/organizer/components/organizer-events.svelte`: the notices, the name link, the link to the form, the pager.
- `src/lib/features/auth/components/organizer-mfa-prompt.svelte`: an optional action inside the notice, which Organize and `lookup-gate.svelte` give their link. Its other callers don't change.
- `src/lib/features/organizer/components/lookup-gate.svelte`: the two-factor notice on an Event's pages holds its link, as on Organize. The link was under the notice, in a grid that made the notice a strip about 36px wide. That was so before this work, and the live drive found it (`e2e/two-factor-notice.spec.ts`).
- `src/lib/features/matches/settle.ts` and `components/organizer-disputes.svelte`: the split note, and the line and link in place of the form. Keep `CodeGate` for every other state of `myCode`, so it still starts the read, also after an account change.
- `src/lib/features/organizer/components/upload-form.svelte`: the section, the new order, and two snippets, `above` and `below`, drawn around the form only while no review shows. They replace the `reviewing` binding, so Matches goes in the same update as the review comes. With the binding, Matches would still be above the review when the review scrolls to its own start.
- `src/lib/features/organizer/components/event-page.svelte` and `src/routes/organizer/events/[code]/+page.svelte`: Matches above, Uploads below, the jump to the form, and the title "Event" (not "Upload results") while the Event loads or when it isn't found, because the page is no longer only about uploading.
- `src/lib/features/organizer/keep-place.ts` (new, with a test): keeps the form's place while something above it loads.
- `src/lib/features/organizer/components/event-matches.svelte`: the two buttons.
- `src/lib/features/organizer/components/void-progress.svelte` and `results-report.svelte`: their links go to the form.
- `src/lib/features/organizer/upload-form.svelte.ts`: `focusFirstError` brings the message into view.
- Tests beside each, and the e2e specs that pin today's order.
- `AGENTS.md`, `README.md`: where they say how these pages are ordered, or that a dispute list asks for the player details.

### Order of work (the build)

1. `Disclosure`, then the copy, then Organize (criteria 1 to 7).
2. The upload form's snippets and new order (8, 9, 12).
3. The jump and keeping the place (10, 11).
4. The error message in view (13).
5. The e2e specs, then the docs.

### The jump, in detail

The browser and SvelteKit look for the `#` target when the page opens, and the form isn't there yet, because the Event is read first. So the Event page does it: `afterNavigate` says when a navigation with that `#` happened and of which `type`, and for any type but `popstate` the page goes to the section once it is in the page. Without the type, an organizer who opens a match from the list and presses Back would land on the form. The section has `id="upload-results"` and `tabindex="-1"`, so a press on the button in Matches is a plain link that the browser handles.

Back or Forward can also load the whole page again. SvelteKit calls that `enter`, so the browser's own record of the load (`back_forward`) says it then.

Matches is read again each time it is made, so it grows above the form after the jump. Chromium keeps the place by itself in most cases (scroll anchoring), except at the very top of the page, and so does the WebKit that Playwright has. An older Safari may not. So `keepPlace` (`src/lib/features/organizer/keep-place.ts`), attached to the form's section, does it: when where the section starts on the page changes while focus is in the section, it scrolls by as much. It turns the browser's own way off meanwhile (`overflow-anchor: none` on the root), so only one of the two ever scrolls. That is simpler than measuring whether the browser did it already. No timer decides it.

An organizer can scroll back up to the matches with focus still in the section. So after a scroll that isn't the page's own, it keeps the place only while the section starts in the upper half of the screen or above it. WebKit scrolls to a focused field some time after the focus, which looks like the organizer's own scroll, so Cancel scrolls to the file field first and then focuses it.

Tested in Chromium and in WebKit (`pnpm e2e:webkit`), with a delayed matches read (`e2e/organizer-upload-jump.spec.ts`).

A reload counts as a full load of the address, so it goes to the form again when the address still has the `#`. A signed-out organizer who opens such an address lands at the top of the Event after signing in, because the guard leaves the `#` out when it makes `next`, as for every page.

### Risks (the build)

- A rule gets lost. A test compares the page's text with the full list of today's sentences, written out in the test, not read from the constants.
- The page fights a player who scrolls. It moves only on a change of the height above, and only while focus is in the section.
- The browser's scroll anchoring and ours both correct the same shift. Ours turns the browser's off while focus is in the section. The e2e test measures the section's place before and after.
- `e2e/results-review-panel.spec.ts` depends on how far down the review's list starts. The review keeps its margin and has nothing above it, so it must pass unchanged.
- `Disputes to settle` never reads the player's code, because the gate that starts the read is gone. The gate stays for every state but the two.

### Proof (the build)

Component tests cover 1, 2, 4 to 9 and 12. E2e covers 3, 10, 11, 13 and 14, with 11 in WebKit too. 15: `git diff` shows no new call, and `e2e/read-once.spec.ts` passes. The live drive shows both pages at 390 x 844 and 320 x 568 in both themes, for a verified and a trial organizer, a member with no player profile and one without two-factor, then the four ways to the form, Cancel after a review with a slow matches read, and Back.

What today's code does, for each text that a test will say is gone (all on the base, a554a6a6): `upload-form.svelte.test.ts` sees "Every player needs an OPEN player ID." in the form, `organizer-disputes.svelte` draws `CodeGate` in every state of the code, so a member with no profile gets the "Finish your player profile" form (no test saw it on Organize), and `organizer-events.svelte` draws Newer and Older for any list with a row. So each of these tests fails before the change.

### Not done here

- The two `organizer-events-*` screenshots on openpb.org. Brad said on 2026-12-24 not to worry about them yet. #822 has them.
- "OPEN player ID" in the mocks' copies of the backend's words, and in the texts the backend sends.

## Decisions

1. **The order of each page (Brad, 2026-12-24): A for both.** Organize: Events, Disputes to settle, Your organizers, Clubs. An Event: Matches, Upload results, Uploads, with the Upload results button at the top and the button on Organize that goes straight to the form. The choice is recorded in a comment on #870. It covers the order. The wording in the mocks, and what this build adds to them, was not approved in so many words.
