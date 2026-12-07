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
- **Page length.** Where we are is the tenth section. The live drive judges whether it adds something, and the PR raises it if not.

Not done here: no nav change, no new button, no change to any other section, no dates, no link to `ROADMAP.md` (Decision 9 brings the roadmap onto the page as Where we are and keeps the list self-contained).

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1, 3: `grep -n -E '<section id="' site/public/index.html` lists `top`, `promises`, `how`, `free`, `players-and-organizers`, `data`, `open-source`, `who`, `status`, `help` in that order. `grep -c 'tabindex="-1"' site/public/index.html` returns 2. Measured on `main` at 04d8186f: `grep -c 'id="status"'` returns 0, and `grep -c 'tabindex="-1"'` returns 2.
- Criterion 2: `grep -c 'data-tally-form="Kp50eD"' site/public/index.html` returns 2 (Get in touch and Get involved), the same as on `main` at 04d8186f (measured: 2). `grep -c 'bg-secondary px-7' site/public/index.html` returns 1 (one filled button). The live drive's accessibility tree shows the four asks and the See the code link with its hidden text.
- Criterion 4: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 1, live: the accessibility tree shows a region "Where we are" with the two headings and their lists, and no icon is announced.
- Criterion 7: `pnpm build` output; screenshots of both sections at each width in both themes and with reduced motion; `scrollWidth` readings; See the code opens a new tab; Get involved opens the Tally popup.
- Criteria 5, 8: the copy check and the Tally reading in the PR body, dated.

## Decisions

None yet.
