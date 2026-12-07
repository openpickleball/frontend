# Plan: Add Your data and Who runs OPEN to the home page (issue #501)

Step PR 5 of `plans/expanded-home-page/plan.md`. The final copy, the page order and the decisions are there. This file says how this PR builds its part.

Risk tier: High. Same as the project plan: the home page deploys to openpb.org on merge, nothing in `site/` has automated tests, and this PR adds two sections with claims about data, governance and money that must be true on the day.

Domain skills: impeccable, invoke for the two sections' layouts, with `site/DESIGN.md` and `site/PRODUCT.md` as its context (run from `site/`). humanizer, invoke on the new copy, but the copy is fixed by the project plan: a suggestion changes a line only to make it plainer, and the change goes under Decisions below. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because impeccable covers it. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because `site/` is a static page.

## The gate

The issue waited until `GOVERNANCE.md` in `openpickleball/.github` says OPEN holds no funds and makes no Open Collective ledger claim (project plan Decision 3). `.github` PR #46 merged on December 7, 2026. Its Funds section now opens: "OPEN has no fiscal host yet, so it holds no funds and accepts none. Open Source Collective (OSC), a nonprofit fiscal host, declined OPEN's first application, and OPEN is applying again. ... Once OPEN has a fiscal host, every dollar in and out will be published." The gate is met.

## Acceptance criteria

From #501 and the project plan's step PR 5:

1. A section with id `data`, after `#players-and-organizers` and before `#open-source`, has a rule on top, the site's section spacing (`clamp(72px,11vw,148px)` above and below) and `aria-labelledby` pointing at its `h2` "Your data is yours". It holds three items, each a bold title and its body, in this order:
   - "Take it with you." "Download your full match and rating history any time, as a file you can keep."
   - "Never sold." "We never sell your data."
   - "Leave cleanly." "Delete your account in the app and your name, email and personal details go. Your matches stay, shown as "Private player", so your past opponents' ratings stay right."
   Then a link "Privacy Policy" to `/privacy/`, same tab (it stays on openpb.org).
2. A section with id `who`, after `#open-source` and before `#help`, with the same shell and `aria-labelledby` pointing at its `h2` "Who runs OPEN". It has two parts, each under an `h3`:
   - "Built to stay independent": the paragraph "Today the founder runs OPEN as interim steward, under a written charter and public rules. A five-person board will take over before any OPEN rating goes live, and no later than December 31, 2027."; then three items, each a bold title and its body: "No seat is for sale." "Donors and sponsors get no seat or say for their support."; "No company can take control." "No more than one board member can work for the same company, and members don't vote on anything they have a stake in."; "More than one kind of voice." "The board is meant to represent players, club and event organizers, developers, and people who know ratings or statistics."; then a link "How OPEN is governed" to `https://github.com/openpickleball/.github/blob/main/GOVERNANCE.md`, `target="_blank" rel="noopener"`, with the hidden "(opens in a new tab)".
   - "Not for sale": "Donations will be gifts. They will buy no tier, no access and no say. Players are never asked to give." and "We're setting up a home for donations. When it's ready, every dollar in and out will be public."
3. No donate link, no ledger link, no Open Collective link and no Tally button in either section. The project plan's bracket placeholder ("[A donate link and a public ledger link ...]") is not on the page.
4. The nav, the hero, the skip link, the footer and every other section are unchanged. `#promises` and `#partners` stay the only elements with `tabindex="-1"`. Neither new section needs one, because nothing glides to them.
5. Neither new section uses the three-column grid of Built in the open, the two columns of Players and organizers, or the check icons of Free, all of it in the same way. Each layout follows `site/DESIGN.md` (ruled rows, no cards, no shadows, tokens only, Headline section titles at most 20 characters), and differs from its neighbors on purpose (project plan Risks, "The page gets long").
6. Every new sentence is true today or worded with "will". The added lines have no em dash, no emoji, no "open source" without the hyphen. Each "OPEN rating" hit in them is a promise or a condition. No competing rating system is named, and nothing compares OPEN with one.
7. Copy check (project criterion 8): the new copy is checked on the day against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy, `funding.json` and the app in `app/`. The PR says what was checked and what failed.
8. `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md` and `site/.impeccable/design.json` describe the page as it is after this PR: the sections in order with their ids, the two new links, and any type or layout role the new sections add.
9. `pnpm build` in `site/` passes. The live drive checks both new sections in black and ivory, with reduced motion, at 320, 375, 768, 1024 and 1440 wide. `document.documentElement.scrollWidth` never exceeds `innerWidth`.
10. The project plan ticks PR 5, its Copy section matches the shipped wording with the bracket placeholder replaced by a plain note that no donate or ledger link shows until OPEN has a fiscal host, and Decision 3, the PR 5 step and the "fiscal host" Risk say the gate was met by `.github` PR #46.

## Copy check, done while planning (December 7, 2026)

Against `.github` main after PR #46 merged, and this repo at 56e31ae0:

- "interim steward", "five-person board", "before any OPEN rating goes live, and no later than December 31, 2027": `GOVERNANCE.md` lines 9, 16, 46.
- "No more than one board member can work for the same company": `GOVERNANCE.md` line 48 ("work for, or be paid by, the same company or organization"). The page says less than the rule, which keeps it true.
- "don't vote on anything they have a stake in": Conflicts of interest ("must disclose any financial or professional interest in a decision, and must not vote on it").
- "Donors and sponsors get no seat or say": `GOVERNANCE.md` line 49.
- "is meant to represent players, club and event organizers, developers, and people who know ratings or statistics": line 46 ("should represent").
- "We're setting up a home for donations ... every dollar in and out will be public": `GOVERNANCE.md` Funds after PR #46, and `funding.json` ("every dollar in and out will be public", "OPEN can't take donations yet: it is setting up a fiscal host").
- "Players are never asked to give": `funding.json` ("players are never asked for money") and the organization profile's money rule 2.
- "Download your full match and rating history any time, as a file": Privacy Policy, "Getting a copy of your data" (saved as one file; holds your matches and your demonstration ratings and their history). The charter's Portable data term.
- "We never sell your data": Privacy Policy ("we never sell your data").
- "Delete your account in the app ... Private player ... opponents' ratings": Privacy Policy, "Deleting your account" (names and personal details emptied, email removed, shows as "Private player", the Ledger of matches and ratings stays).

The implementer repeats this check on the day the PR opens (criterion 7) and adds `ROADMAP.md` and the app.

## Files that change

- `site/public/index.html`: the `#data` section between `#players-and-organizers` and `#open-source`, the `#who` section between `#open-source` and `#help`, each with a short comment above it like the other sections.
- `site/src/input.css`: only if the layout needs something Tailwind's defaults and the existing tokens don't give (likely nothing).
- `site/AGENTS.md`: the home page bullet (the sections in order).
- `site/PRODUCT.md`: only where it lists sections or what the page says (check; likely no change).
- `site/DESIGN.md` and `site/.impeccable/design.json`: Layout (sections in order), and Typography or Components only if the new sections add a role.
- `plans/expanded-home-page/plan.md`: tick PR 5, Copy section placeholder, Decision 3, the PR 5 step and the "fiscal host" Risk, a new Decision for this PR.
- This file: Decisions as the work goes.

## Order of work

1. Add `#data` after `#players-and-organizers`.
2. Add `#who` after `#open-source`.
3. `pnpm build`, live drive, adjust spacing within `DESIGN.md`'s rules.
4. Copy check (criterion 7), recorded for the PR body.
5. Docs (`site/AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, sidecar) and the project plan.

## Design

Impeccable decides the details within `DESIGN.md` and records them under Decisions. Starting points:

- Both sections use the shell of `#how` and `#free`: `<section id="..." aria-labelledby="...-title" class="border-t border-line py-[clamp(72px,11vw,148px)]">`, `.wrap` inside, the Headline `h2` (`reveal max-w-[20ch] text-[clamp(30px,3.6vw,48px)] leading-none font-medium tracking-tight text-balance`).
- Your data is yours: short, so it should read as a quick stop. Ruled rows with a bold title and a Muted body, as in Nothing to give up, but laid out so it does not repeat Built in the open's three columns right below it: for example a single stacked column of ruled rows at `max-w-2xl`, or the title in one column and the rows in another from `md`. The Privacy Policy link uses the underlined text link style of "Read the charter" and "See the code", without the new-tab parts.
- Who runs OPEN: two parts, each with an `h3` at Title size (`text-xl font-semibold`). Part one: the paragraph at Lead size in Muted, then the three ruled items, then the "How OPEN is governed" link in the same underlined style as "Read the charter". Part two: the two short paragraphs. The parts may sit side by side from `md` (part one wider) or stack with the site's list gap between them; impeccable picks against what the neighbors do.
- `reveal` on titles, intros and list items, as elsewhere. `role="list"` on any `ul` with no markers, as PR 3 and PR 4 did. Colors from tokens only.

## Risks

- **A money line goes stale.** "We're setting up a home for donations" stops being true when a fiscal host approves OPEN. PR 6 adds the general rule to `site/AGENTS.md` that a time-bound line is checked again when an event makes it false, with a fiscal host as an example. Until then this plan and the PR body name it.
- **"No later than December 31, 2027."** A dated promise copied from `GOVERNANCE.md`. If governance moves the date (only the board can move it later), the page must follow.
- **"Your matches stay, shown as Private player".** True only when something depends on the profile. A player with no match has nothing to show. The line speaks about matches that exist, so it holds.
- **Page length.** Two more sections make eight. The live drive judges whether each adds something, and the PR raises it if not.
- **The GitHub link in the body.** Decision 17 already allows it. It opens in a new tab with the hidden text, like "Read the charter".

Not done here: no nav change, no donate button, no link to Open Collective, no Tally button, no change to Built in the open or Get involved (PR 6 rewrites Get involved).

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1, 2, 4: read the diff and the rendered text in the live drive. `grep -n -E 'id="(data|who)"' site/public/index.html` returns two lines, in the order `#players-and-organizers`, `#data`, `#open-source`, `#who`, `#help` (`grep -n -E '<section id="' site/public/index.html`). `grep -c 'tabindex="-1"' site/public/index.html` returns 2. Measured on `main` at 56e31ae0: `grep -c -E 'id="(data|who)"'` returns 0, and `grep -c 'tabindex="-1"'` returns 2.
- Criterion 3: `git diff origin/main -- site/public | grep '^+' | grep -n -i -E 'opencollective|donate|tally|\['` returns nothing that is a link or a placeholder (each hit read by hand).
- Criterion 1, live: the Privacy Policy link opens `/privacy/` in the same tab. Criterion 2, live: How OPEN is governed opens GitHub's `GOVERNANCE.md` in a new tab.
- Criteria 5, 9: `pnpm build` output; screenshots of each new section at each width in both themes and with reduced motion; `scrollWidth` readings; the accessibility tree shows regions "Your data is yours" and "Who runs OPEN" with their headings and lists.
- Criterion 6: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 7: the copy check in the PR body, dated.

## Decisions

1. **Your data is yours layout (impeccable, against `site/DESIGN.md`).** From `md`, one 12-column grid inside `.wrap` with `gap-x-12`: the `h2` in the left 5 columns, and the list and the Privacy Policy link in the right 7, their tops in line. Stacked below `md` with `gap-y-12`. The `h2` has `md:self-start`, so it is only as tall as its text. As a stretched grid item it was 456px tall at 1024 by 768, and its scroll reveal ran over the whole box, so it was still at opacity 0.91 with its top at mid screen. With `md:self-start` it is 37px tall and at opacity 1 there. It is the only section whose title sits beside its content, so it reads as a quick stop and does not repeat the two equal columns above it or the three columns of Built in the open below it. The list is the site's ruled list, as in Nothing to give up: `border-t pt-5`, an `h3` Title, the body in Muted `mt-2.5`, rows `gap-8`, `role="list"`. The Privacy Policy link is the text link of "Read the charter", `mt-12`, without `target` or the hidden new-tab text.
2. **Who runs OPEN layout.** The `h2` across the column, then the two parts at the list gap (`mt-[clamp(56px,7vw,96px)]`), side by side from `md` in 7 and 5 of 12 columns with `gap-x-12`, stacked below `md` at the same fluid gap. Each part opens with an `h3` at Title size. Part one: the paragraph at Lead size in Muted (`mt-4`), then three ruled Body rows (`border-t pt-4`, `gap-4`, `mt-8`), each opening with an inline `strong` title in Ink, as in "The same for everyone:", so they read as terms under the paragraph and not as a second Title list right after Your data is yours. Then "How OPEN is governed" (`mt-8`), the same text link as "Read the charter", with `target="_blank" rel="noopener"` and the hidden "(opens in a new tab)". Part two: the two paragraphs at Lead size in Muted, `mt-4` apart. The unequal columns under one shared title differ from Players and organizers, whose equal columns each have their own `h2`.
3. **Column gap `gap-x-12`, not `gap-x-16`.** Eleven 64px gaps need 704px. At a 768px window with a classic 15px scrollbar, the `.wrap` content box is 691.6px, so with `gap-x-16` every track computed to 0px and the right column ended at x=734.7, past the content edge at 722.3 (735.0 against 729.5 at 775, and in line only from 782). Eleven 48px gaps need 528px and fit. Measured with the scrollbar forced, because overlay scrollbars in headless Chrome hide it. Players and organizers keeps `gap-x-16`, because its grid has two columns and one gap.
4. **No new token, type role or CSS.** Both sections use classes already on the page. `site/src/input.css` is unchanged. `site/DESIGN.md` names the two sections in its overview, Title, Lead, Sections and ruled list, and lists the in-page text links, with Privacy Policy as the one that stays in the same tab. The sidecar names them in the overview, the Title and Lead purposes, and the Ruled List Item and Text Link components.
5. **humanizer.** Checked only. The bold-title lists and the groups of three ("no tier, no access and no say", three items per list) match its patterns on the surface, but they are the site's list pattern and concrete terms. "Never sold." over "We never sell your data." restates the title, but the body is the claim itself. No line would get plainer, so no wording changed.
6. **impeccable detector.** `impeccable detect --changed` reports only page-wide findings that were there before this PR: "cramped padding" on every ruled item and section (the rule-on-top pattern, with `pt-4` or `pt-5` below it), the pill radius, Instrument Sans as an overused font (the face `DESIGN.md` names) and an aphoristic cadence across the page's fixed copy. None was acted on.
7. **Live drive judgment: both sections add something.** Your data is yours is the only place the page says what leaves and what stays when a player deletes an account, and that their data is never sold. What we promise only says the data can be downloaded. Who runs OPEN is the only place the page says who runs OPEN today, when the board takes over and how donations will work. Both are short (751px and 1,179px tall at 320 wide), and the layouts differ from their neighbors, so the page does not read as one list repeated. Eight sections below the teaser is long, but neither section repeats another.
8. **Copy check on the day (December 7, 2026).** Against `.github` main at c5dc543e, this repo at 39ecc6c1 and the app in `app/src`. Everything in "Copy check, done while planning" still holds. Added: `ROADMAP.md` puts data export and the public app under Later and the privacy policy under "Required before ratings go live", which conflicts with "Download your full match and rating history any time" and with the app's live export and the published Privacy Policy. That is the stale roadmap the project plan's maintainer step already names (update `ROADMAP.md` in `.github`), not a fault in this copy. The app matches the page: `delete-account-dialog.svelte` says the email address, password, names and other details go, and matches stay with the player shown as "Private player" so other players' ratings don't change, and Settings, Copy of your data emails a link to save the copy. `GOVERNANCE.md`'s expense policy still describes paying expenses through Open Collective once OPEN has a host. It makes no ledger claim and holds no funds today, so the gate holds.
