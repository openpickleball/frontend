# Plan: Add How it works and Free, all of it (issue #499)

Step PR 3 of `plans/expanded-home-page/plan.md`. The final copy, the page order and the decisions are there. This file says how this PR builds its part.

Risk tier: High. Same as the project plan: the home page deploys to openpb.org on merge, nothing in `site/` has automated tests, and the PR adds copy about how a match reaches a rating, which the site has kept off the page until now.

Domain skills: impeccable, invoke for the two new section layouts, with `site/DESIGN.md` and `site/PRODUCT.md` as its context (run from `site/`). humanizer, invoke on the new copy, but the copy is fixed by the project plan: a suggestion changes a line only to make it plainer, and the change goes under Decisions below. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because impeccable covers it. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because `site/` is a static page.

## Acceptance criteria

From #499 and the project plan's step PR 3:

1. A section with id `how`, after `#promises` and before `#open-source`, has the `h2` "How it works" and an ordered list of the three steps with the wording in the project plan ("You play.", "The open code rates each confirmed match.", "You see your rating, free."), each a bold title and its body. Under the list: "Today every rating in the app is a demonstration rating, and the app labels it so. Before anyone relies on an OPEN rating, we'll test it on real matches and publish how accurate it is."
2. Layout of `#how`: three steps in a row from `md`, stacked below `md`, each with its step number shown large. The number is hidden from screen readers, because the `<ol>` gives the position.
3. A section with id `free`, right after `#how`, has the `h2` "Free, all of it", the intro "Nothing is held back for a paid tier, because there isn't one.", a list of the five items in the project plan's wording and order, then the line "Your rating is not for sale. No one can pay to raise it."
4. Layout of `#free`: a plain checklist, two columns from `md`, one column below. Each item has the same check icon, an inline SVG with `aria-hidden="true"` in `currentColor`. No cards, no boxes, no backgrounds.
5. The Proven first line ("Before anyone relies on an OPEN rating, ...") is gone from `#promises`, which ends with its list and "Read the charter". It appears once on the page, in `#how`.
6. Both new sections follow the site's section pattern: a rule on top, `clamp(72px, 11vw, 148px)` above and below, `aria-labelledby` their `h2`, `reveal` on the title and the items. Neither gets `tabindex`, because nothing glides to them. Colors come from tokens only and both themes read right.
7. The nav, the skip link, the hero links, the footer and every other section are unchanged.
8. The rule in `site/AGENTS.md` that bars copy about the rating method, data or roadmap allows How it works as planned: how a match reaches a rating, with no method (no factors, scale or formula). The matching line in `site/PRODUCT.md` says the same. The roadmap stays barred until PR 6.
9. Every new sentence is true today or worded with "will". The added lines have no em dash, no emoji, no "open source" without the hyphen. Each "OPEN rating" hit in them is a promise or a condition. No competing rating system is named or compared.
10. Copy check (project criterion 8): the new copy is checked on the day against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy, `funding.json` and the app in `app/`. The PR says what was checked and what failed.
11. `site/AGENTS.md`, `site/DESIGN.md` and `site/.impeccable/design.json` describe the page as it is after this PR: the sections and their ids in order, the How it works and checklist layouts, the check icon, and where the Proven first line now sits.
12. `pnpm build` in `site/` passes. The live drive checks both new sections and the end of `#promises` in black and ivory, with reduced motion, at 320, 375, 768, 1024 and 1440 wide. `document.documentElement.scrollWidth` never exceeds `innerWidth`.
13. The project plan ticks PR 3 and records any wording change under Decisions.

## Files that change

- `site/public/index.html`: remove the Proven first line from `#promises`; add `#how` and `#free` between `#promises` and `#open-source`.
- `site/src/input.css`: only if the layouts need something Tailwind's defaults and the existing tokens do not give (likely nothing).
- `site/AGENTS.md`: the home page bullet (section order and ids), and the "Only say what is true today" bullet, rewritten per criterion 8.
- `site/PRODUCT.md`: the matching "Only say what is true today" line, and any section list it has.
- `site/DESIGN.md` and `site/.impeccable/design.json`: Sections, Lists (the steps row and the checklist with its icon, an exception to "no icon"), Typography (the large step number, if it is a new role), Lead compact (the line under the promises list moves to How it works).
- `plans/expanded-home-page/plan.md`: tick PR 3, record decisions.

## Order of work

1. Move the Proven first line: delete it from `#promises`.
2. Add `#how`: `h2`, three-step `<ol>`, the demonstration and Proven first paragraph.
3. Add `#free`: `h2`, intro, checklist with the inline check icon, closing line.
4. `pnpm build`, live drive, adjust spacing within `DESIGN.md`'s rules.
5. Copy check (criterion 10), recorded for the PR body.
6. Docs (`site/AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, sidecar) and the project plan.

## Design

- How it works: an `<ol>` grid, `md:grid-cols-3`, gap matching the Built in the open list. Each step has a rule on top like the site's ruled lists, then the step number large in Muted with `tabular-nums` (Instrument Sans, not Krona One, which is the wordmark's only), then the title as an `h3` in the Title style and the body in Muted. The paragraph under the list uses Lead compact in Muted, as the Proven first line does now.
- Free, all of it: section title, intro at the Lead size in Muted, then a `<ul>` grid, `md:grid-cols-2`, items without rules (a checklist, not ruled rows). Each item is a flex row: the check icon (a stroke path, 1.5 stroke like the theme toggle's icons, sized to the text, `text-secondary` so it reads in both themes) then the text in Ink. The closing line in Lead compact, Ink or Muted as impeccable judges against the contrast with the list. One icon for every item, no color-only meaning.
- impeccable may refine spacing and size within `DESIGN.md`; any new pattern goes into `DESIGN.md` in this PR.

## Risks

- **Copy about how ratings work.** The riskiest part. Step 2 must stay a description of the flow, never the method. The AGENTS.md rule is rewritten to allow exactly this, so a later editor does not read it as permission for factors or formulas.
- **Step 1 says organizers upload results today.** True in the app, and the Privacy Policy (PR 1b) says so, but `ROADMAP.md` still lists organizer upload as Next. The project plan makes the maintainer's `ROADMAP.md` update a step outside the repo. The PR says the check found it stale.
- **"Rankings everywhere, in your region and in your city".** True in the app: the rankings area picker has Everywhere, region and city. The copy check confirms it again.
- **The page gets long.** Two more sections. The live drive judges whether each adds something (project Risks).
- **The check icon** is the site's first list icon. `DESIGN.md` says lists have no icon, so the doc changes with the page.

Not done here: no change to the hero, nav, skip link, footer, meta descriptions, Built in the open or Get involved. No `#partners`.

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1, 3, 5, 7: read the diff and the rendered text in the live drive. `grep -c 'Before anyone relies on an OPEN rating' site/public/index.html` returns 1, and it sits inside `#how`. Measured on `main` at a7a32026: the same grep returns 1, inside `#promises`, so the grep finds the phrase when present. `grep -n 'id="how"\|id="free"' site/public/index.html` on `main` returns nothing.
- Criteria 2, 4, 6, 12: `pnpm build` output; screenshots of `#how` and `#free` at each width in both themes and with reduced motion; `scrollWidth` readings; the accessibility tree shows each list with its items and no number or icon read out.
- Criterion 8: read the rewritten rule.
- Criterion 9: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 10: the copy check in the PR body, dated.

## Decisions

1. **No wording changes.** humanizer found no line that a change would make plainer. The short step titles and "No ads, ever" are list labels, not a run of punchy fragments, so the copy is the project plan's, word for word.
2. **Step number size.** The number over each step uses the Headline size and weight (`clamp(30px, 3.6vw, 48px)`, 500), in Muted with `tabular-nums`, so it adds no new type role. It sits on its own line above the `h3`, `mt-6` from the title.
3. **Checklist size and width.** The checklist items use the Lead compact size, like the asks in Get involved, so the short items carry weight without cards. The list is at most `max-w-4xl` wide, so the two columns stay close together at 1440. The icon is `size-5` with `mt-1`, and takes Ink from the list through `currentColor`.
4. **Closing lines in Muted.** "Your rating is not for sale. No one can pay to raise it." is Lead compact in Muted, like the line under the How it works steps. The checklist above it is in Ink, so the Muted line reads as a closing note, not a sixth item.
5. **"Read the charter" spacing.** With the Proven first line gone, the link sits `mt-12` under the promises list, the space the line had.
6. **The rule in `site/AGENTS.md`.** It now allows copy about how a match reaches a rating, and still bars the rating method (its factors, scale or formula), rating data and the roadmap until they are published. It points to `plans/expanded-home-page/` Decision 8 in place of `plans/site-content-v2/`. `site/PRODUCT.md` says the same.
