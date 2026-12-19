# Plan: Privacy Policy version 21 (issues #643, #653, #710)

**Status:** done

Risk tier: Medium. Static text only, but the page makes legal promises to players and changes what it says today. The steward signs off on the wording before merging.

Domain skills: humanizer: invoke, for every new or rewritten sentence. frontend-design, impeccable: not applicable because no style or layout changes. Svelte, Django and authentication skills: not applicable because only static HTML and Markdown change.

## Goal

The policy says what OPEN remembers when a player allows an app (#643), that players see the name of an organizer that runs a partner app (#653), and that Cloudflare sets a cookie on openpb.org and in the app (#710). All three ship in one version, so players accept a new version once.

## Why version 21

Version 20 has reached players. On 2026-12-19 `https://openpb.org/privacy/` showed "Version 20 · Effective December 15, 2026", and backend v0.2.0, deployed that day, defaults `PRIVACY_POLICY_VERSION` to 20 (`config/settings.py`). Neither `.do/production.yaml` nor the deploy workflow sets another value.

## What is true today

Checked on 2026-12-19 against backend v0.2.0 (the inventory rows for `partners.LinkConsent`, `partners.LinkRequest`, `clubs.Organizer.name` and `platform_links.PlatformPlayerLink`, ADRs 0115, 0116, 0117, 0123 and 0132, `apps/partners/linked_apps.py`, `apps/accounts/deletion.py`, `apps/exports/builder.py`) and the live hosts.

- `LinkConsent` keeps the account, the app, the allowed scopes, and when the player first and last allowed it. While it covers a request, the consent page is skipped. A new scope, or a new linking approval, asks again. No admin shows it. Every pass through the link flow that issues a code, a remembered one included, also writes an `oauth_link.authorize` Audit Event with the app and the scopes (`apps/partners/linking.py`), and a removal writes `oauth_link.revoke`. Audit Events stay, after account deletion too. Staff see them, and the token records below, in the admin. A player who is signed out signs in first.
- It goes when the player removes the app, when the account is deleted, or when a moderator suspends or revokes the app or withdraws its linking approval.
- `LinkRequest` lives 10 minutes, and a daily task deletes the ones nobody answered.
- Removing an app ends its tokens and the player's own ID link (`oauth_linked`) at once. An organizer's link to the same app isn't in Connected apps and stays until the organizer removes it or the account is deleted (`remove_player_link`, `delete_links_for_player`). Connected apps is live (app v1.4.0).
- When a player removes an app, or moderators suspend or revoke it or withdraw its linking approval, its refresh tokens are revoked and kept to detect reuse. A daily task deletes them 30 days later (`OAUTH_REFRESH_TOKEN_EXPIRE_DAYS`). Account deletion deletes them at once.
- The data copy has `link_consents` and `linked_apps`.
- The consent page and Connected apps show the name and OPEN Code of an organizer that owns the app (`link-owner.svelte`, ADR 0117 decision 9).
- No partner app is approved yet, so linking stays in the future tense, under "Once there are partner apps". Connected apps exists, so it is in the present tense.
- `curl -sI` on openpb.org, app.openpb.org, www.openpb.org and api.openpb.org returns `__cf_bm` with `HttpOnly`, its own host as `Domain`, and an expiry 30 minutes later. DNS for these hosts points at App Platform with the DNS provider's proxy off, so the cookie comes from DigitalOcean's use of Cloudflare. OPEN has no setting for it: turning off App Platform's edge cache is offered for services, not static sites, and api.openpb.org, whose answers bypass the cache, sends the cookie too.
- Cloudflare's documentation: the cookie holds information for its bot score, encrypted so only Cloudflare can read it, expires after 30 minutes of inactivity, and doesn't follow a visitor from site to site.
- Cloudflare also rewrites email addresses on openpb.org's pages and adds `/cdn-cgi/scripts/.../email-decode.min.js` to show them. The script (1,239 bytes) has no cookie, storage or network call. The app's page doesn't get it.

## Acceptance criteria

1. The page shows "Version 21" and its effective date. The date is the day the PR opens, and the reviewer sets it to the day the sites app is deployed if that is later.
2. Partner apps says what OPEN will remember about an app a player allows, when the question is skipped, when it is asked again, and what removing an app does and doesn't do.
3. How long we keep it, Deleting your account, What it holds and Your choices cover the remembered permission and the linked apps.
4. "An organizer's name" names the players who are asked to link, or have linked, an app the organizer runs.
5. No line says that openpb.org has no cookies. `__cf_bm` is listed for openpb.org and for the app, with what it is for, who sets it and how long it lasts. Cloudflare is named in Hosting and in Services we use. Cloudflare's script is listed for openpb.org.
6. The rating card is not described.
7. No emojis, em dashes, competing rating system or claim that an OPEN rating is live. `pnpm build` in `site/` passes.

## Files that change

- `site/public/privacy/index.html`: the text below.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 21" line after Version 20.
- `plans/cookies-and-storage/plan.md`: a dated note under Decisions that the "no cookies" line is superseded.
- `plans/link-consent/plan.md`: the Privacy Policy item under "Not in this change" points to this plan.
- `plans/connected-apps/plan.md`: the same, for its Privacy Policy item.
- `plans/privacy-policy-v21/plan.md`: this plan.

## The text

Each link keeps the page's pattern for a new tab. "→" separates old from new.

### Version line

"Version 20 · Effective December 15, 2026" → "Version 21 · Effective December 19, 2026"

### #643

Partner apps, two new items after "The app's ID for you":

> **Apps you allow:** when an app asks to link to your OPEN account and you allow it, OPEN will remember which app it is, what you allowed it to see, and when you first and last allowed it. The next time the app sends you to OPEN, you may need to sign in, but you won't be asked to allow it again. OPEN will ask you again if the app wants to see something new, or if OPEN's moderators have approved its linking again since. Each time an app links to you this way, asked or not, the audit record will note the app and what you allowed it to see. Other players won't see which apps you allowed. Staff whose role needs it can.

> **Removing an app:** you will be able to see the apps you linked, and remove one, in the app under Settings, then Connected apps. Removing one will stop that link at once, and the app will have to ask you before you can be linked that way again. It won't erase what the app has already read. The app can still look up your ratings with your OPEN Code, as any partner app can. If an organizer linked the app's ID to you, that link isn't in Connected apps, and it stays until the organizer removes it or you delete your account.

How long we keep it, a new item after the signup details item:

> Once there are partner apps, OPEN will remember that you allowed an app until you remove the app, you delete your account, or OPEN's moderators end the app's access. When you remove an app, or moderators end its access, its keys to your account will stop working at once. OPEN will keep a record of those keys for about a month, to notice if someone tries an old one. If an app asks to link and you don't answer, the request will stop working after 10 minutes and be deleted within about a day. The audit record of each time you linked or removed an app will stay, like the rest of the audit record, even after you delete your account.

Deleting your account, What goes: "any IDs partner apps have for you," → "any IDs partner apps have for you, any apps you linked and what you allowed them to see,"

Deleting your account, What stays: "The link to matches you submitted and the audit record of changes stay too." → "The link to matches you submitted and the audit record of changes stay too, including its entries about apps you linked."

Getting a copy of your data, What it holds: "any IDs partner apps have for you," → "any IDs partner apps have for you, any apps you linked, with what you allowed each one to see and when,"

Your choices, a new item after the Password and security item:

> In the app, under Settings, then Connected apps, you can see the apps you linked to your account and remove any of them. OPEN has no partner apps yet, so there is nothing to link today (see "Partner apps" above).

### #653

Who can see what, "An organizer's name", a new sentence before "Once the organizer listing is built":

> Once there are partner apps, if an organizer runs one, any player who is asked to link that app, or has linked it, will see the organizer's name and OPEN Code.

### #710

Hosting, after "as any web server does.":

> DigitalOcean delivers the site through Cloudflare, so Cloudflare receives them too.

and "DigitalOcean's privacy policy covers that." → "DigitalOcean's privacy policy and Cloudflare's privacy policy cover that.", with the second link to https://www.cloudflare.com/privacypolicy/.

Cookies and analytics: "OPEN sets no cookies on this website and adds no analytics of its own." → "OPEN sets no cookies of its own on this website and adds no analytics of its own. Cloudflare sets one cookie, to tell people from bots."

Services we use, DigitalOcean, before its privacy policy link:

> It delivers this website, the app and OPEN's servers through Cloudflare, which receives your IP address and browser details and sets the cookie described in "Cookies and browser storage" below.

and, after DigitalOcean's link, "and" with a second link, "Cloudflare's privacy policy", to https://www.cloudflare.com/privacypolicy/. It names Cloudflare so that two links in a row don't both read "Privacy policy".

Cookies and browser storage, On openpb.org: "**No cookies.** OPEN sets no cookies on this website." →

> **Cloudflare's cookie**, named `__cf_bm`. OPEN sets no cookies of its own on this website. Cloudflare, which DigitalOcean uses to deliver the site, sets this one to tell people from bots. What it holds is encrypted, and only Cloudflare can read it. OPEN doesn't use it and can't turn it off. Cloudflare says it ends after 30 minutes without use and doesn't follow you from one website to another. The address www.openpb.org, which sends you on to openpb.org, sets one too.

On openpb.org, a new last item:

> **Cloudflare's script.** Cloudflare hides the email addresses on our pages from bots, and adds a small script that shows them to you. The script saves nothing in your browser.

In the OPEN app, a new paragraph after the list of three cookies:

> Cloudflare also sets its `__cf_bm` cookie in the app, as on openpb.org, with a separate one for app.openpb.org. The server that sends the logo in OPEN's emails, api.openpb.org, sends one too.

## Order of work

1. Edit `site/public/privacy/index.html`.
2. Update the plan files.
3. `pnpm build` in `site/`, then the checks in Proof.

## Risks

- A promise that is not true. Each line traces to "What is true today".
- Players asked to accept a version they can't read. The backend must ask for 21 only once the text is live on openpb.org, which needs a deploy of the sites app after the merge.
- The cookie belongs to Cloudflare and DigitalOcean and can change. The text attributes the lifetime to Cloudflare.

## Not in this change

- The public rating card (backend ADR 0140). The project owner decided on 2026-12-19 that it will work only on sites a player has connected, which is backend work. In v0.2.0 it is off for everyone, and an adult can turn it on only through the API. For such a player, the lines that only signed-in players see ratings are not true. The PR says so.
- Backend `main`, after v0.2.0, lets a player turn off the recorded match email. The policy's line that there is no setting for emails stays until that is released.

## Proof

- 1 to 6: `git diff origin/main -- site/public/privacy/index.html` against The text, and `grep -niE "no cookies|rating card" site/public/privacy/index.html`, which may find only "no cookies of its own" and the line about Tally's script. On the default branch the same search finds "No cookies." and "sets no cookies on this website" (measured 2026-12-19).
- 5: `curl -sI` on both hosts shows `__cf_bm` and no other cookie.
- 7: `pnpm build`; `grep -nP '\x{2014}'` on the changed files finds nothing.
- Live drive: serve `site/public/`, open `/privacy/` and `/privacy/#cookies` in both themes, with reduced motion, at 320 and 1280 wide, and check that nothing overflows and the new links work.
