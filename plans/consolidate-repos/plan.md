# Consolidate open-ui into frontend

**Status:** done

## Goal

`openpickleball/frontend` is the one repository for OPEN's web frontend. It serves one page at openpb.org: the Horizon teaser with the about content below it (`/about/` redirects to `/#promises`). It also carries the SvelteKit app in `app/`, plans and agent tooling. The app is live at app.openpb.org (see `plans/app-release-deploy/`).

## Steps

- [x] Copy open-ui's tracked files into frontend in one signed-off commit. Its history stays in open-ui, because those commits aren't signed off and would fail the DCO check.
- [x] Move frontend's page to `site/public/about/` and point its canonical, `og:url` and `og:image` at `/about/`.
- [x] Add a shimmering "Learn more" link under the teaser headline.
- [x] Replace `pages.yml` with open-ui's `deploy-pages.yml`, which builds the CSS before publishing, and add `ci-app.yml`.
- [x] Open the PR from a branch on this repository. The first attempt came from a fork and was closed once write access was granted.
- [x] After the PR has run once, add `app-checks` and `teaser-build` as required checks in the "Protect main" ruleset. This needs a repository admin.
- [x] Turn on "Enforce HTTPS" under Settings → Pages. It was already on, and http://www.openpb.org redirects to https.
- [x] When this merges, change the custom domain under Settings → Pages from www.openpb.org to openpb.org, then check that "Enforce HTTPS" is still on once GitHub reissues the certificate. This needs a repository admin. Superseded (2026-12-15, frontend#589): openpb.org moved to the DigitalOcean sites app (backend #304, 2026-12-08), and Pages has no custom domain.
- [x] After the deploy, check that `/` and `/about/` load on openpb.org and that www.openpb.org redirects to it. (Still open on 2026-11-17: Pages still reports www.openpb.org as the custom domain, openpb.org answers with a redirect and www serves the site.) Superseded (2026-12-15, frontend#589): the DigitalOcean sites app serves openpb.org, and www.openpb.org answers with a 301 to it.
- [x] Archive `ccirrincione/open-ui` with a README that points here.

## Decisions

- The canonical domain was to be the bare openpb.org, because it is shorter and reads better in link previews, by making it the custom domain under Settings → Pages. That switch never happened. Since 2026-12-08 the DigitalOcean sites app `open-sites` (backend #304) serves openpb.org as the primary domain, and www.openpb.org redirects to it with a 301. GitHub Pages has no custom domain and no longer serves openpb.org, so the custom domain step was superseded and the apex is canonical.
- The old page lived at `/about/`. Its content now sits under the teaser on `/`, and `/about/` redirects to `/#about` (see `plans/about-redesign/`). `plans/expanded-home-page/` (frontend#498) later moved the target to `/#promises`.
- `.vscode/` stays ignored, so open-ui's `app/.vscode/` settings were not brought over.
- The teaser's GitHub link points to `openpickleball/frontend`. It doubles as the visible source link the AGPL requires on the home page.
