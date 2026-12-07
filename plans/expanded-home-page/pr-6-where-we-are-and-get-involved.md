# Plan: Add Where we are and rewrite Get involved on the home page (issue #502)

Step PR 6 of `plans/expanded-home-page/plan.md`. The final copy, the page order and the decisions are there. This file says how this PR builds its part.

Risk tier: High. Same as the project plan: the home page deploys to openpb.org on merge, nothing in `site/` has automated tests, and this PR adds a list of what is done and what is next, which must be true on the day and goes stale as work finishes.

Domain skills: impeccable, invoke for the Where we are layout and the Get involved rewrite, with `site/DESIGN.md` and `site/PRODUCT.md` as its context (run from `site/`). humanizer, invoke on the new copy, but the copy is fixed by the project plan: a suggestion changes a line only to make it plainer, and the change goes under Decisions below. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because impeccable covers it. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because `site/` is a static page.

## The gate

PR 6 waited on PR 5 (#501) and its `GOVERNANCE.md` gate. PR 5 merged as #515 on December 7, 2026, after `.github` PR #46. The gate is met.

## Acceptance criteria

From #502 and the project plan's step PR 6:

1. A section with id `status`, after `#who` and before `#help`, has the site's section shell (rule on top, `clamp(72px,11vw,148px)` above and below) and `aria-labelledby` pointing at its `h2` "Where we are". Under it, the intro "OPEN is just getting started, and we'd rather say so." Then two lists, each under its own heading, in this order:
   - "Done": "Rating engine built, and running with demonstration ratings"; "App built and in testing"; "Code published on GitHub"; "Charter, Terms of Service and Privacy Policy published".
   - "Next": "Publish the first rating rules"; "Test ratings on real matches and publish how accurate they are"; "Seat OPEN's first board"; "Set the rules a tool must follow to show an OPEN rating or use the OPEN name"; "A results API for apps"; "A ratings and stats API, so any app can show ratings and stats for free"; "Organizer tools to confirm starting ratings"; "First organizers sending real results".
   Each item's state is carried by a word (the list heading) and an icon, never by color alone. The icons differ between the two lists and are hidden from screen readers. No dates.
2. `#help` keeps its id, `aria-labelledby` and `h2` "Be part of it from the start". The intro reads "OPEN is being built right now. The people who join early will shape what it becomes." Then four asks, in this order, each a bold lead-in and its body:
   - "Run events or an app?" "Send us your match results."
   - "Write code or work with data?" "Help on GitHub." with a "See the code" link to `https://github.com/openpickleball`, `target="_blank" rel="noopener"` and the hidden "(opens in a new tab)".
   - "Want to help run OPEN?" "We're looking for people to serve on OPEN's first board: players, club and event organizers, developers, and people who know ratings or statistics. It will be nominated in public, with 30 days for anyone to comment."
   - "Just love the game?" "Get updates as OPEN grows."
   Then the one filled "Get involved" button (Tally `Kp50eD`, popup, unchanged) and "or email info@openpb.org", as today. No second filled button, and no button per ask.
3. The nav, the hero, the skip link, the footer and every other section are unchanged. `#promises` and `#partners` stay the only elements with `tabindex="-1"`.
4. Every new sentence is true today or worded with "will" (Next is a list of what is still to come, so its items are plans, not claims). No em dash, no emoji, no "open source" without the hyphen. Each "OPEN rating" hit in the added lines is a promise or a condition. No competing rating system is named, and nothing compares OPEN with one.
5. Copy check (project criterion 8): Done and Next are checked on the day against `ROADMAP.md`, `CHARTER.md` and `GOVERNANCE.md` at the head of `openpickleball/.github` main, the engine and rating-spec repositories, the Privacy Policy, `funding.json` and the app in `app/`. The PR says what was checked and what failed.
6. `site/AGENTS.md`: the home page bullet lists `#status` in order and describes Get involved's four asks. The rule that bars copy about the rating method, data or roadmap is rewritten so it allows Where we are (a plain list of what is done and what is next, no dates, no method). A new general rule says a time-bound line on the page is checked again when an event makes it false, with the examples: the board being seated, the rules being published, a fiscal host being found, an API shipping, starting ratings being seeded from another rating. `site/PRODUCT.md`, `site/DESIGN.md` and `site/.impeccable/design.json` describe the page as it is after this PR, including the matching rule in `PRODUCT.md` and the "Don't add graphics for ... a roadmap" line in `DESIGN.md` and the sidecar.
7. `pnpm build` in `site/` passes. The live drive checks both sections in black and ivory, with reduced motion, at 320, 375, 768, 1024 and 1440 wide. `document.documentElement.scrollWidth` never exceeds `innerWidth`. The See the code link opens GitHub in a new tab, and Get involved still opens the Tally popup.
8. Tally: the PR reports what options the form `Kp50eD` offers on the day. If it has board, match-results and updates options, tick the Tally step in `plans/open-story/plan.md`, set that plan's status to `done` and this project plan's status to `done`. Otherwise both stay `active`, and the PR says which option is missing.
9. The project plan ticks PR 6 and records this PR's decisions (a new numbered Decision, as PR 4 and PR 5 did), and its Copy section matches the shipped wording.

## Copy check, done while planning (December 7, 2026)

Against `.github` main at c5dc543e, the engine and rating-spec repositories, and this repo at 04d8186f:

- "Rating engine built, and running with demonstration ratings": engine 1.0.0 released November 24, 2026 and on PyPI. Its notes say its outputs are not OPEN ratings. The app labels every rating "Demonstration" (`ratings-card.svelte`, `players-search.svelte`).
- "App built and in testing": app.openpb.org is live, and the project plan (Decision 4) says it is used for testing.
- "Code published on GitHub": every repository in `openpickleball` is public.
- "Charter, Terms of Service and Privacy Policy published": `CHARTER.md` in `.github`, `/terms/` and `/privacy/` on this site.
- "Publish the first rating rules": the rating-spec README says no official version of the spec exists yet, and it has no release. Still to come. `ROADMAP.md` Now, first item.
- "Test ratings on real matches and publish how accurate they are": `ROADMAP.md` Now (shadow mode) and Required (validation results).
- "Seat OPEN's first board": `ROADMAP.md` Required, `GOVERNANCE.md` founding phase.
- "Set the rules a tool must follow ...": `ROADMAP.md` Required, conformance and name policy.
- "A results API for apps" and "A ratings and stats API ...": `ROADMAP.md` Next. Neither has shipped; For organizers and apps says the results API "will follow".
- "Organizer tools to confirm starting ratings": `ROADMAP.md` Next. The app's `routes/organizer/` has events, results files and verification, and nothing that confirms starting ratings. Upload is live, so it is left off Next (Decision 9). Reviewing flagged matches is partly built, so it is left off too.
- "First organizers sending real results": no organizer is listed on the site yet (#512).
- Stale `ROADMAP.md`: it still lists the privacy policy as not published and the public app and data export as Later. That is the maintainer step the project plan names, not a fault in this copy.
- Get involved board ask: `GOVERNANCE.md` (first board nominated in public, 30 days for comment, the four kinds of voice). Unchanged in meaning from the live copy.
- Tally form `Kp50eD`, read from its public page on December 7, 2026: it has "Serve on the governing board" and "Opt-in to receiving updates on OPEN's progress", and no option for sending match results ("Partnerships (clubs, venues, leagues)" is the nearest). So criterion 8 leaves both plans `active`, unless the form changes before merge.

The implementer repeats this check on the day the PR opens (criterion 5).

## Files that change

- `site/public/index.html`: the `#status` section between `#who` and `#help`, with a short comment above it like the other sections, and the `#help` intro and list.
- `site/src/input.css`: only if the layout needs something Tailwind's defaults and the existing tokens don't give (likely nothing).
- `site/AGENTS.md`: the home page bullet, the rule on method, data and roadmap, and the new time-bound rule (criterion 6).
- `site/PRODUCT.md`: the matching "Only say what is true today" rule, and any line listing the sections or the asks.
- `site/DESIGN.md` and `site/.impeccable/design.json`: Sections in order, the Get involved description, the "Don't add graphics for ... a roadmap" line, and any type, icon or component role the new section adds.
- `plans/expanded-home-page/plan.md`: tick PR 6, a new Decision for this PR, Copy if any wording changed, and the status per criterion 8.
- `plans/open-story/plan.md`: only if the Tally form has all three options (criterion 8).
- `CONTRIBUTING.md`: its "Only say what is true today" line, to match the rule in `site/AGENTS.md` (Decision 10).
- This file: Decisions as the work goes.

## Order of work

1. Add `#status` after `#who`.
2. Rewrite the `#help` intro and asks.
3. `pnpm build`, live drive, adjust within `DESIGN.md`'s rules.
4. Copy check and Tally check on the day, recorded under Decisions.
5. Docs (`site/AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, sidecar) and the project plan.

## Design

Impeccable decides the details within `DESIGN.md` and records them under Decisions. Starting points:

- Where we are uses the shell of `#how` and `#free` and the Headline `h2`. The intro at Lead size in Muted. The two lists side by side from `md` (Done narrower, Next wider, since Next has twice the items), stacked below `md` with Done first. Each list under a heading at Title size or the group-label style ("What you get:"), which is the word that names the state. Each item a ruled row or a row with a small icon: a filled or checked mark for Done and an open mark (a hollow circle or a dash) for Next, `aria-hidden="true"`, same Stroke style and size as Free's check, but not the same icon used the same way as Free, all of it right above it in reading order (project Risks, "The page gets long"). Tokens only, so both themes work.
- Get involved keeps its shell, `h2`, the button row and the email. The four asks keep the current pattern (a `ul` of `li`, each opening with a `strong` lead-in in `text-secondary`) at Lead compact size. The See the code link sits inside the GitHub ask, in the underlined text link style of "See the code" in Built in the open, with the new-tab parts.
- `reveal` on the title, intro and list items, as elsewhere. `role="list"` on any `ul` with no markers.

## Risks

- **Where we are goes stale.** Each item is a time-bound line. The new `site/AGENTS.md` rule names the events that make a line false, and the project plan's Copy section says both lists are checked against `ROADMAP.md` and the app before every PR that touches the page.
- **"Organizer tools to confirm starting ratings"** names one tool, which implies starting ratings may be seeded from another rating. That is why the time-bound rule lists "starting ratings being seeded from another rating" as an event to watch. It must not say how starting ratings are worked out (no method on the page).
- **The Tally form lacks a match-results option.** The first ask ("Send us your match results") points to the one Get involved button, and the form has no match-results choice today. It does have "Other" and a free text field, so a visitor can still say so. The project plan already makes adding the option a maintainer step before merge, and this PR says it in its body.
- **Two lists next to Free's checklist.** Free, all of it uses a check icon on every item. Where we are uses a different mark for each state, so a check in Done does not read as "free".
- **Page length.** Where we are is the ninth section, counting the hero, and `#help` the tenth. The live drive judges whether it adds something, and the PR raises it if not.

Not done here: no nav change, no new button, no change to any other section, no dates, no link to `ROADMAP.md` (Decision 9 brings the roadmap onto the page as Where we are and keeps the list self-contained).

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1, 3: `grep -n -E '<section id="' site/public/index.html` lists `promises`, `how`, `free`, `players-and-organizers`, `data`, `open-source`, `who`, `status`, `help` in that order (`top` opens on its own line, `<section` then `id="top"`, so this grep does not list it; `grep -c 'id="top"'` returns 1). `grep -c 'tabindex="-1"' site/public/index.html` returns 2. Measured on `main` at 04d8186f: `grep -c 'id="status"'` returns 0, and `grep -c 'tabindex="-1"'` returns 2.
- Criterion 2: `grep -c 'data-tally-form="Kp50eD"' site/public/index.html` returns 2 (Get in touch and Get involved), the same as on `main` at 04d8186f (measured: 2). `grep -c 'bg-secondary px-7' site/public/index.html` returns 1 (one filled button). The live drive's accessibility tree shows the four asks and the See the code link with its hidden text.
- Criterion 4: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 1, live: the accessibility tree shows a region "Where we are" with the two headings and their lists, and no icon is announced.
- Criterion 7: `pnpm build` output; screenshots of both sections at each width in both themes and with reduced motion; `scrollWidth` readings; See the code opens a new tab; Get involved opens the Tally popup.
- Criteria 5, 8: the copy check and the Tally reading in the PR body, dated.

## Decisions

1. **Where we are layout (impeccable, against `site/DESIGN.md`).** The `h2`, then the intro at Lead size in Muted (`mt-7`, as under Free, all of it), then Done and Next at the list gap (`mt-[clamp(56px,7vw,96px)]`), side by side from `md` in 5 and 7 of 12 columns with `gap-x-12` (PR 5 Decision 3: eleven 48px gaps fit a 768 window with a classic scrollbar), stacked below `md` with Done first. Each list opens with an `h3` at Title size ("Done", "Next") and is a ruled list of Body rows in Muted (`border-t pt-4`, `gap-4`, `mt-6`), the rows of Who runs OPEN, with `role="list"` and `aria-labelledby` pointing at its heading, so a screen reader hears "list, Done" and "list, Next". Each row opens with a status mark: a filled dot for Done (radius 5) and an open ring for Next (radius 4.25, 1.5 stroke, so its outer edge is also 5), both `size-5`, in Ink, `aria-hidden`. Neither is a check, so Done does not repeat Free's checklist, and the state is in the heading and the mark's shape, never in color. No dates, no progress bar. `reveal` on the title, intro, headings and rows. No new token, type role or CSS: `site/src/input.css` is unchanged.
2. **Get involved.** The shell, `h2`, button row and email stay. The intro and the four asks are the project plan's copy, in its order, in the existing `ul` of `li` with a `strong` lead-in in Ink at Lead compact size. The `ul` gains `role="list"`, because it has no markers. See the code sits inline after "Help on GitHub.", in the text link style, with `target="_blank" rel="noopener"` and the hidden "(opens in a new tab)". No button per ask, so Get involved stays the one filled button. The section gains a one-line comment like the others.
3. **humanizer.** Checked only. The bold lead-ins and the question form of the asks match its inline-header pattern on the surface, but they are the site's list pattern and say who each ask is for. Next mixes verb items ("Publish the first rating rules") and noun items ("A results API for apps"). Making them all verbs would not be plainer, and the copy is fixed by the project plan, so no wording changed.
4. **impeccable detector.** `impeccable detect --changed` reports only the page-wide findings PR 5 recorded (Decision 6 there): "cramped padding" on every ruled row and section (the rule-on-top pattern), the pill radius, Instrument Sans as an overused font, and an aphoristic cadence across the page's fixed copy. None was acted on. The new rows use the same `pt-4` as the rows in Who runs OPEN.
5. **Live drive judgment: Where we are adds something.** It is the only place on the page that says, in one look, what exists today and what does not yet: the engine runs only demonstration ratings, the app is in testing, the rules, the accuracy test, the board, the APIs and real results are still to come. Other sections say parts of this in passing ("A public results API for apps will follow", the board "will take over"), and Where we are gathers them so a player does not mistake the page for a live service. It is 1,336px tall at 320 wide and 989px at 1440, and its two-column layout differs from Built in the open's three columns and Who runs OPEN's prose. Ten sections is long, but it does not repeat one.
6. **Copy check on the day (December 7, 2026).** Against `.github` main at c5dc543e (same head as at planning), the engine and rating-spec repositories, the backend README, this repo at 04d8186f (`app/src`, the Privacy Policy, `funding.json`) and api.openpb.org. Everything in "Copy check, done while planning" still holds: engine 1.0.0 is the latest release; rating-spec's README says no official version exists and it has no release; `GOVERNANCE.md` is still in the founding phase, with the first board nominated in public and 30 days for comment; every repository in `openpickleball` is public; the app labels ratings "Demonstration" and has no tool to confirm starting ratings. One thing to raise: the backend README lists partner endpoints for match submission (`/api/v1/partner/matches`) and for ratings reads (`/api/v1/partner/ratings`), and both answer 401 without a token on api.openpb.org today, so the code is deployed. They are not open to apps yet: production access needs a moderator's approval, the partner docs at partner.openpb.org do not resolve, and no partner is listed. So "A results API for apps" and "A ratings and stats API ..." stay under Next, matching "A public results API for apps will follow" in For organizers and apps. When either is opened to apps, the time-bound rule in `site/AGENTS.md` moves it, and the For organizers line changes with it. `ROADMAP.md` is still stale on the privacy policy, data export and the public app, which is the maintainer step the project plan names.
7. **Tally form on the day (December 7, 2026).** `curl -sL -A "Mozilla/5.0" https://tally.so/r/Kp50eD`, its `"text"` strings: "Serve on the governing board" and "Opt-in to receiving updates on OPEN's progress" are there. There is no option for sending match results ("Partnerships (clubs, venues, leagues)" is the nearest, and "Other" with a free text field). So criterion 8 leaves `plans/open-story/plan.md` and the project plan `active`, and the PR says the match-results option is missing.
8. **Proof, before and after.** Before (`main` at 04d8186f, and this branch before the change): the sections grep listed `promises how free players-and-organizers data open-source who help`; `grep -c 'id="status"'` 0; `grep -c 'Run events or an app?'` 0; `tabindex="-1"` 2; `data-tally-form="Kp50eD"` 2; `bg-secondary px-7` 1. After: `promises how free players-and-organizers data open-source who status help` (`id="top"` 1); `id="status"` 1; `tabindex="-1"` 2; `data-tally-form="Kp50eD"` 2; `bg-secondary px-7` 1. The added lines have no em dash, emoji or "open source". The one "OPEN rating" in them is the Next item "Set the rules a tool must follow to show an OPEN rating or use the OPEN name", a plan, not a claim.
9. **Live drive (port 4191, chrome-devtools-mcp).** Both sections at 320, 375, 768, 1024 and 1440 wide in black and ivory (`prefers-color-scheme` emulated), and at 375 with reduced motion. `scrollWidth` equaled the layout width at 320 (320), 375 (376 against `innerWidth` 376) and, with Chrome's classic 15px scrollbar showing, 768 (753), 1024 (1009) and 1440 (1425). At 768 with that scrollbar, Next ends at 722.3, the content edge. Every `reveal` element was at opacity 1 once in view, and with reduced motion every one was at opacity 1 with no animation and no offset before scrolling. The accessibility tree has region "Where we are" with headings "Done" and "Next" (level 3), lists named "Done" (4 items) and "Next" (8 items), and no image or icon node; region "Be part of it from the start" has the four asks and link "See the code (opens in a new tab)". See the code opened `https://github.com/openpickleball` in a new tab. Get involved opened the Tally popup (`tally.so/popup/Kp50eD`) on the page, no new tab. With `window.Tally` blocked, it opened the form in a new tab. After review round 1 (Decision 10), reduced motion was also run at 320, 768, 1024 and 1440 in black: at each width all 18 `reveal` elements in `#status` and `#help` read opacity 1, animation `none` and translate `none` with the page at the top, and both sections showed standing still once scrolled to (`scrollWidth` 320 of 320, 753 of 768, 1009 of 1024, 1425 of 1440, the last three with the classic scrollbar). The dot and the ring both measure 10 units across. `#status` was checked again after the SVG change at 320 and 1024 in black and ivory.
10. **Review round 1.** Confirmed findings from the coordinator's review, each fixed in the same commit:
    - `site/DESIGN.md` Shapes said round shapes are kept for things you press, but the status marks are round and not pressable. It now names the status marks as the one exception.
    - `site/DESIGN.md` Ruled list named only For organizers and apps and Who runs OPEN as exceptions to "a Title and Muted body". It now names Where we are too.
    - `CONTRIBUTING.md` said not to describe a rating method, data or roadmap on the site until published, which Where we are (and How it works before it) made false. It now bars the method and rating data and says the home page may say how a match reaches a rating and list what is done and next, pointing to `site/AGENTS.md`.
    - `site/AGENTS.md`'s time-bound rule and the comment above `#status` now say `ROADMAP.md` is in the organization's `.github` repository and that the app and published documents win where it disagrees with them, since it is known to be stale. "Changed in the same PR or the next one" became "changed by the next PR that touches the page or by a PR opened for it", because the event happens outside any PR.
    - The live drive had reduced motion only at 375. It now covers 320, 768, 1024 and 1440 too (Decision 9).
    - `site/DESIGN.md` called the dot and ring the same size, but the ring (radius 5 plus a 1.5 stroke) was 11.5 units across against the dot's 10. The ring's radius is now 4.25, so both are 10 units across, and the record gives the radii.
    - Nit: Risks called Where we are the tenth section. Counting the hero it is the ninth, and `#help` is the tenth.
    - The maintainer kept "Run events or an app? Send us your match results." as planned.
    - Review round 2 (delta review, Compliance): the round 1 wording of `CONTRIBUTING.md` dropped the roadmap from the bar and allowed "what is done and what is next" without the limits in `site/AGENTS.md` and `site/PRODUCT.md`. It now bars the rating method, rating data and the roadmap until published, and allows Where we are to list what is done and what is next, with no dates and no method. `CONTRIBUTING.md` is added to Files that change. The comment above `#status` now says "the app and the published documents win" in full.
