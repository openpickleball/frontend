# Search engine basics for openpb.org (issue #495)

**Status:** done

Risk tier: Medium. Every change is static markup that a check script can fully test, but it touches the head of four pages and adds two files (more than a few files), and it changes the home page's title and description, which visitors see in search results and link previews.

Domain skills: chrome-devtools-mcp (Lighthouse SEO audit for the live drive): invoke. impeccable and frontend-design: not applicable, because nothing visible on the page changes. humanizer: not applicable, because the new description reuses lines already on the page.

## Goal

Search engines and link previews get one clear URL per page, a sitemap, a descriptive home page title and description, and structured data naming OPEN. No visible part of any page changes.

## Acceptance criteria

1. Every `<link rel="canonical">`, `og:url`, `og:image` and `twitter:image` under `site/public/` uses `https://www.openpb.org/...`. No `https://openpb.org` URL is left under `site/public/`. (2026-12-20: now `https://openpb.org`, see Decision 1.)
2. `site/public/robots.txt` exists, allows every crawler on every path, and names `https://www.openpb.org/sitemap.xml`. (2026-12-20: now `https://openpb.org`, see Decision 1.)
3. `site/public/sitemap.xml` is a valid sitemap listing exactly `https://www.openpb.org/`, `https://www.openpb.org/terms/` and `https://www.openpb.org/privacy/`. No `lastmod` (it would go stale between edits). (2026-12-20: now `https://openpb.org`, see Decision 1.)
4. The home page `<title>`, `og:title` and `twitter:title` are all "OPEN Pickleball: a free, open-source pickleball rating system". Its `description`, `og:description` and `twitter:description` are all "OPEN is a free, open-source pickleball rating system built by volunteers. Its code is public, so anyone can check how it works." Both reuse the What we promise lead, so they say nothing the page does not already say, claim no live OPEN rating and name no other rating system.
5. `index.html` has one `<script type="application/ld+json">` block that parses as JSON and holds an `@graph` with an `Organization` (name "OPEN (Open Pickleball Evaluation Network)", alternate name "OPEN Pickleball", url, logo `https://www.openpb.org/assets/img/apple-touch-icon.png`, email `info@openpb.org`, `sameAs` `https://github.com/openpickleball`) and a `WebSite` (name "OPEN Pickleball", url, publisher pointing at the Organization by `@id`). The site has no content security policy (no CSP meta tag, and GitHub Pages sends no CSP header), and a JSON-LD block is data that the browser does not run, so nothing conflicts.
6. `/terms/` and `/privacy/` each carry `og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image` (`og.jpg`, with width, height and alt), `twitter:card`, `twitter:title`, `twitter:description` and `twitter:image`, matching that page's `<title>` and description.
7. `funding.json` already uses `www.openpb.org` and needs no change. `site/AGENTS.md` says the canonical host is `www.openpb.org` and that a new indexable page goes into `sitemap.xml`. (2026-12-20: now `https://openpb.org`, see Decision 1.)
8. Every page looks the same as before in both themes and with reduced motion. `pnpm build` in `site/` passes.

## Out of scope

- The app's links to `https://openpb.org/terms/` and the like (`app/src/lib/ui/legal.ts`). They reach the right page through the redirect, and the app is out of scope in the issue.
- The 404 page: it is `noindex`, has no canonical, and stays as it is.
- Search Console or analytics.

## Steps

- [x] Change every `https://openpb.org` URL under `site/public/` to `https://www.openpb.org` (index, about, terms, privacy).
- [x] New home page title and description, kept in step in the Open Graph and Twitter tags.
- [x] JSON-LD block in the home page head.
- [x] Open Graph and Twitter tags on `/terms/` and `/privacy/`.
- [x] Add `robots.txt` and `sitemap.xml`.
- [x] `site/AGENTS.md` notes.
- [x] After deploy, checked 2026-12-20 on the apex: `/`, `/terms/`, `/privacy/`, `/robots.txt` and `/sitemap.xml` give a 200 with no redirect, `www.openpb.org` answers 301, and the home page's JSON-LD parses. A structured data validator was not run.

## Files that change

- `site/public/index.html`, `site/public/about/index.html`, `site/public/terms/index.html`, `site/public/privacy/index.html`
- `site/public/robots.txt`, `site/public/sitemap.xml` (new)
- `site/AGENTS.md`
- this plan

## Risks

- A typo in an absolute URL breaks a preview card silently. The check script asserts every one.
- The JSON-LD logo must be a raster image at least 112px square. `apple-touch-icon.png` is 180 by 180.
- The `/about/` redirect page keeps `noindex` and is left out of the sitemap.

## Decisions

1. **Canonical host is `www.openpb.org`.** GitHub Pages answers `openpb.org` with a 301 to `www.openpb.org`, and `funding.json` already uses `www`. (2026-12-15, frontend#589: the canonical host is now `openpb.org`. The DigitalOcean sites app serves it, and `www.openpb.org` redirects to it with a 301. `funding.json` keeps `www`.)
2. **Title and description reuse the What we promise lead** ("a free, open-source pickleball rating system built by volunteers"), which `plans/site-content-v2/` (Decision on "a free pickleball rating system") and `plans/expanded-home-page/` already approved. `og:title` was "OPEN: Open Pickleball Evaluation Network". It now matches the `<title>`, as the issue asks. The full name stays in the JSON-LD Organization.
3. **No `lastmod` in the sitemap,** so the file has no date to keep current.
4. **Where we are checked against `ROADMAP.md`** (the `site/AGENTS.md` rule for any PR that touches the page): nothing in Next has finished, so it does not change.

## Proof

The site has no test runner, so a check script (kept in the run's scratch directory, not committed) asserts criteria 1 to 6: no `https://openpb.org` left, every canonical and image URL on `www`, robots and sitemap content, the title and description in all three places, the JSON-LD parses with the named fields, and the Open Graph and Twitter tags on terms and privacy. It fails on `main` before the change and passes after.

Measured on `main` (0ec31568):
- `grep -rn 'https://openpb\.org' site/public | wc -l` gives 7.
- `grep -rln 'application/ld+json' site/public | wc -l` gives 0.
- `curl -sI https://openpb.org/` gives a 301 to `https://www.openpb.org/`, and `curl -sI https://www.openpb.org/robots.txt` gives a 404.

Live drive: serve `site/public/`, run Lighthouse SEO on `/`, `/terms/` and `/privacy/` (each 100), check that `/robots.txt` and `/sitemap.xml` are served, and screenshot `/` in black and ivory and with reduced motion, compared with `main`. After deploy: `curl -sI` each canonical gives a 200 with no redirect, and the JSON-LD passes a structured data validator.
