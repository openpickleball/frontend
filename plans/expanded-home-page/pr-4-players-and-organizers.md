# Plan: Add the players and organizers section to the home page (issue #500)

Step PR 4 of `plans/expanded-home-page/plan.md`. The final copy, the page order and the decisions are there. This file says how this PR builds its part.

Risk tier: High. Same as the project plan: the home page deploys to openpb.org on merge, nothing in `site/` has automated tests, and this PR changes the nav, the hero's organizer link, the glide's target and adds a second Tally button.

Domain skills: impeccable, invoke for the two-column section and the outline button, with `site/DESIGN.md` and `site/PRODUCT.md` as its context (run from `site/`). humanizer, invoke on the new copy, but the copy is fixed by the project plan: a suggestion changes a line only to make it plainer, and the change goes under Decisions below. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because impeccable covers it. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because `site/` is a static page.

## Acceptance criteria

From #500 and the project plan's step PR 4:

1. A section with id `players-and-organizers`, right after `#free` and before `#open-source`, has a rule on top, the site's section spacing (`clamp(72px, 11vw, 148px)` above and below) and an accessible name ("Players and organizers"). It holds two columns from `md`, stacked below `md` with Nothing to give up first.
2. The left column has the `h2` "Nothing to give up", the intro "You don't have to pick one rating. Send your matches to OPEN and to every other rating you use." and a list of three items, each a bold title and its body:
   - "Keep your current rating." "Your record elsewhere stays where it is."
   - "Your OPEN rating will build from new matches." "Each match that counts will add to it." (Decision 1 below.)
   - "Use as many as you like." "OPEN will never ask you to leave anything." (Decision 10 below.)
3. The right column has the id `partners`, `tabindex="-1"` and `outline-none`, and holds, in order: the `h2` "For organizers and apps"; the line "Send your matches. Pay nothing." in bold; the paragraph "OPEN asks organizers and apps for match results, never money. Organizers can upload results in the app today. A public results API for apps will follow. Already reporting somewhere else? Keep doing it, and send results to OPEN too. No fees, no exclusivity and no contracts that lock you in."; the group "What you get:" with "Free tools to send results, and free public APIs once they ship" and "A listing on openpb.org, which we will build"; the group "The same for everyone:" with "One tier." "There are no premium partners. Money buys no early access and no extra say." and "No extra say." "Organizers and apps get no more say over how ratings are worked out, the rules or governance than anyone else."; then a **Get in touch** button.
4. Get in touch opens the Tally form `Kp50eD` as a popup through the existing `a[data-tally-form]` script, and without Tally opens `https://tally.so/r/Kp50eD` in a new tab (`target="_blank" rel="noopener"`, visually hidden "(opens a form)", as Get involved does). It is an outline pill, not filled, so Get involved keeps the page's one filled button.
5. The hero's "I run events or an app" link points to `#partners` and still glides. On a phone it lands on the For organizers and apps heading, not on Nothing to give up, and focus moves to `#partners`.
6. The nav has three links in this order: About (`#promises`), For organizers (`#partners`), Get involved (`#help`). For organizers is styled like About and hidden below `md`, like About. Below `md` only Get involved shows.
7. `#help` has no `tabindex` and no `outline-none`, and its comment about the hero's organizer link is gone. `#promises` and `#partners` are the only elements with `tabindex="-1"`.
8. Every other section, the skip link, the footer and the Get involved section's copy are unchanged.
9. Every new sentence is true today or worded with "will". The added lines have no em dash, no emoji, no "open source" without the hyphen. Each "OPEN rating" hit in them is a promise or a condition. No competing rating system is named, and nothing compares OPEN with one.
10. Copy check (project criterion 8): the new copy is checked on the day against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy, `funding.json` and the app in `app/`. The PR says what was checked and what failed.
11. The two follow-up issues exist: #512 (build the opt-in organizer listing) and #513 (the Privacy Policy update it needs), both sub-issues of #492. The project plan's Decision 5 and Risks cite them.
12. `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md` and `site/.impeccable/design.json` describe the page as it is after this PR: the section and its ids, the hero link target, the nav's three links, which sections have `tabindex`, the glide targets, the Tally buttons, and the outline button with the One Button Rule's wording.
13. `pnpm build` in `site/` passes. The live drive checks the new section, the nav and the hero link in black and ivory, with reduced motion, at 320, 375, 768, 1024 and 1440 wide. `document.documentElement.scrollWidth` never exceeds `innerWidth`.
14. The project plan ticks PR 4 and records the wording change (Decision 1) under its Decisions, and its Copy section matches the shipped wording.

## Files that change

- `site/public/index.html`: nav link, hero link `href`, the new section between `#free` and `#open-source`, `#help` loses `tabindex`, `outline-none` and its comment.
- `site/src/input.css`: only if the layout needs something Tailwind's defaults and the existing tokens don't give (likely nothing).
- `site/AGENTS.md`: the home page bullet (sections, hero link, nav), the glide bullet (which targets have `tabindex`), the Tally bullet (two buttons open the form).
- `site/PRODUCT.md`: the Tally line, and any section or nav list it has.
- `site/DESIGN.md` and `site/.impeccable/design.json`: Layout (sections in order, header nav), Buttons (a new outline button, the One Button Rule and its Do and Don't lines), Links (hero link target, nav link), Motion (glide targets), Colors where a role lists what uses it.
- `plans/expanded-home-page/plan.md`: tick PR 4, Copy section and Decision 13 for the changed line, Decision 5 and Risks cite #512 and #513, a new Decision for this PR.
- This file: Decisions as the work goes.

## Order of work

1. Nav: add For organizers between About and Get involved, same classes as About.
2. Hero: "I run events or an app" `href` to `#partners`.
3. `#help`: remove `tabindex`, `outline-none` and the comment above it.
4. Add the section: a `<section id="players-and-organizers" aria-label="Players and organizers">` with a two-column grid from `md`. Left column: `h2`, intro, ruled list. Right column `<div id="partners" tabindex="-1" class="outline-none ...">`: `h2`, bold line, paragraph, two groups each with an `h3` group label and a list, then the outline Get in touch button.
5. `pnpm build`, live drive, adjust spacing within `DESIGN.md`'s rules.
6. Copy check (criterion 10), recorded for the PR body.
7. Docs (`site/AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, sidecar) and the project plan.

## Design

- Section: the same shell as `#how` and `#free` (`border-t border-line`, the clamp padding, `.wrap`). Inside, a grid, `md:grid-cols-2`, with a column gap like the Built in the open list and a row gap of about `clamp(56px,7vw,96px)` when stacked, so the second `h2` reads as a new block on phones.
- Both `h2`s use the section title style (`text-[clamp(30px,3.6vw,48px)] leading-none font-medium tracking-tight text-balance`, `reveal`, `max-w-[20ch]`). Each column's intro is Lead size in Muted, as the other section intros.
- Nothing to give up's list: the site's ruled list (rule on top of each item, bold title in Ink, body in Muted), with `role="list"` only if it gets no markers and relies on list semantics (it does: `list-none` by Tailwind preflight), so add it, as PR 3 did.
- For organizers and apps: "Send your matches. Pay nothing." as a `<p>` in `font-semibold text-secondary` at the Lead size, above the paragraph. "What you get:" and "The same for everyone:" are `h3` group labels (Title or group label style from `DESIGN.md`, impeccable decides). Their lists are short ruled rows or plain rows, impeccable decides within `DESIGN.md`; the two "The same for everyone" items have bold titles.
- Get in touch: `rounded-full border border-line px-7 py-3.5 text-base font-semibold text-secondary hover:border-muted`, the arrow-link arrow like Get involved, the same focus outline as the filled button. Data attribute `data-tally-form="Kp50eD"`.
- `reveal` on titles, intros and list items, as elsewhere. Colors from tokens only.
- Nav: `<a href="#partners" class="max-md:hidden hover:text-secondary">For organizers</a>`. Check the bar holds three links at 768 (`md`) without wrapping or touching the wordmark.

## Risks

- **Glide target on phones.** The glide computes its end from `#partners`'s top minus `scroll-padding-top`. `#partners` is a column, not a section, so check it lands below the fixed header at 320 and 375, and that it does not land on Nothing to give up.
- **Nav at `md`.** Three links plus the wordmark at 768px may crowd the bar. The live drive measures it. If it wraps, tighten the gap within the existing clamp rather than drop a link.
- **The second Tally button.** It must not read as a second filled button (One Button Rule). The outline style and the doc change keep the rule true.
- **Section length.** The organizer column is long next to the player column. At `md` and up the columns may look unbalanced. The live drive judges it; impeccable may align the columns' tops and let the shorter one end early, which is fine.
- **"Your OPEN rating will build from new matches."** A promise about a rating that does not exist yet. It is worded with "will", and `ROADMAP.md`'s "confirm starting ratings" does not make it false: a starting rating would still build from new matches.
- **"Organizers can upload results in the app today."** True in the app, and the Privacy Policy says so, but `ROADMAP.md` still lists organizer upload as Next. The project plan's maintainer step covers it. The PR says the check found it stale.
- **Tally form.** Before merge, a maintainer checks that `Kp50eD` has a match-results option. A step outside the repo, listed in the PR.

Not done here: no change to the hero `h1`, skip link, footer, meta descriptions, Built in the open or the Get involved copy (PR 6 rewrites it). No listing page.

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1 to 3, 8: read the diff and the rendered text in the live drive.
- Criteria 5, 7: `grep -n 'tabindex' site/public/index.html` returns exactly two lines, `#promises` and `#partners`. `grep -n 'href="#partners"' site/public/index.html` returns the hero link and the nav link. Measured on `main` at 3d87827b: `grep -c 'tabindex="-1"' site/public/index.html` returns 2 (`#promises` and `#help`), and `grep -n 'id="partners"\|players-and-organizers' site/public/index.html` returns nothing (exit 1), so both greps tell the before and after apart.
- Criterion 5, live: at 375 and 1440, click "I run events or an app"; after the glide, `document.activeElement.id` is `partners`, `location.hash` is `#partners`, and the `h2` "For organizers and apps" sits just below the header. With reduced motion, the same link jumps.
- Criterion 4, live: Get in touch opens the Tally popup (or with Tally blocked, a new tab to `tally.so/r/Kp50eD`).
- Criterion 6: screenshots of the header at 375, 768 and 1440.
- Criteria 1, 13: `pnpm build` output; screenshots of the section at each width in both themes and with reduced motion; `scrollWidth` readings; the accessibility tree shows the region "Players and organizers" with both `h2`s and the lists.
- Criterion 9: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 10: the copy check in the PR body, dated.
- Criterion 11: `gh issue view 512` and `gh issue view 513`.

## Decisions

1. **"Each match that counts will add to it" (maintainer's decision).** The planned second sentence, "Every match that's confirmed will count toward it", had the defect PR 3 fixed in How it works: a held match, or one from an organizer that isn't verified, is confirmed but doesn't count. It now reads "Each match that counts will add to it", which matches How it works step 2.
2. **Follow-up issues.** #512 builds the opt-in organizer listing, and #513 updates the Privacy Policy for it first. Both are sub-issues of #492, opened before this PR's implementation.
3. **Layout (impeccable, against `site/DESIGN.md`).** One grid inside `.wrap`: `md:grid-cols-2`, `gap-x-16` and, stacked, `gap-y-[clamp(56px,7vw,96px)]` (the page's list gap, a fluid gap the "Tailwind values" rule allows). From `md` the columns share a top line, and Nothing to give up ends early, which reads fine at 768, 1024 and 1440. Stacked, the organizer `h2` gets no extra rule: the gap and the Headline size mark the new block, and a second rule inside one section would read as a new section.
4. **Nothing to give up's list.** The site's ruled list, as in How it works: `border-t pt-5`, an `h3` Title, the body in Muted 2.5 below, rows `gap-8`, `role="list"`.
5. **For organizers and apps.** "Send your matches. Pay nothing." is Lead size, semibold, Ink, `mt-7` under the `h2`; the paragraph is Lead in Muted, `mt-4`. "What you get:" and "The same for everyone:" are `h3` group labels at Body size, semibold, Ink (smaller than the Title on the left, so they read as labels, not item titles), `mt-12` and `mt-10` above, `mt-4` to their list. Both lists are ruled rows at Body size in Muted (`border-t pt-4`, `gap-4`), and the two "same for everyone" items start with an inline `strong` title in Ink, as the asks in Get involved do. Get in touch sits `mt-12` below.
6. **`#partners` is a named group.** The column has `role="group"` and `aria-labelledby="partners-title"`, so focus after the glide announces "For organizers and apps", and `aria-labelledby` is allowed on it. The section keeps `aria-label="Players and organizers"`.
7. **Get in touch.** As planned: `arrow-link rounded-full border border-line px-7 py-3.5 text-base font-semibold text-secondary hover:border-muted`, the filled button's focus outline, `data-tally-form="Kp50eD"`, `target="_blank" rel="noopener"` and the hidden "(opens a form)". The Line ring is faint, most in ivory, but the pill shape and the arrow carry it, and it matches the footer's GitHub ring. The Tally script's comment now names both buttons.
8. **humanizer.** Checked only. It found no AI-writing tells. The bold-title list and "No fees, no exclusivity and no contracts" match its patterns on the surface, but they are the site's list pattern and three concrete terms, so no change would make a line plainer. No wording changed.
9. **Live drive note.** Below `md`, "Get involved" wraps to two lines at 320 wide (40px tall, 20px at 375). The nav below `md` is unchanged by this PR (For organizers is hidden there), so this is from `main` and left for a later fix.
10. **Any number of ratings (maintainer's decision).** The maintainer wants Nothing to give up to say that players don't have to choose one rating and can send their matches to as many rating systems as they like. The intro is now "You don't have to pick one rating. Send your matches to OPEN and to every other rating you use.", and the third item is "Use as many as you like." "Your matches count in one more place" was present tense while no OPEN rating is live, and "Use both" assumed exactly one other rating. Wording such as "monopolies" stays off the page, because it would read as a comparison with another rating system (project plan Decision 1, `AGENTS.md` hard rule 4).
