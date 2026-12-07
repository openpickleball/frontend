# Plan: Replace About with a new hero and What we promise (issue #498)

Step PR 2 of `plans/expanded-home-page/plan.md`. The final copy, the page order and the decisions are there. This file says how this PR builds its part.

Risk tier: High. Same as the project plan: the home page deploys to openpb.org on merge, nothing in `site/` has automated tests, the PR rewrites copy that is live, and the hero must still fit its render at every aspect ratio.

Domain skills: impeccable, invoke for the hero and the What we promise layout, with `site/DESIGN.md` and `site/PRODUCT.md` as its context (run from `site/`). humanizer, invoke on the new copy, but the copy is fixed by the project plan: a humanizer suggestion changes a line only to make it plainer, and the change goes under Decisions below. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because impeccable covers it. Every other skill (Django, allauth, Expo, React, Celery, API, payments, email) is not applicable because `site/` is a static page.

## Acceptance criteria

From #498 and the project plan's step PR 2:

1. The hero `h1` is "Your rating belongs to you." Under it, the lead: "OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no ads, no investors. Its code is public, so anyone can check how it works." (criterion 7 moved it, see Decisions).
2. "Learn more" is gone. In its place, two text links in one style and of equal weight: "I'm a player" to `#promises` and "I run events or an app" to `#help`. Both glide (`data-glide`), and reduced motion jumps.
3. A section with id `promises` replaces `#about`, its `h2`, intro and four pillars. It has the `h2` "What we promise", the intro paragraph, an ordered list of the five promises in the charter's order with the wording in the project plan, then the line "Before anyone relies on an OPEN rating, we'll test it on real matches and publish how accurate it is.", then a "Read the charter" link to `https://github.com/openpickleball/.github/blob/main/CHARTER.md` that opens a new tab with the hidden "(opens in a new tab)". It is the first section after the teaser: more space above, no rule on top, as `#about` had. It has `tabindex="-1"` and `outline-none`, and `aria-labelledby` its `h2`.
4. `#help` has `tabindex="-1"` and `outline-none`, because the hero's organizer link glides to it and the glide calls `focus()`.
5. The skip link and the nav's About link point to `#promises`. The Open-source nav link is gone, so the nav is About and Get involved. `site/public/about/index.html` redirects to `../#promises` (meta refresh, `location.replace` and the fallback link).
6. The footer tagline is "Open Pickleball Evaluation Network. A free, open-source pickleball rating system, driven by the community." The legal bar gains a "Charter" link to `CHARTER.md` on GitHub that opens a new tab with the hidden "(opens in a new tab)". Everything else in the footer stays.
7. Hero fit: the wordmark, `h1`, lead and links fit in the top grid row without overlapping the ball's crest at 320x568, 375x667, 768x1024, 1024x768, 1440x900 and a short landscape screen (900x430). If the lead does not fit, it moves out of the hero to open What we promise, above its intro, and the hero keeps the `h1` and the two links. The choice is recorded under Decisions below.
8. No `#about` and no "Learn more" left in `site/public/`. No unused CSS left behind for removed parts (the `shimmer` utility and its keyframes).
9. Every new sentence is true today or worded with "will". The added lines have no em dash, no emoji, no "open source" without the hyphen. Each "OPEN rating" hit in them is a promise or a condition.
10. Copy check (project criterion 8): the new copy is checked on the day against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy and `funding.json`. The PR says what was checked and what failed.
11. `site/AGENTS.md`, `site/DESIGN.md`, `site/.impeccable/design.json` and `site/PRODUCT.md` describe the page as it is after this PR: the sections and their ids, the hero links, the glide targets, the nav and the redirect.
12. `pnpm build` in `site/` passes. The live drive checks black and ivory, reduced motion, and 320, 375, 768, 1024 and 1440 wide, plus the short screen. `document.documentElement.scrollWidth` never exceeds `innerWidth`. Every new link reaches its target, external links open a new tab, and keyboard focus lands on `#promises` and `#help` after a glide.
13. The project plan ticks PR 2 and records the hero fit decision and any wording change.

## Files that change

- `site/public/index.html`: hero copy and links, `#promises` in place of `#about`, `#help` tabindex, skip link, nav, footer. The glide script's comment says "the hero links" instead of "Learn more".
- `site/src/input.css`: the hero link style. Remove `shimmer` and its keyframes if neither hero link uses it. Comments that say "about" or "Learn more" follow the page.
- `site/public/about/index.html`: redirect to `../#promises`.
- `site/AGENTS.md`: the home page bullet (sections and ids), the scroll bullet ("Learn more" glides there), the `/about/` redirect bullet.
- `site/DESIGN.md` and `site/.impeccable/design.json`: Sections (the first section is `#promises`), Lists (no About four-column list, describe the promises list), Links ("Learn more" becomes the hero links), Nav link (About and Get involved), Motion (Glide targets, Shimmer if removed).
- `site/PRODUCT.md`: `/about/` redirects to `/#promises`. Its "no copy about the rating method, data or roadmap" line stays: this PR adds none (PR 3 and PR 6 rewrite it).
- `plans/expanded-home-page/plan.md`: tick PR 2, record decisions.

## Order of work

1. Hero: `h1`, lead, two links, the style they share. Remove "Learn more".
2. What we promise in place of About, with the Proven first line and Read the charter.
3. `#help` tabindex, skip link, nav, `/about/` redirect.
4. Footer tagline and Charter link.
5. CSS cleanup, `pnpm build`.
6. Live drive. Decide hero fit, move the lead if it must, drive again.
7. Docs (`site/AGENTS.md`, `DESIGN.md`, sidecar, `PRODUCT.md`) and the project plan.

## Design

- Hero links: text links, same size and color, side by side with a gap, wrapping to two lines on a narrow screen. Neither one is a button (the One Button Rule: Get involved keeps the only filled button). Both use the site's text link style (Ink, underlined, 4px offset, hover Muted), and the shimmer goes, with its CSS and its `DESIGN.md` entries (the maintainer chose this when approving the plan). impeccable may refine spacing and size within `DESIGN.md`.
- Lead: it did not fit in the hero (Decision 1), so it opens What we promise above the `h2`, at the Lead size in Ink, `max-w-2xl`, like the first paragraph About had.
- `h1`: keeps today's size and style.
- What we promise: the site's section pattern (title, intro in Muted at the Lead size, `max-w-2xl`). The list is an `<ol>` of ruled items, one column, number shown before each item's title, each item a bold title and Muted body. Five items do not split evenly into columns, and the numbers carry the order. The Proven first line and Read the charter follow the list. `reveal` on the title, intro and items, as About had.

## Risks

- **Hero fit** is the riskiest step. The top grid row is about 248px tall at 320x568 and the lead may need about seven lines there. Criterion 7 has the fallback.
- **Glide to `#help`**: `#help` is the last section, so the page may not scroll far enough to put it at the top. The glide still ends at the bottom and focus still moves. Check it in the drive.
- **The old `#about` anchor**: outside links to `/#about` land at the top. Accepted by the project plan (Risks).
- **ROADMAP.md**: still lists data export and the public app as Later, organizer upload as not built and the privacy policy as unpublished. Promise 4 says players can download their history today, which is true in the app. The issue makes a maintainer's `ROADMAP.md` update a gate before merge, not before work. The PR says it is blocked on it.

Not done here: no change to the meta and Open Graph descriptions ("Your pickleball rating, always free.", still true), no How it works, no `#partners`, no change to Built in the open or Get involved copy.

## Proof

No automated tests exist for `site/`. Proof:

- Criteria 1 to 6: read the diff, and in the live drive read the rendered text and follow each link.
- Criterion 7: screenshots of the hero at each listed size, both themes.
- Criterion 8: `grep -rn '#about\|Learn more' site/public` returns nothing. `grep -n shimmer site/src/input.css site/public/index.html` returns nothing if the shimmer is removed. Measured on `main` at 720b7527: `grep -rln '#about' site/public` lists `site/public/index.html` and `site/public/about/index.html`, so the grep does find the phrase when present.
- Criterion 9: `git diff origin/main -- site/public | grep '^+' | grep -nP '\x{2014}|[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|open source'` returns nothing; `grep -n 'OPEN rating'` on the added lines, each hit read by hand.
- Criterion 10: the copy check in the PR body, dated.
- Criterion 12: `pnpm build` output; live drive screenshots and `scrollWidth` readings; focus after each glide read with `document.activeElement.id`.

## Decisions

1. **Hero fit: the lead moves out of the hero.** It opens What we promise, above the `h2`, at the Lead size in Ink, so the first thing under the teaser says what OPEN is. The hero keeps the wordmark, the `h1` and the two links. Measured in the live drive with the lead in the hero (black theme, same in ivory), as the copy's height against the top grid row, and the hero's height against the screen. The crest sits at the image's object-position share of the hero (56% tall, 44% land, 40% wide, the tops of the mask circles):
    - 320x568: copy 322px, row 248px. The hero grew to 737px, so the ball dropped below the fold.
    - 375x667: copy 322px, row 291px. The hero grew to 737px.
    - 768x1024: copy 273px, row 447px. Fits, 214px clear of the crest.
    - 1024x768: copy 290px, row 264px. The hero grew to 846px.
    - 1440x900: copy 362px, row 309px. The hero grew to 1053px.
    - 900x430: copy 282px, row 174px. The hero grew to 765px.

   It overflowed at five of the six sizes, so it moved. Without the lead, every size is one screen tall and the copy clears the crest: 320x568 103px, 375x667 137px, 768x1024 258px, 1024x768 105px, 1440x900 124px, 900x430 14px (after decision 2).
2. **Short screens tighten the hero spacing.** Even without the lead, the copy was 193px in a 174px row at 900x430 and grew the hero to 525px. `main` overflows there too (the old copy measured 189px, the hero 514px), but criterion 7 asks for a fit. On `short:` screens the copy's padding drops from `py-3` to `py-1`, the `h1` margin from `mt-7` to `mt-4` and the links' margin from `mt-5` to `mt-3`. The copy is then 157px and the hero 430px.
3. **Humanizer:** no line changed. The copy is short and concrete, with no inflated words, no dashes and no filler, so nothing could be made plainer.
4. **Promises layout:** from `md`, each ruled row puts the number and title in 5 of 12 columns and the promise in the other 7, so five rows of short text use the width without a sixth empty column. Below `md`, the title sits above the promise. Numbers are Muted text inside each `h3`, hidden from screen readers because the `<ol>` gives the position, with a space before the title so the heading's text content reads "1 Free, forever.".
5. **One glide at a time, and the player can take over.** A second hero link click while a glide runs cancels it and starts from the current scroll position. The first version restored `scroll-behavior` from the cancelled glide, so the page snapped back and smooth anchor scrolling stayed off until reload. A wheel, touch or key, or a click on any other in-page link such as the header's, stops a running glide where it is: no hash, no focus change, and the page's own `scroll-behavior` is back before the browser follows that link, so it scrolls as it normally does. Before this, the glide pulled the page back to its own target and took the player's click. The glide's end is clamped to the bottom of the page, so a glide to `#help` on a tall screen eases to a stop instead of stalling before focus moves.
