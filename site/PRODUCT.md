# Product

<!-- impeccable:product-schema 1 -->

This record covers openpb.org, the public site in this folder. File paths here are relative to this folder. The app at app.openpb.org has its own code and is not covered here.

## Platform

web

## Users

Pickleball players who visit openpb.org, often on a phone. They want to know what OPEN is and whether they can trust it.

Organizers, and apps that could send match results, are a second audience. They get the same weight as players.

## Product Purpose

OPEN is an open-source pickleball rating standard. The site explains it and collects interest.

Success is a visitor who understands what OPEN is, sees why it can be trusted, and either leaves their interest through the form or knows how to follow along.

## Positioning

OPEN is always free for players. It has no ads and no paid tiers, and players can always export their data. Its code is public, so anyone can check how it works.

No OPEN rating is live yet. The site does not show, label or describe anything as an OPEN rating.

## Operating Context

- Visitors are often on a phone.
- Interest goes through one Tally form (`Kp50eD`), which opens as a popup from two buttons: Get involved, and Get in touch in For organizers and apps. Without the Tally script, each link opens the form in a new tab. Visitors who would rather write can use info@openpb.org.
- Links that leave openpb.org open in a new tab.

## Capabilities and Constraints

- A static site, served at openpb.org by a DigitalOcean App Platform app. Only `public/` is published, and a change goes live when that app is deployed, not on merge.
- One home page, plus Terms of Service at `/terms/`, the Privacy Policy at `/privacy/`, the list of organizers at `/organizers/`, the flyer at `/flyer/`, the partner deck at `/deck/partner/` and a 404 page. `/about/` only redirects to `/#promises`, and `/go/partner/` to the partner docs.
- Only say what is true today. A promise about the future is worded with "will". The site may say how a match reaches a rating, and Where we are may list what is done and what is next, with no dates except the pilot's month, and no method. Otherwise it adds no copy or graphics about the rating method (its factors, scale or formula), rating data or the roadmap until they are published. The one exception is the app screenshots in In the app today, which show rating data as the app shows it, labeled Pilot rating, with made-up players (`../plans/app-screenshots/`).
- `/organizers/` lists the verified organizers whose admins chose to be listed, by name and OPEN Code, read from OPEN's API in the browser. Nobody can pay for a place or a better one. It lists no apps: partner platforms have their own section on the home page, below.
- `/flyer/` is one screen that an organizer casts to a TV at an event. A player walking past sees what OPEN is, why their matches matter and a QR code to sign up. It is unlisted: no page links to it, and search engines are asked to leave it out. Its copy follows the pilot notice, `PILOT.md` in the organization's `.github` repository.
- `/deck/partner/` is five slides for developers of apps and platforms: what OPEN is, what they can connect, how to get approved and where to start. It is presented live and sent as a link. No page links to it, and search engines are asked to leave it out. Its copy follows the partner docs and the pilot notice (`../plans/web-decks/`).
- Partner platforms, on the home page (`#platforms`), names the platforms whose match results reach OPEN through a verified organizer or an approved app. Until the pilot opens, it also lists a platform that plans to send results that way. Every partner gets the same entry (logo, name and link, one line on what it does), in order of name. Listing is free, and money or volume buys no place and no better one. If a partner is owned or run by someone who helps run OPEN, its entry says so. A listing is not an endorsement and gives no say over ratings.
- A time-bound line, such as an item in Where we are, is checked again when an event makes it false.
- The site never names a competing rating system and makes no comparison with one. It says "standard external rating system" or "external rating" if it must.
- No paid tiers, premium features, ads or payment flows (the mission charter).
- Every cookie, storage key and third-party script on the site is listed in the Privacy Policy's "Cookies and browser storage" section.
- The code is AGPL-3.0-or-later, and the footer links to the site's source. The 404 page and the flyer have no footer. The deck has no footer either, and its last slide links to the source.

## Brand Commitments

- The name is OPEN, short for Open Pickleball Evaluation Network.
- Copy uses plain, short sentences for players, not developers. No emojis and no em dashes.
- Visible text spells "open-source" with a hyphen.
- Copy says "player", "match" and "organizer", not generic words like "user".
- The logo is `public/assets/img/mark.svg`. Its history is in `../plans/about-redesign/`.

## Evidence on Hand

- The project's public commitments: the mission charter, `GOVERNANCE.md` and `ROADMAP.md` in the organization's `.github` repository, and `public/funding.json`.
- The site's copy decisions: `../plans/site-content-v2/` and `../plans/expanded-home-page/`.
- Partner logos: only of the platforms listed in Partner platforms, each shown with its owner's permission. The first is Picklemania.
- There are no testimonials, player counts or accuracy figures. None may be invented, and neither may a partner.

## Product Principles

1. Say only what is true today. Word a promise with "will".
2. Write for players, and give organizers and apps the same weight.
3. Earn trust by showing the work: public code, public plans, public decisions.
4. Never ask a player for money, and never sell to them.
