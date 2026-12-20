# Plan: Organizer listing on openpb.org (issue #512)

**Status:** active

Risk tier: High. It adds a stateful control and a cross-origin page, changes a type many files use, and publishes names that may be a person's. The policy text is a promise to players.

## Goal

`openpb.org/organizers/` lists the organizers that chose to be listed, read from the API in the browser. An organizer's admin can list it and take it off in the app. The Privacy Policy describes that in the present tense, and gains three facts about clubs (frontend#518, frontend#776).

## What is true today

Checked on 2026-12-19 against backend `main` and `v0.2.0` (ADR 0124, `apps/clubs/api.py`, `self_service.py`, `cors.py`, `apps/accounts/deletion.py`).

- `GET https://api.openpb.org/api/v1/organizers/listing` answers anyone with `[{organizer, name}]`, only listed and verified organizers, by name and then OPEN Code. `Cache-Control: public, max-age=300`. It answers `[]` today. CORS allows a GET from `https://openpb.org` and `https://www.openpb.org` only, with no credentials. The response sets Cloudflare's `__cf_bm` cookie.
- `PUT /api/v1/organizer/organizers/{code}/listing` with `{"listed": bool}` answers the membership. It needs an admin with two-factor (403 `mfa_required`). Anyone else, and an admin on the new member hold, gets a 404. Turning it on is a 409 `listing_unverified` for an unverified organizer, and a 409 `listing_age` for an admin not known to be 18 or older. Any admin may turn it off. There is no step-up.
- The listing turns off when OPEN unverifies the organizer, and when an account deletion leaves it with no admin.
- `get_club` gives any signed-in account a club's code, name, city and region. `list_club_admins` gives a club's admins each other's display name and code, never an email. An app a club granted reads its code and name (`list_partner_clubs`). Account deletion removes club roles and leaves the club as it is.
- The site has no Content Security Policy (App Platform can't send headers for a static site, and no page has a meta tag), so nothing has to allow the read.

## Acceptance criteria

1. `/organizers/` exists, reads the list in the browser, and shows each entry the same way: name and OPEN Code, in the API's order. No name is in the repository.
2. Loading, empty, failed (with Try again) and no-JavaScript each have their own text. A failure never shows as an empty list. A name is only ever set as text, and a long one wraps at 320px.
3. The request sends no credentials and saves nothing in the browser. A page restored from the back-forward cache reads the list again.
4. The page lists organizers only and promises nothing for apps. It says that listing is free and that nobody can pay for a place.
5. The home page line "A listing on openpb.org, which we will build" is true, and links to the page.
6. In the app, an admin of a verified organizer can list it, and an admin of a listed one can take it off, from "Your organizers". Before listing, they read that the name and code become public, that the name may name them, and that they must be 18 or older. A match manager sees no control.
7. The two 409 reasons, missing two-factor, a plain refusal, a throttle and a lost connection each get their own text, and the dialog stays open with it. An answer for another account does nothing.
8. Privacy Policy version 23, in its own commit, has the text below and no future tense about the listing.
9. No em dashes, emojis, real organizers or other rating systems.

## Files that change

Site:

- `site/public/organizers/index.html` (new): the Terms page's head, header and footer. `noindex`, so not in `sitemap.xml`. In the page: the `h1` "Organizers on OPEN", an intro, a status region with a static text for when the script does not load or run, the list, a Try again button, and "List your organizer" with a link to the app and one to `/privacy/`.
- `site/public/assets/js/organizer-listing.js` (new), in the style of `theme-toggle.js`. One read at a time: a press of Try again while one is out does nothing, and a back-forward restore aborts the earlier one.
- `site/public/index.html`: the line in "What you get".
- `site/public/privacy/index.html`: version 23.
- `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md` (and its sidecar if a pattern is new), root `AGENTS.md` (the `site/` row).

App:

- `features/auth/session.svelte.ts`: `OrganizerMembership` keeps `listed`, as optional (`listed?: boolean`). The API always sends it. Optional keeps the many test memberships, and those frontend#776 added, valid.
- `features/organizer/services.ts`: `setOrganizerListing(organizer, listed, options)`: `forThisAccount`, then `takeMembership` with the answer. On a 404 or 409 `listing_unverified`, read the memberships again with `refreshOn`, then throw. With no clear answer, read the membership again (`freshMembership`): if `listed` is what was asked, it worked, else throw. It calls `refreshOn` itself, so it did not depend on `readOrRefresh`, whose shape frontend#776 changed.
- `features/organizer/listing-copy.ts` (new): the listing's own text.
- `features/organizer/components/listing-dialog.svelte` (new): after `rename-organizer-dialog.svelte` (busy hold, focus, two-factor state, `AccountChanged`), with no form. It asks the backend who is signed in right before the change (`watchSameAccount`), because another tab can change the account, and sends nothing for another one.
- `features/organizer/components/your-organizers.svelte`: for an admin, one more link button, "List on openpb.org" when verified and not listed, "Take off openpb.org" when listed, nothing when neither. On the press the app asks who is signed in and reads the membership again (`freshMembership`), because another admin can have listed, renamed or unlisted the organizer. The dialog opens for the organizer as it is now, or as the app knows it when that fails. The button is busy meanwhile. If nothing is left to do, no dialog opens and a toast says why, with the "Not allowed" or the `listing_unverified` text. After a failed change the open dialog takes the name the app has by then, so another press is about that name. Organize drops this component for a club admin with no membership left, so a reason that comes with that loss is a toast. Another account sees neither.
- `lib/mocks/organizers.ts`, `lib/mocks/handlers/organizers.ts`, `lib/mocks/validation.ts`: the PUT, with the backend's order (body 422, 403, 404, then the 409s) and its fixed texts. A change shows on every member's membership.
- `app/AGENTS.md`: one new item after "Members".
- `features/organizer/platforms-copy.ts`: the comment on `openCodeLine`, which the dialog made wrong.

Plans: this plan, `plans/clubs/plan.md` (who the policy says sees a club), `plans/legal-pages/plan.md` (a Version 23 line), `plans/expanded-home-page/plan.md` (Decision 5 and the risk: built).

## App copy

`{o}` is the organizer's name and `{code}` its OPEN Code.

- List: title "List {o} on openpb.org?". "Anyone can then see the name {o} and its OPEN Code, {code}, on openpb.org, without signing in." "Anyone who sees that code on a match can then find the name. If the name is yours, it names you." "You must be 18 or older to list an organizer. Any admin can take it off at any time." Action "List organizer".
- Take off: title "Take {o} off openpb.org?". "Its name and OPEN Code come off the public list, usually within a few minutes." "An admin aged 18 or older can list it again." Action "Take off".
- Both have "See the list" to `https://openpb.org/organizers/`, in a new tab.
- Toasts: "Listed on openpb.org" with "{o} shows there within a few minutes.", and "Taken off openpb.org" with "{o} is gone from the list within a few minutes."
- `listing_age`: "You must be 18 or older to list an organizer. OPEN goes by the birth month and year in your player profile."
- `listing_unverified`: "OPEN must verify {o} before it can be listed."
- Not allowed: "You can't change the listing of {o} right now. You may not be an admin any more. If you became one lately, you may have to wait."
- No clear answer after the change was sent (a lost connection or a 5xx): "We can't tell if that worked. Check your connection and try again."
- Two-factor: title "Turn on two-factor sign-in to change the listing.", with the shared text.

## Site copy

- Intro: "These organizers chose to be listed here, and OPEN has verified each one. The list is in order of name. A listing is free, and nobody can pay for a better place."
- Loading: "Loading the list…". Empty: "No organizers are listed yet." and "Organizers choose whether to be listed here." Failed: "We can't load the list right now. Check your connection and try again."
- The script did not load or run: "The list needs JavaScript, and it hasn't loaded." No answer in 15 seconds is a failure.
- The list, for a screen reader only: "3 organizers are listed.", or "1 organizer is listed."
- Meta descriptions: "The organizers that chose to be listed on OPEN, each verified by OPEN."
- "List your organizer": "If you're an admin of an organizer that OPEN has verified, and you're 18 or older, you can list it in the app. Any admin can take it off again at any time." Then: "The Privacy Policy says what a listing shows, and to whom."
- Home: "A free listing on openpb.org for each verified organizer that wants one. See the list", with the last sentence as the link, same tab.

## Policy text, version 23

"→" separates old from new. Version line: "Version 22 · Effective December 19, 2026" → "Version 23 · Effective December 19, 2026".

1. If you run events, new item after "An organizer's name. It may be a person's name.": "A club's name, and its city and region if an admin gives them. The name may be a person's name."
2. If you run events, The organizer listing → "**The organizer listing.** OPEN lists organizers at openpb.org/organizers. An organizer is listed only while it is verified, and only if one of its admins aged 18 or older turned the listing on in the app. Any of its admins can turn it off there. The listing shows the organizer's name and OPEN Code to anyone who visits openpb.org. Anyone who sees the organizer's OPEN Code on a match can then find its name. If the organizer is one person, that names the person. OPEN stores whether the listing is on. An organizer's entry comes off openpb.org within 7 days, and usually within minutes, after the listing is turned off, the organizer is no longer verified, the organizer is deleted, or its last admin deletes their account. We ask search engines not to show the list, but we can't take back a copy that someone else made."
3. Who can see what, An organizer's name, last sentence → "Anyone can see the name and OPEN Code of an organizer that is listed on openpb.org."
4. Who can see what, new item after it: "**A club's name, city, region and OPEN Code:** every signed-in player. Once there are partner apps, an app that a club allows will see the club's name and OPEN Code. A club's admins see the other admins by display name and OPEN Code, never by email address."
5. Cookies, On openpb.org, new item: "**The organizer listing.** The page openpb.org/organizers gets the list from OPEN's server, api.openpb.org, each time you open it. It saves nothing in your browser."
6. How long we keep it → "An organizer's entry in the listing on openpb.org comes off within 7 days, and usually within minutes, after the listing is turned off, the organizer is no longer verified, the organizer is deleted, or its last admin deletes their account."
7. Deleting your account, Organizers: "If it is listed on openpb.org, once the listing is built, its entry will come off within 7 days." → "If it is listed on openpb.org, its entry comes off within 7 days." and "An organizer that other people act for keeps its name." → "An organizer that other people act for keeps its name, but its entry comes off openpb.org too if you were its last admin."
8. Deleting your account, new item after Organizers: "**Clubs:** a club stays, with its name, city and region, even if you are its only admin."
9. Your choices → "If you are an admin of an organizer, you can turn off its listing on openpb.org in the app. If you are 18 or older and the organizer is verified, you can also turn it on."
10. This website, openpb.org, new item after Fonts: "**The organizer listing.** When you open openpb.org/organizers, your browser gets the list from OPEN's server, api.openpb.org. The server receives your IP address and details about your browser, as any web server does. To stop abuse, OPEN counts the requests from each IP address. It keeps the address for that only in short-term memory, for about a day at most. For an IPv6 address, it keeps only the first half."
11. How long we keep it, after "The sign-in limits keep their entries for an hour at most.": "The limit on reading the organizer listing keeps an IP address for about a day at most."

Items 10 and 11 come from the backend's `ClientIPThrottle` (`config/throttling.py`): a limit per minute and one per day, counted in the cache by IP address, with an IPv6 address cut to its /64.

The club items were held back from frontend#776, which merged on 2026-12-19 with no policy change. They go out here, so players accept one new version and not two.

## Order of work

1. App: mocks, type, service, copy, dialog, row. Test first. One commit.
2. Site: page, script, home line. One commit.
3. Policy version 23 and its `plans/legal-pages/plan.md` line. One commit.
4. Docs. One commit.

## Decisions

- **`noindex`.** The issue wants a removed entry to leave no history, and the admin agrees to show the name to "anyone who visits openpb.org". A search engine's copy would outlive a removal.
- **`cache: "no-store"` and `credentials: "omit"`.** A removal shows sooner, nothing is stored, and the API's Cloudflare cookie is not saved.
- **No apps.** The API lists organizers only.
- **The age is the backend's to check.** The dialog says the rule, and the 409 explains a refusal.

## Risks

- A site and an app that go live apart: the app's link would be a 404, or the page would describe a control that isn't there. Deploy the site, then release the app the same day, then have the backend ask for version 23.
- frontend#776 edited `your-organizers.svelte`, `services.ts` and `app/AGENTS.md` near these changes, and merged first. This branch is rebased on it.

## Proof

- Unit and component tests: the service (both directions, each refusal, another account), the mock's order and texts, the button for each role and state, the dialog's texts, a refusal that stays open, focus after closing. An e2e test lists and takes off Brackenmoor and checks axe and 320px.
- The app gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:build`, `pnpm e2e`, `pnpm e2e:pwa`. `pnpm build` in `site/`.
- Site live drive in headless Chromium with the API answer intercepted (made-up names): loading, list, empty, 429, 500, offline, not JSON, Try again, a name with markup, a 200 character name, no JavaScript, back-forward. Both themes, 320 to 1440 wide, reduced motion. Once against the real API with the page served as `https://openpb.org` by interception, to prove CORS.
- `grep -nE "listing isn't built|listing is built|will list organizers|Version 22" site/public/privacy/index.html` finds nothing. On `main` it finds 6 lines.
