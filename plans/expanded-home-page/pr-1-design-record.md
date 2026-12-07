# Plan: Record the site's design system with impeccable (issue #497)

Step PR 1 of `plans/expanded-home-page/plan.md`.

Risk tier: Low. The change adds documentation files only. Nothing under `site/public/` or `site/src/` changes, so the page, its CSS and its scripts stay byte for byte the same.

Domain skills: impeccable, invoke (`init` writes `PRODUCT.md`, `document` writes `DESIGN.md` and its sidecar). humanizer, invoke on the prose of both files before they are final. chrome-devtools-mcp, not applicable because the page does not change (the live drive is a byte comparison and a build). frontend-design, not applicable because impeccable covers it. Every other skill (Django, Expo, React, Celery, API, auth, payments, email) is not applicable because `site/` is a static page.

## Decisions

1. **Two impeccable steps.** `impeccable init` writes only `PRODUCT.md` (product truth). The visual system the issue lists belongs in `DESIGN.md`, which `impeccable document` (scan mode) writes, with its sidecar `.impeccable/design.json`. The run does both.
2. **Location: `site/`.** The maintainer chose `site/PRODUCT.md`, `site/DESIGN.md` and `site/.impeccable/design.json`. Both files describe openpb.org only. The app has its own components, so a root `DESIGN.md` could mislead app work. impeccable resolves its project from the folder it runs in, so it is run from `site/`.
3. **Product facts confirmed by the maintainer (December 7, 2026).**
   - Users: pickleball players visiting openpb.org, often on a phone, who want to know what OPEN is and whether to trust it. Organizers, and apps that could send match results, are a second audience with the same weight.
   - Purpose and position: OPEN is an open-source pickleball rating standard, always free for players, with no ads or paid tiers, and players can always export their data. The site explains it and collects interest. No OPEN rating is live yet.
4. **No live mode and no build path.** impeccable's live mode config (`.impeccable/live/config.json`) and the `buildPath` setting are left out. This session has no image generation, so there is no build path to record, and live mode is not needed to record a system.

## Acceptance criteria

1. `site/PRODUCT.md` exists in impeccable's product schema (with the `impeccable:product-schema 1` comment), platform `web`, and records Decision 3. It says nothing about ratings, data or a roadmap that is not true today (hard rule 3), names no competing rating system (hard rule 4), and contains no visual direction.
2. `site/DESIGN.md` exists in impeccable's DESIGN.md format (YAML frontmatter tokens, then the canonical sections in order) and records, matching `site/src/input.css` and `site/public/index.html`:
   - the two themes, black and ivory, with every color token in both themes (`light-dark(ivory, black)`), and the theme toggle;
   - Krona One for the wordmark only, Instrument Sans everywhere else;
   - ruled lists;
   - the scroll reveal, and that reduced motion and browsers without scroll-driven animations get the same page standing still;
   - one filled button per screen.
3. Every token value in `site/DESIGN.md`'s frontmatter appears in `site/src/input.css` (or, for a value the CSS takes from a Tailwind default or a type size or spacing set by a class in `site/public/index.html`, the doc says so). No value is invented. (Changed during the work: the type sizes and section spacing are `clamp()` classes in `index.html`, not values in `input.css`.)
4. `site/.impeccable/design.json` exists and follows the sidecar schema of the impeccable version used, carrying only what the frontmatter cannot hold (motion, breakpoints and art-direction variants, component snippets). File paths in `site/PRODUCT.md`, `site/DESIGN.md` and the sidecar are relative to `site/`, where impeccable resolves them. (Added during the work, after `impeccable doctor` reported paths written from the repo root as dead.)
5. No file under `site/public/` or `site/src/` changes, and `pnpm build` in `site/` passes. The built `site/public/assets/css/main.css` is identical before and after.
6. `plans/expanded-home-page/plan.md`: status set to `active` (issue #503 has not merged), and the PR 1 step ticked.
7. `site/AGENTS.md` says where the two files are, that impeccable runs from `site/`, and that a change to a token, font or pattern they describe updates `DESIGN.md` in the same PR.
8. Copy follows the repo's writing style: plain short sentences, no emojis, no em dashes, "open-source" with a hyphen in prose, "player", "match", "organizer".

## Files that change

- `site/PRODUCT.md` (new)
- `site/DESIGN.md` (new)
- `site/.impeccable/design.json` (new)
- `site/AGENTS.md`
- `plans/expanded-home-page/plan.md`
- `plans/expanded-home-page/pr-1-design-record.md` (this plan, which records the decisions and proof)

## Order of work

1. Record the proof baseline: `pnpm build` in `site/`, then `sha256sum site/public/assets/css/main.css` and `git ls-files -s site/public site/src | sha256sum`.
2. From `site/`, run impeccable `init` (reference `init.md`) with the facts in Decision 3 as the interview answers. Write `site/PRODUCT.md`. Commit it alone.
3. From `site/`, run impeccable `document` in scan mode (reference `document.md`): extract tokens from `site/src/input.css`, read `site/public/index.html`, `site/public/404.html`, `site/public/terms/index.html` and `site/public/assets/js/theme-toggle.js` for components and patterns, and `plans/about-redesign/` and `plans/site-content-v2/` for the reasons behind them. Write `site/DESIGN.md` and `site/.impeccable/design.json`. The qualitative language (overview voice) comes from the code and those plans, not new choices. Commit.
4. Check each item of criterion 2 against the code. If one is not true of the code (for example, a screen with two filled buttons), stop and return `BLOCKED` with the evidence rather than recording something false or changing the page.
5. Run humanizer over the prose of both files, then check criterion 8.
6. Update `site/AGENTS.md` (criterion 7) and `plans/expanded-home-page/plan.md` (criterion 6). Commit.
7. Gate and proof (below).

## Risks

- **Recording something false.** The issue's list is a summary. If the code disagrees, the code wins and the coordinator asks the maintainer (step 4).
- **Drift.** `DESIGN.md` copies values from `input.css`, and `app/src/routes/layout.css` mirrors the same block. The `site/AGENTS.md` rule (criterion 7) keeps it current. The app's copy is out of scope.
- **Tailwind scanning the new files.** `input.css` sources only `../public`, so Markdown and JSON in `site/` add no classes. Criterion 5's identical CSS proves it.
- **Deploy.** Only `site/public/` is published, so the new files are never served.

Not done: no change to the page, no live mode, no app design record, no root-level files.

## Proof

There are no automated tests in `site/`, and this change adds no behavior to test. The proof is:

- Criterion 5: the baseline and after hashes from step 1 match, `git diff --stat origin/main -- site/public site/src` is empty, and `pnpm build` passes.
- Criterion 3: a script lists every color hex and font name in the frontmatter of `site/DESIGN.md` and checks each appears in `site/src/input.css`.
- Criteria 1, 2, 4, 6, 7: read the files. From `site/`, `impeccable context` resolves `productPath` and `designPath`, and `impeccable doctor --json` reports no `design-md-dead-path`. (Changed during the work: `impeccable foundations site` never names the two files.) `node -e 'JSON.parse(require("fs").readFileSync("site/.impeccable/design.json","utf8"))'` passes.
- Criterion 8: `grep -nP '\x{2014}' site/PRODUCT.md site/DESIGN.md site/AGENTS.md` finds nothing.
- Live drive: none beyond the hashes, because the page is unchanged. The gate fully covers the change.
