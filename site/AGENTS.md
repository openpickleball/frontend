# site/

The public page at openpb.org. The app is live separately, at app.openpb.org.

- `public/` is the only folder that gets published.
- `public/index.html` is the home page: the one-screen teaser at the top (the wordmark, the `h1` and two text links, "I'm a player" to `#promises` and "I run events or an app" to `#partners`), then the sections below it (`#promises`, which is "What we promise" and opens with the lead that has no room in the teaser, then `#how`, which is "How it works": three steps from a match to a rating, and the line about demonstration ratings and testing before anyone relies on one, then `#free`, which is "Free, all of it", a checklist, then `#players-and-organizers`, two columns from `md`: "Nothing to give up" for players and "For organizers and apps", the column `#partners`, then `#data`, which is "Your data is yours": three ruled items and a "Privacy Policy" link to `/privacy/` in the same tab, then `#open-source`, which explains open-source in plain words, then `#who`, which is "Who runs OPEN": "Built to stay independent" (the interim steward, the board, three ruled items and a "How OPEN is governed" link to `GOVERNANCE.md` on GitHub) and "Not for sale" (donations, and the home for them being set up, with no donate or ledger link until OPEN has a fiscal host), then `#status`, which is "Where we are": a short intro, then two lists, "Done" and "Next", side by side from `md`, each item marked by its list heading and an icon hidden from screen readers, then `#help`, which is "Get involved": four asks, each a bold lead-in (organizers and apps send match results, code and data help on GitHub with a "See the code" link, the first board, updates), then the one filled button and the email). The nav has About (to `#promises`), For organizers (to `#partners`) and Get involved (to `#help`). Below `md` only Get involved shows. The skip link goes to `#promises`. It is styled with the Tailwind CLI. `src/input.css` compiles to `public/assets/css/main.css`. The output is generated, so edit the input.
- Scrolling from the teaser into `#promises` is animated with CSS scroll-driven animations (`.hero`, `.hero-copy`, `.hero-art`, `.reveal` in `src/input.css`). Browsers without them, and reduced motion, get the same page standing still. The two hero links (`data-glide`) glide to their target (`#promises` and the `#partners` column) with a short script at the end of `index.html`, then move focus to it, so each target has `tabindex="-1"` and `outline-none`. No other element on the home page has `tabindex`. Reduced motion jumps.
- Two themes: black and ivory. Each color token in `src/input.css` is `light-dark(ivory, black)`. The system setting decides unless the visitor picks one with the toggle at the top right. The choice is saved in `localStorage` and applied by a script in the `<head>` of every page except the `/about/` redirect. The toggle's script is `public/assets/js/theme-toggle.js`, shared by every page with the toggle. Use the color tokens (`stroke-line`, `fill-secondary` and so on), not hex values, and the `light:` variant for anything else that differs. The ivory theme turns the horizon render into a green ball on ivory (`hero-green`): the `#ball-green` SVG filter in `index.html` maps black to green, and a circle mask per render, fitted with `design/tools/fit-ball-mask.py`, hides the black around the ball.
- Links that leave openpb.org open in a new tab: `target="_blank" rel="noopener"` plus a visually hidden "(opens in a new tab)".
- Visible text spells the term "open-source", with a hyphen, as noun and adjective (see the Decisions in `plans/open-source-explainer/plan.md`). Ids and anchors such as `#open-source` are not visible text and keep their form.
- Only say what is true today, and word a promise with "will". The page may say how a match reaches a rating (who sends it, that the players confirm it or are told about it, that the public code rates each match that counts, that the player sees the result), as How it works does. Where we are may list what is done and what is next, in plain words, with no dates and no method. Don't add other copy or graphics about the rating method (its factors, scale or formula), rating data or the roadmap until they are published (see `plans/expanded-home-page/`, Decisions 8 and 9).
- A time-bound line on the page is checked again when an event makes it false, and changed in the same PR or the next one. Such events include the board being seated, the rules being published, a fiscal host being found, an API shipping and starting ratings being seeded from another rating. Before any PR that touches the page, check Where we are against `ROADMAP.md` and the app, and move items that have finished.
- A confirmed match is not always a match that counts. A confirmed match can still be held as a possible repeat, or come from an organizer that isn't verified, and then it doesn't count toward ratings. Write "a match that counts", not "a confirmed match", when the copy means a match that feeds a rating.
- The "Get involved" button and the "Get in touch" button in `#partners` open the Tally interest form `Kp50eD` as a popup. `https://tally.so/widgets/embed.js` loads in the `<head>`, and a short script at the end of `index.html` calls `Tally.openPopup` with `hideTitle: true`. Without that script, each link opens the form in a new tab. Get involved is the page's one filled button, and Get in touch is an outline pill.
- `public/about/index.html` only redirects old `/about/` links to `/#promises`. Outside links to `/#about` land at the top of the page.
- `public/404.html` uses the same styles.
- `public/terms/index.html` (Terms of Service) and `public/privacy/index.html` (Privacy Policy) are served at `/terms/` and `/privacy/` and linked from the footer of every page that has one. Their body text is styled by the `legal` utility in `src/input.css`. Each shows a version and effective date. The Privacy Policy follows the backend's `docs/privacy/personal-data-inventory.md` and its ADRs. When the inventory changes what OPEN collects, who sees it or how long it is kept, update the policy to match. See `plans/legal-pages/`. The Privacy Policy's "Cookies and browser storage" section (`/privacy/#cookies`) lists every cookie, storage key and third-party script on the site and in the app, and every footer links "Cookies" to it. Adding or changing one means updating that section.
- `public/funding.json` is OPEN's [funding.json](https://fundingjson.org) manifest, served at `https://www.openpb.org/funding.json`. The `engine`, `backend`, `frontend`, and `rating-spec` repositories each have a `.well-known/funding-manifest-urls` file pointing to it. Keep it true today, like the rest of the site.
- The logo is `public/assets/img/mark.svg`. `mark.svg` and `favicon.svg` come from `design/tools/export-logo.py`; `favicon-48.png` and `apple-touch-icon.png` are browser renders of `favicon.svg`. See `plans/about-redesign/`.

## Design record

- `PRODUCT.md` (who the site is for and what it may say) and `DESIGN.md` (its colors, type, layout, components and motion) live in `site/`, with `DESIGN.md`'s sidecar at `.impeccable/design.json`. They describe openpb.org only, not the app.
- Run impeccable from `site/`, so it finds these files. From the repo root, pass `--target site/...`, for example `impeccable context --target site/public/index.html`. A bare run from the root finds no record and asks to create a new one there.
- File paths in the two files and the sidecar are relative to `site/`.
- A change to a color token, font or pattern that `DESIGN.md` describes updates `DESIGN.md` and its sidecar in the same PR.

## Tailwind values

Follow the same order as the app's [Reuse before you build](../app/AGENTS.md#reuse-before-you-build): a native element, then Tailwind's default scales, then the color tokens in `src/input.css`. Avoid arbitrary values in square brackets unless they need `env()` or `calc()`, and say why in a comment.

Values left on purpose: `clamp()` font sizes and gaps (fluid, no default), `-mr-[0.1em]`, `gap-[0.32em]` and `size-[1.25em]` (relative to the wordmark size), `max-w-[20ch]` (heading measure), the art grid rows and `object-[...]` positions (fitted to the render).

## Commands

- `pnpm dev` rebuilds the CSS on change.
- `pnpm build` produces the minified CSS.

To view the site, serve `public/` (the `site` entry in `.claude/launch.json` does this) and open `/`.

## Deployment

Merging changes under `site/` to `main` deploys the site to production. PRs run the build only.
