# Plan: Partner platforms on openpb.org (issue #890)

**Status:** done

Risk tier: Medium. It is static markup with no script, but it changes a live page with no automated tests, spans more than a few files, and makes public claims about a real platform and who runs it.

Domain skills:

- impeccable: invoke, for the new section. Run from `site/`.
- humanizer: invoke, on the copy below. Any wording change is recorded under Decisions.
- chrome-devtools-mcp (chrome-devtools, a11y-debugging): invoke, for the live drive.
- frontend-design: not applicable, because `DESIGN.md` already sets the look.
- dataviz: not applicable, because there is no chart.
- django, django-ninja-api, django-allauth, django-celery, email and payments skills: not applicable, because there is no backend, email or payment.
- react and expo skills: not applicable, because the site is plain HTML.

## Goal

openpb.org names the platforms whose match results will reach OPEN, starting with Picklemania, and says who can be listed and how to ask.

## What is true today

Checked on 2026-12-22.

- The pilot is not open. Comments on `PILOT.md` run to January 19, 2027, and backend#711 (the reset before the pilot) is open. No platform sends real matches yet.
- The issue waits for the pilot. The maintainer chose to build it now and not hold the PR, so every line has to be true before the pilot opens: what a partner sends is worded with "will".
- `https://www.picklemania.app` answers 200.
- `site/` has no tests. Its gate is `pnpm build`.

## Acceptance criteria

1. The home page has a full-width section "Partner platforms", right after `#players-and-organizers` and before `#data`, with the id `platforms`. `#partners` stays the For organizers and apps column, and its links still land there.
2. Picklemania is the one entry: its logo, its name, a link to `https://www.picklemania.app` in a new tab, one line on what it does, and "Picklemania is owned by someone who helps run OPEN."
3. Every line is true on the day it merges. Nothing says or suggests that a platform sends results today, that OPEN endorses a partner, that a partner has a say over ratings, or that an official OPEN rating exists.
4. The page says who can be listed and how to ask, with one rule for every platform, Picklemania included: the same entry, in order of name, free, and no place that money or volume can buy.
5. Entries sit in a centered row that wraps. Each logo is 128px tall, with its name as text below. More entries need no new CSS. Nothing moves by itself.
6. The keyboard reaches each entry's link once, with a visible focus outline. A screen reader reads the partner's name once in the link.
7. The section works at 320px with no sideways scroll, in black and in ivory, and with reduced motion.
8. The logo file is a WebP of at most 40 KB, trimmed, with `width`, `height` and `loading="lazy"`. The source PNG is not committed.
9. The repository says that a partner's logo stays the partner's and isn't covered by its license.
10. `site/PRODUCT.md`, `site/AGENTS.md`, `site/DESIGN.md` and its sidecar agree with the page.

## Copy

- `h2`: **Partner platforms**
- Intro: "These are platforms that organizers use to run events. Their match results will reach OPEN once our pilot opens."
- Entry, in this order: logo, **Picklemania** (logo and name are one link), "An app for organizers that runs a whole pickleball event offline. Players have no app to download.", "Picklemania is owned by someone who helps run OPEN." (Faint, small)
- `h3`: **Who can be listed**
- "Any platform whose match results reach OPEN through an organizer we've verified or an app we've approved. Until the pilot opens, we also list a platform that plans to send results that way."
- "Every partner gets the same entry, in order of name. Listing is free, and nobody can pay for a place or a better one. If a partner is owned or run by someone who helps run OPEN, its entry says so."
- "A listing isn't an endorsement, and it gives a partner no say over ratings."
- "To ask for a listing, email info@openpb.org with your platform's name, a link, one line on what it does, and a logo we may show." The address is a `mailto:` link.

The intro and the "Until the pilot opens" sentence change when the pilot opens.

## Files that change

- `site/public/index.html`: the section.
- `site/public/assets/img/partners/picklemania.webp` (new): 267 x 256, shown at 128px tall. Made from the owner's 1408 x 768 PNG: cropped to its visible pixels (360, 12, 1071, 693), resized with Lanczos, WebP quality 90. Measured at 31,796 bytes.
- `site/PRODUCT.md`: "no partner logos" becomes a line on what the section may show and the listing rule. The `/organizers/` line still says it lists no apps, and points to the section.
- `site/AGENTS.md`: the section in the home page's order, its rules, the lines to change when the pilot opens, and that a second row of logos means a carousel in its own issue, with the conditions #890 lists.
- `site/DESIGN.md` and `site/.impeccable/design.json`: the section in the order, the partner entry as a component, and the color rule: a partner's logo keeps its own colors.
- `README.md`, License: partner logos in `site/public/assets/img/partners/` belong to their owners, are shown with permission, and are not covered by the license.
- `plans/partners-section/plan.md`: this plan.

## Order of work

1. Logo file and the README license line, in one commit, so the file is never in the repository without it.
2. The section in `index.html`, reusing the page's classes: `border-t border-line` with the usual section padding, `wrap`, `reveal`, the `h2` and intro classes, and the text link classes. The entries are a `<ul role="list">` with `flex flex-wrap justify-center`, and each entry is centered text at most `max-w-xs` wide. The logo is `h-32 w-auto` with `alt=""`, because the name is the text of the same link. The listing text sits below, at `max-w-2xl`.
3. The documents.
4. `pnpm build`, then the live drive.

## Risks

- **A false claim, the riskiest part.** "Partner" can read as "already sending". The intro says "will", and the documents list the lines to change when the pilot opens.
- **Looking like favoritism.** The first partner has a tie to OPEN. The disclosure is on the entry, in view, not in a tooltip, and the rule covers everyone.
- **"Players have no app to download"** is about Picklemania, but a player still needs an OPEN account. The line sits in Picklemania's entry and does not mention accounts.
- **Two similar ids**, `#partners` and `#platforms`. Renaming `#partners` would break links, so it stays.
- **Merge is not live.** A change under `site/` goes live when someone deploys `open-sites`.

What this plan doesn't do: no carousel, no list from the API, no change to `/organizers/`, no new cookie, storage or third-party script, so nothing for the Privacy Policy.

## Proof

No automated tests exist for `site/`, so the live drive proves the criteria.

- 1, 5, 7: screenshots at 320, 375, 768, 1024 and 1440 wide, in black and ivory, and with reduced motion. `document.documentElement.scrollWidth` never exceeds the window. Copies of the entry added in the browser only (3 and 6 entries) wrap and stay centered.
- 1: the hero's "I run events or an app" and the nav's For organizers still land on `#partners`.
- 2, 6: Tab reaches the entry once with a visible outline, and the accessibility tree has one link, "Picklemania (opens in a new tab)".
- 3, 4: the copy read against `PILOT.md` and `CHARTER.md`.
- 8: `file` and `ls -l` on the WebP. The built page loads it with a 200.
- 9, 10: a search of the documents for "partner logos" and "no apps" finds no line that the page contradicts.

## Decisions

1. **On the home page, not `/organizers/` or a page of its own** (maintainer, 2026-12-22). `/organizers/` has `noindex` and lists organizers from the API, and a page for one entry is thin.
2. **Built before the pilot, and not held as a draft** (maintainer, 2026-12-22). So the copy uses "will", and the rule has a sentence for the time before the pilot.
3. **Email, not a third Tally button**, to ask for a listing. The page has two buttons for that form already, and a listing request needs a logo attached.
4. **The intro keeps "will reach OPEN"** (maintainer, 2026-12-22). Review asked for "plan to send", because OPEN's moderators approve each platform and none is approved yet. The maintainer will approve Picklemania once the pilot opens. An approval made earlier would be erased by the reset before the pilot. (2026-12-28: there is no reset any more, backend#711, so that reason is gone. The intro keeps its words.)
