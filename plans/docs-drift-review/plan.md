# Docs drift review of 2026-12-12 (issue #589)

**Status:** done

Risk tier: Medium. No code changes, but the Privacy Policy makes legal promises to players, the canonical and sitemap URLs change live search metadata, and the PR touches many files. The owner approved Medium on 2026-12-15.

Domain skills: impeccable, not applicable because no design, token or layout changes. humanizer, optional for the new policy sentences. frontend-design, django, allauth, ninja, celery and the rest, not applicable because this is copy, metadata and docs only.

## Goal

Every item from the 2026-12-12 audit that is still wrong on `main` is fixed, so the docs, the site's metadata and the Privacy Policy say what is true today.

Checked on 2026-12-15 against `origin/main` bff36453 and backend `origin/main` 5014003e:

- Already fixed, no change: the men's and women's doubles rankings and the "Nine" settings count (policy v16 and later match backend `PlayerPrivacy`), and the backend legal versions (backend `config/settings.py` has `TERMS_OF_SERVICE_VERSION` 6 and `PRIVACY_POLICY_VERSION` 19, the same as the site).
- Left on purpose (owner's decision, 2026-12-15): the "Where we are" Next list and "A public results API for apps will follow". Partner endpoints existing in the backend is not the same as an API being offered.

## Acceptance criteria

1. The Privacy Policy no longer says OPEN stores, uses, shows staff, empties or exports a "legal name". Each of the seven places (around lines 150, 153, 510, 575, 1015, 1074 and 1095 of `site/public/privacy/index.html`) speaks of the first and last name instead, true to backend ADR 0119 and `docs/privacy/personal-data-inventory.md`. Row `players.Player.first_name`, `last_name`: stored encrypted, used for identity checks and organizer verification, seen by staff with access to personal data in an audited reveal, in the player's export, emptied at account deletion. Row `players.Player.display_name`: not encrypted, public within OPEN. Row `players.SignupHold.first_name`, `last_name`: encrypted while they wait for the player profile. `grep -i "legal name" site/public/privacy/index.html` finds nothing.
2. The Privacy Policy says DigitalOcean, not GitHub, hosts openpb.org: the "Hosting" item under "This website, openpb.org" and the "Services we use" list. GitHub is no longer listed as hosting this website. The DigitalOcean entry says it hosts this website as well as running the servers behind player accounts, with its existing privacy policy link. The policy makes no claim about server logs it cannot back up.
3. The Privacy Policy reads "Version 20 · Effective December 15, 2026". `plans/legal-pages/plan.md` gets a "Privacy Policy Version 20" line naming this issue and both changes, and notes that the backend's `PRIVACY_POLICY_VERSION` must go to 20 in a backend change (the frontend cannot change it).
4. Every canonical link, `og:url`, `og:image`, `twitter:image`, JSON-LD URL, sitemap `<loc>` and the robots `Sitemap:` line under `site/public/` uses `https://openpb.org/`. `grep -rn "www\.openpb\.org" site/public` finds only `funding.json`.
5. `funding.json` and `.well-known/funding-manifest-urls` keep `www.openpb.org` (out of scope: the engine, backend and rating-spec repositories name the same manifest URL, and www redirects with a 301). `site/AGENTS.md` says so briefly, and the PR names it as a follow-up.
6. Docs say the DigitalOcean App Platform app `open-sites` (backend `.do/sites.yaml`) serves openpb.org, with `www` redirecting to the apex, and that a site change goes live only when someone deploys that app, not on merge. GitHub Pages still builds and publishes from `main` but does not serve openpb.org. Files: `site/AGENTS.md` (canonical host bullet and "Deployment"), `AGENTS.md` (table row), `README.md` (table and the deploy sentence), `CLAUDE.md` ("Before you finish"), `CONTRIBUTING.md` (the merge sentence), `site/PRODUCT.md` (the GitHub Pages line). No doc tells contributors to deploy the sites app or to change any setting.
7. `site/AGENTS.md` says the `#help` section's heading is "Be part of it from the start", and that the nav link and the button say "Get involved".
8. CI command lists match `.github/workflows/ci-app.yml`: `CONTRIBUTING.md` lists `pnpm check:build` under `app-checks` and `pnpm e2e:pwa` under `app-e2e`. `app/AGENTS.md` lists `pnpm e2e:pwa` under `app-e2e`. Both list the generated API types check under `app-checks`. `CLAUDE.md` "Before you finish" no longer claims the list is CI's full set, or lists the same commands CI runs.
9. These plans read `**Status:** done`: frontend-v1-2, history-always-shown, home-ratings-profile, login-lockout-breached-password, name-from-signup, offline-match-queue, passkeys, players-search, signup-age-fields, active-sessions, legal-pages, app-release-deploy. Each has no unticked step (checked before the edit).
10. `plans/consolidate-repos/plan.md` is done: its Goal no longer says the app is not deployed, its two open steps are closed as superseded by the move to the DigitalOcean sites app (backend #304, 2026-12-08), where openpb.org is primary and www redirects, and the domain Decision says so. `plans/site-seo/plan.md` Decision 1 gets a dated note that the canonical host is now `openpb.org` (this issue).
11. `pnpm build` in `site/` passes. Nothing under `app/src` changes (criterion 8 edits `app/AGENTS.md`).

## Files that change

- `site/public/privacy/index.html`: criteria 1 to 4.
- `site/public/index.html`, `site/public/terms/index.html`, `site/public/about/index.html`, `site/public/sitemap.xml`, `site/public/robots.txt`: criterion 4.
- `site/AGENTS.md`, `AGENTS.md`, `README.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `site/PRODUCT.md`, `app/AGENTS.md`: criteria 5 to 8.
- `plans/<12 plans>/plan.md`, `plans/consolidate-repos/plan.md`, `plans/site-seo/plan.md`, `plans/legal-pages/plan.md`: criteria 3, 9 and 10.
- This plan.

## Order of work

1. Privacy Policy: legal name (seven places), hosting (two places), version and date. One commit.
2. Canonical host: replace `https://www.openpb.org` with `https://openpb.org` in the five `site/public/` files listed. Leave `funding.json`. One commit.
3. Hosting, deploy, `#help` and CI docs. One commit.
4. Plans: statuses, consolidate-repos, site-seo note, legal-pages version line. One commit.
5. `pnpm build` in `site/`, then check the privacy page and home page in a browser in both themes.
6. The `site/AGENTS.md` rule for any PR that touches the page: check "Where we are" against `ROADMAP.md` in the organization's `.github` repository and against the app, and report what you find. Do not change the copy (owner's decision above). If an item has plainly finished, report it as BLOCKED for the owner.

## Risks

- A wrong legal sentence. Every new sentence must match the backend inventory; nothing stronger than it says. The deletion sentence must not list "first and last name" twice once "legal name" is dropped.
- A missed `www` URL leaves a mixed canonical. The grep in criterion 4 catches it.
- Calling the DigitalOcean entry's scope wrong: the sites app is a separate DigitalOcean app, but the same company, so one list entry is enough.
- Docs that read as instructions to deploy or change settings. Criterion 6 forbids that.
- `legal-pages` set to done while future versions still log there. The log stays; a done plan can still record a version line, as other done plans hold decisions.

## Proof

- Criterion 1: `grep -in "legal name" site/public/privacy/index.html` returns nothing; read each changed sentence against the inventory row.
- Criterion 2: `grep -n -i "github" site/public/privacy/index.html` shows only the source links in the footer and elsewhere, not hosting.
- Criterion 3: `grep -n "Version 20" site/public/privacy/index.html`.
- Criterion 4: `grep -rn "www\.openpb\.org" site/public` shows only `funding.json`.
- Criteria 6 to 10: read the diff; `grep -rn -i "github pages" --include=*.md . | grep -v "^./plans/"` shows only lines that are still true (GitHub Pages still builds a copy, no longer serving openpb.org).
- Criterion 9: `grep -L "Status:\*\* done" plans/<each>/plan.md` returns nothing for the twelve.
- Criterion 11: `pnpm build` output in `site/`; `git diff --stat origin/main -- app/src` is empty.
- Live drive: serve `site/public/`, open `/privacy/` and `/`, both themes and reduced motion; the version line reads 20, the Hosting item reads DigitalOcean, the page source's canonical is `https://openpb.org/...`.
- Measured on `origin/main` bff36453 (2026-12-15): `grep -c -i "legal name" site/public/privacy/index.html` gives 7 lines; `curl -sI https://www.openpb.org/` gives `301` to `https://openpb.org/`; `curl -sI https://openpb.org/` gives `200`; `dig +short www.openpb.org` names `open-sites-56fci.ondigitalocean.app.`; `gh api repos/openpickleball/frontend/pages` gives `cname: null`; the live home page's canonical is `https://www.openpb.org/`.

## Decisions

- One PR for every remaining item (owner, 2026-12-15).
- Apex canonical plus hosting docs; `deploy-pages.yml` stays, and retiring it is a follow-up issue (owner, 2026-12-15).
- "Where we are" copy unchanged (owner, 2026-12-15).
- Twelve plans set to done, and consolidate-repos updated (owner, 2026-12-15).
- The hosting lines in the Privacy Policy are in scope: they are false for the same reason the docs are, and a policy that names the wrong host is worse than a doc.
- Step 2 also changed `site/public/privacy/index.html`, which held `www` URLs in its canonical and Open Graph tags. Criterion 4 covers every file under `site/public/`, so it was the sixth file, not a new scope.
- Review fixes (2026-12-15): "Your name" says the first and last name are fixed once the player profile exists, because signup details can be corrected before then, and that the display name is not encrypted and is the one other use of the names. The moderators sentence, the who-sees item and the encryption item speak of the name as given, beyond what the display name shows. "At signup" was dropped because the names can also come from the player create body, or be corrected before the player profile exists (inventory row `players.Player.first_name`, `last_name`). The funding bullet in `site/AGENTS.md` states each address exactly. The CI lists add the generated API types check.
- The Hosting item dropped "and keeps them in its server logs". The old sentence was about GitHub, and the policy makes no claim about DigitalOcean's logs.
