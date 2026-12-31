# Plan: Unlisted flyer page with a sign-up QR code for event TVs (issue #996)

**Status:** done. Approved on December 28, 2026, and merged the same day in #1008, before the pilot opened, by the maintainer's decision. The hold in Decision 6 no longer applies. A test with a real TV and tablet is left for Brad (see Proof).

Risk tier: Medium. It is small and only adds a page, but staying awake depends on the browser and the device, and the site has no automated tests, so nothing in CI can show that the page works.

Domain skills: `frontend-design` and `impeccable`: not applicable, because the page uses the site's tokens, type and QR pattern as they are, and a prototype settled the layout. `test-driven-development`: not applicable, because `site/` has no test runner and this plan adds none. The checks under Proof stand in for it. Django, Expo, React, email and data skills: not applicable (static HTML).

## Goal

An organizer opens `openpb.org/flyer/` on a tablet and casts it to a TV. A player walking past understands in a few seconds what OPEN is, why their matches matter and how to sign up.

## What is true today

Checked on December 27, 2026, on `main` at d504a326. No file under `site/` changed between that and 430ec09a, which the work starts from.

- **A merge publishes the page.** The live `open-sites` app has `deploy_on_push: true` (see the comments on #996 and #778). `.github/workflows/deploy-pages.yml` also publishes `site/` to `openpickleball.github.io/frontend/` on every merge, and `/frontend/organizers/` answers 200 there. So turning `deploy_on_push` off would not make an early merge harmless.
- `https://app.openpb.org/account/signup` is the app's Create account route (`app/src/routes/account/signup`).
- **Safari can refuse to keep the screen on until somebody touches the page.** WebKit's `WakeLock.cpp` refuses a request while the permission is still to be asked, unless there was a press just before or an earlier request on this page came from one. Chromium allows a request on load. An iPad is a likely tablet here, so the page also asks on a press.
- The site has no Content Security Policy, and no tests. CI only builds it (`teaser-build`). No workflow skips draft pull requests.

## Acceptance criteria

1. `/flyer/` shows the QR code as the largest thing, with "Scan to sign up. It's free." above it and `app.openpb.org/account/signup` below it as a real link. It also shows the mission and why matches matter.
2. The QR code, decoded by software from a screenshot of the page, gives exactly `https://app.openpb.org/account/signup`. It is a committed SVG, black on white, with a quiet zone of 4 modules, in both themes. The address has no tracking.
3. Nothing scrolls at 1280 x 720, 1920 x 1080, 1024 x 768 and 1280 x 800, or at tablet windows made shorter by the browser's bars (1194 x 715, 1024 x 650), in both themes, in Chromium and WebKit. The margin is at least 5% on each side at those sizes.
4. On a phone the page reads in one column. It never scrolls sideways at 320px, also at 200% text size.
5. The page asks for a screen wake lock when it opens, when it comes back into view and on a press or a key while it holds none. Without support, or after a refusal, it shows nothing about it, throws nothing and works the same.
6. One `h1`, an `h2` for each of the two other parts, a text alternative on the QR code, and visible keyboard focus on the link. No nav, Sign in, theme toggle or footer. No motion.
7. The page has `noindex`. It is not in `sitemap.xml`, `robots.txt`, the nav, the footer or any link on the site.
8. Every line agrees with `PILOT.md` as it will be once the pilot is open. No rating is called official or an OPEN rating, and no line says that every match will count or be used.
9. `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md` and its sidecar describe the page. `site/AGENTS.md` says when to check its copy again, in words that hold whether or not a merge publishes the site.

## Copy

> OPEN
>
> **Your rating belongs to you.** (`h1`)
> OPEN is a free, open-source pickleball rating system, built by volunteers. No ads, no subscriptions, and no company or person will control it.
>
> **Your matches help launch it.** (`h2`)
> Real match results help us test and improve the ratings before any can become official.
>
> Ratings are pilot ratings for now. They are for testing and can change. Matches are permanent, even if you delete your account. Ages 13 and up.
>
> **Scan to sign up. It's free.** (`h2`)
> (QR code) app.openpb.org/account/signup

What differs from the issue's draft, and why:

- "Every match you record helps us..." is now "Real match results help us...". A voided or disputed match, or one held as a possible repeat, does not help the ratings, so "every" would promise too much.
- "before they become official" is now "before any can become official". `PILOT.md` leaves that decision to the board, so the page must not promise it.
- "Matches are permanent" gains "even if you delete your account". `PILOT.md` puts that in its short version, and a player should know it before they sign up.
- "No ads, no subscriptions..." comes from the issue's own list. "will control" matches the home page's third promise, because the interim steward runs OPEN today.

The text alternative is "QR code that opens Create account in the OPEN app". The tab title is "Sign up · OPEN Pickleball".

## Files that change

- `site/public/flyer/index.html` (new). The head of `/organizers/`: charset, viewport, title, `noindex` with a comment that says why, the theme colors, the canonical link, the icons, the font preloads and the script that applies a stored theme. No description and no `og:` tags, because the page is not for sharing. The body is one `main` with two parts: the copy and the scan part. The link opens a new tab with the usual hidden text, as every link that leaves openpb.org does.
- `site/public/assets/img/qr-signup.svg` (new, about 3 KB). Made once with `uqr` (already in `app/`): `encode(url, { border: 4, ecc: 'M' })`, which gives version 3, 37 modules with the quiet zone. A white rectangle and one black path, with `shape-rendering="crispEdges"`. A higher error level would need more, smaller modules, which are harder to scan from far away.
- `site/public/assets/js/keep-awake.js` (new), in the style of `theme-toggle.js`. See Staying awake.
- `site/src/input.css`: one `flyer` utility. Every size on the page follows one length, the smaller of 1% of the window's height and 0.6% of its width, with a floor in `rem` for phones. Tailwind's fixed steps cannot fit one layout to both 720p and 4K, which the comment says. Colors and fonts are the tokens.
- `site/AGENTS.md`: one new item. What the page is and why it is unlisted, that `robots.txt` must not name it, how to make the QR code again if the sign-up address changes, that Safari may need one tap, and the hold: "Keep the page off `main` until the pilot is open." Its copy is checked against `PILOT.md` on the day it goes online, whenever `PILOT.md` changes, and when ratings become official. It says nothing about how a merge reaches openpb.org.
- `site/PRODUCT.md`: the page in the list of pages. The sentence before it, about deploys, stays for Brad's decision on #778.
- `site/DESIGN.md` and `site/.impeccable/design.json`: a "Flyer" component, with its one length and the white QR panel, and the page in the lists of pages that say what each one has.
- This plan.

Not changed: `sitemap.xml`, `robots.txt`, the home page, the root `AGENTS.md` and the Privacy Policy. The page only reads the `theme` name that the policy already lists, and saves nothing.

## Staying awake

1. If `navigator.wakeLock` is missing, do nothing.
2. `ask()` returns at once while a request is out, while a lock is held (`sentinel && !sentinel.released`) or while the page is hidden. Otherwise it requests `"screen"`, keeps the sentinel, and ignores a refusal.
3. Call it on load, on `visibilitychange`, on `pageshow` when restored from the back-forward cache, and on `pointerup` and `keydown`.
4. No retry timer, and no message on the page: it would show on the TV.

## Order of work

1. The QR code file, then decode it.
2. The page and the `flyer` utility.
3. `keep-awake.js`.
4. The docs.
5. The gate and the checks under Proof.
6. A draft pull request with the hold at the very top, assigned to the maintainer.

## Risks

- **An early merge puts false copy online.** The hold is at the top of the pull request and in a comment, and the pull request stays a draft, which GitHub won't merge.
- **The QR code can be too small for a big room.** It is as tall as the layout allows, about two thirds of the height at 16:9. How far away a phone reads it depends on the TV, so only a real test can tell.
- **The copy goes stale by itself**, when `PILOT.md` changes or ratings become official. `site/AGENTS.md` names both.
- **The QR code breaks if the app moves its sign-up page.** `site/AGENTS.md` says so.
- **AGPL.** The hosted site must show a link to its source. The home page and the legal pages do. This page has none, like the 404 page, because it would show on the TV.

Chosen not to do: a theme toggle (the page follows the choice made on the home page, or the device), a full-screen button, a hint about tapping, a test runner for `site/`, a version for print, live numbers.

## Proof

| Criterion | Proof |
| --- | --- |
| 1, 6, 7, 8 | Read the page and the accessibility tree. Search `site/public` for `flyer`: only the page itself, its canonical link and the built CSS. |
| 2 | Decode a screenshot with OpenCV in each theme, at full, half and quarter size. |
| 3, 4 | A Playwright script measures `scrollHeight`, `scrollWidth` and the margins at each size, in both themes, in Chromium and WebKit, and again with the root font size at 200%. |
| 5 | The same script counts requests with a stand-in for `navigator.wakeLock`: on load, after hidden and visible, refused on load and then granted on a press, not repeated while held, and missing altogether with no console error. The real request in full Chromium. |
| 9 | Read the docs against the page. |

Gate, in `site/`: `pnpm install --frozen-lockfile`, then `pnpm build`. Then the `teaser-build`, `sign-off` and `pull-request / check` checks on the pull request.

Not checked here, for Brad: a phone scanning a real TV across a room, and a real tablet staying awake while it casts, an iPad above all.

Measured on the built page on December 28, 2026, in Chromium and WebKit (Playwright), in both themes:

- No scrolling at any size in criterion 3, or at 3840 x 2160. The smallest margin is 5.0% of the window. The QR code is the largest thing at each of these sizes: 475px wide at 1280 x 720, 713px at 1920 x 1080 and 406px at 1024 x 768.
- No sideways scrolling and no overlap at 320, 390 and 844px, or at eight window sizes in between, at 100% and 200% text. The prototype's 13px at 320px and 200% are gone, because the wordmark's size now has a limit from the page's width. There, the text takes more room than the QR code, which is as wide as the page allows.
- A phone reads in one column when it is held upright. On its side, at 844 x 390, the page keeps the TV's two columns, because they fit there without scrolling.
- With 200% text, the smaller windows in criterion 3 get one column and scroll down.
- The committed SVG reads as exactly the sign-up address, with a quiet zone of 4 modules.
- OpenCV read exactly the sign-up address in 81 of 84 pictures: seven sizes, both themes and both browsers, at full, half and quarter size. The three misses are the ivory 1024 x 768 page at a quarter (both browsers) and the ivory 3840 x 2160 page at full size (Chromium). It read the same screenshots at every other scale tried, just above and below. A second reader, ZXing, read every picture, so the misses are OpenCV's and not a fault in the code.
- `keep-awake.js` asked as criterion 5 says in each case, with no console error and no unhandled rejection. Full Chromium granted the real request on load.
- The lowest text contrast is 11.2 to 1 in the black theme and 8.1 to 1 in ivory.
- The page made no request to another site and saved nothing.

## Decisions

Approved on December 28, 2026: "approve the plans for #994, #1000, #1001 and #996". The questions are in [the plan comment on #996](https://github.com/openpickleball/frontend/issues/996#issuecomment-8138314043), and the approval accepts each recommendation there.

1. **The copy is as written above**, with its three changes from the issue's draft.
2. **The heading stays "Your matches help launch it."** The line under it says what is still to launch.
3. **No hint about tapping the screen.** It would show on the TV. `site/AGENTS.md` says that Safari may need one tap.
4. **No footer, so no source link on this page.** The home page and the legal pages have it.
5. **The address is `/flyer/`.**
6. **The pull request stays a draft until the pilot opens.** A merge publishes the page at once, on openpb.org and on openpickleball.github.io/frontend/. (Replaced on December 28, 2026: the maintainer had it merged before the pilot.)
