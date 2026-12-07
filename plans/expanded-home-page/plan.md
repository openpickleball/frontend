# Expanded home page (issue #492)

**Status:** planned

Risk tier: High. The home page deploys to openpb.org on merge, so a wrong line goes live. Nothing in `site/` has automated tests: layout, both themes and the scroll animation are proven only by looking. Each PR changes copy that is already live, and the whole project touches every section of `site/public/index.html`.

Domain skills: impeccable, invoke in PR 1 (`/impeccable init`) and when building each section after it. humanizer, invoke on each section's copy before it is final. chrome-devtools-mcp, invoke for each PR's live drive (screenshots at each width and theme, reduced motion emulation). frontend-design, not applicable because impeccable covers the same ground and the issue names it. Every other listed skill (Django, Expo, React, Celery, API, auth, payments, email) is not applicable because `site/` is a static page.

## Goal

The home page at openpb.org tells players what OPEN promises, how it works, what they never pay for, what happens to their data, who runs OPEN and how it is paid for, and where the project stands today. It speaks to organizers and apps that could send match results with the same weight as players. Every line is true today or a promise worded with "will", and nothing on the page is called an OPEN rating.

The source is the landing page copy draft of December 6, 2026, copy edited and fact checked in #492. This plan fixes seven more lines that the check in #492 missed (see "Copy fixes after #492" under Decisions).

## Acceptance criteria (whole project)

From #492:

1. The Open Collective claims on the site and in `funding.json` are true. Done in #493.
2. Every sentence on the page is true today or worded with "will". Nothing is called an OPEN rating. No competing rating system is named, and the page makes no comparison with one, named or not.
3. No emojis, no em dashes. "open-source" with a hyphen in visible text.
4. Every link that leaves openpb.org opens in a new tab with the hidden "(opens in a new tab)".
5. `pnpm build` in `site/` passes. Each PR is checked in black and ivory, with reduced motion, at 320, 375, 768, 1024 and 1440 widths.
6. `site/AGENTS.md` describes the sections each PR adds or changes, in that PR.

Added by this plan:

7. Each PR leaves the live page true and whole on its own. No link points to a section that doesn't exist yet.
8. Before each PR merges, its copy is checked again against `CHARTER.md`, `GOVERNANCE.md`, `ROADMAP.md`, the Privacy Policy and `funding.json` as they are that day, and the PR says what it checked.

## Page, when finished

Order, top to bottom, with each section's id. The nav and the skip link point to the ids given here.

| Section | Id | Layout | PR |
| --- | --- | --- | --- |
| Hero | `#top` | One screen, as today. New `h1` and lead, two quiet text links in place of "Learn more" | 2, links finished in 4 |
| What we promise | `#promises` | Numbered list of five, numbered as the charter's terms | 2 |
| How it works | `#how` | Three steps in a row from `md`, stacked below, step number large | 3 |
| Free, all of it | `#free` | Plain checklist in two columns from `md`, one check icon, no cards | 3 |
| Players and organizers | `#partners` | Nothing to give up and For organizers and apps, two columns from `md`, each with its own heading | 4 |
| Your data is yours | `#data` | Three short items and a Privacy Policy link | 5 |
| Built in the open | `#open-source` | Kept as it is | none |
| Who runs OPEN | `#who` | Governance and funding in one section, two parts | 5 |
| Where we are | `#status` | Two lists, Done and Next, state marked by a word and an icon, not color alone | 6 |
| Get involved | `#help` | Four asks, one filled button | 6 |

Nav: About (`#promises`), For organizers (`#partners`, from PR 4), Get involved (`#help`). Below `md`, only Get involved shows, as today. The Open-source nav link goes: three links is the most the bar holds.

## Copy

Final wording for each section. Text in [brackets] is a placeholder that must be filled or removed before its PR merges. Spelling follows the site: "open-source" with a hyphen, "player", "match", "organizer", no em dashes. A PR may change wording only to make a line truer or plainer, and records the change under Decisions.

### Hero (PR 2)

`h1`: **Your rating belongs to you.**

Lead: OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no ads, no investors. Its code is public, so anyone can check how it works.

Links, one style, equal weight: **I'm a player** (to `#promises`) · **I run events or an app** (to `#help` in PR 2, to `#partners` from PR 4).

### What we promise (`#promises`, PR 2)

`h2`: **What we promise**

These promises are in OPEN's public charter. Changing one takes 30 days of public comment and a two-thirds vote of OPEN's board, and a change can't weaken them.

1. **Free, forever.** Every rating, stat and ranking is free. No subscriptions, no paid tiers, no ads. Players are never asked for money.
2. **Open.** OPEN's code is public, so anyone can read it and run it. The rules for how a rating is worked out will be published, and anyone will be able to check a rating against them.
3. **No owner.** No company, sponsor or person will own OPEN or sway ratings, the founder included.
4. **Your data goes with you.** Download your match and rating history whenever you want.
5. **One standard.** Anyone can copy the code. Only tools that follow the published rules will be able to show an OPEN rating, so it means the same thing everywhere.

Link: Read the charter (to `CHARTER.md` on GitHub, new tab).

### How it works (`#how`, PR 3)

`h2`: **How it works**

1. **You play.** You record the match in the app and both teams confirm the score. Or your organizer or a partner app sends in the result, and you're told so you can dispute it if it's wrong.
2. **The open code rates every match.** The same public code runs for every player, every time.
3. **You see your rating, free.** Check it, follow it and download it. If you want to know how it was worked out, the code is public.

Today every rating is a test rating, and the app says so. Before anyone relies on an OPEN rating, we'll test it on real matches and publish how accurate it is.

### Free, all of it (`#free`, PR 3)

`h2`: **Free, all of it**

Nothing is held back for a paid tier, because there isn't one.

- Your rating and its full history
- Your stats: wins, losses, games and points, with your partners and against your opponents
- Rankings everywhere, in your region and in your city
- Disputing a wrong score
- No ads, ever

Your rating is not for sale. No one can pay to raise it.

### Players and organizers (`#partners`, PR 4)

Left column, `h2`: **Nothing to give up**

OPEN works alongside the ratings you already have. Your matches count in one more place, and this one is free.

- **Keep your current rating.** Your record elsewhere stays where it is.
- **Your OPEN rating builds from new matches.** Every match you play adds to it.
- **Use both.** Check whichever you like. OPEN will never ask you to leave anything.

Right column, `h2`: **For organizers and apps**

**Send your matches. Pay nothing.**

OPEN asks organizers and apps for match results, never money. Organizers can upload results in the app today. A public results API for apps will follow. Already reporting somewhere else? Keep doing it, and send results to OPEN too. No fees, no exclusivity and no contracts that lock you in.

What you get:

- Free tools to send results, and free public APIs once they ship
- A listing on openpb.org, which we will build
- Less dependence on any one company for your ratings

The same for everyone:

- **One tier.** There are no premium partners. Money buys no early access and no extra say.
- **No extra say.** Organizers and apps get no more say over ratings, the rules or governance than anyone else.

Button: **Get in touch** (the Tally form `Kp50eD`, popup). This is the second filled button on the page, so it uses the outline style, not the filled one (see Decisions).

### Your data is yours (`#data`, PR 5)

`h2`: **Your data is yours**

- **Take it with you.** Download your full match and rating history any time, as a file you can keep.
- **Never sold.** We never sell your data.
- **Leave cleanly.** Delete your account and your name, email and personal details go. Your matches stay, shown as "Private player", so your past opponents' ratings stay right.

Link: Privacy Policy (`/privacy/`).

### Who runs OPEN (`#who`, PR 5)

`h2`: **Who runs OPEN**

Part one, `h3`: **Built to stay independent**

Today the founder runs OPEN as interim steward, under a written charter and public rules. A five-person board takes over before any OPEN rating goes live, and no later than December 31, 2027.

- **No seat is for sale.** Donors and sponsors get no seat or say for their support.
- **No company can take control.** No more than one board member can work for the same company, and members don't vote on anything they have a stake in.
- **More than one kind of voice.** The board is meant to represent players, club and event organizers, developers, and people who know ratings or statistics.

Link: How OPEN is governed (to `GOVERNANCE.md` on GitHub, new tab).

Part two, `h3`: **Not for sale**

Donations will be gifts. They will buy no tier, no access and no say. Players are never asked to give.

We're setting up a home for donations. When it's ready, every dollar in and out will be public.

[A donate link and a public ledger link, once OPEN has a fiscal host or its own entity. Until then, nothing.]

### Where we are (`#status`, PR 6)

`h2`: **Where we are**

OPEN is just getting started, and we'd rather say so.

Done:

- Rating engine built, and running with test ratings
- App built and in testing
- Code published on GitHub
- Charter, Terms of Service and Privacy Policy published

Next:

- Publish the first rating rules
- Test ratings on real matches and publish how accurate they are
- Seat OPEN's first board
- First organizers and apps sending real results

Check both lists against `ROADMAP.md` and the app before every PR that touches the page, and move items as they finish.

### Get involved (`#help`, PR 6)

`h2`: **Be part of it from the start** (unchanged)

- **Run events or an app?** Send us your match results.
- **Write code or work with data?** Help on GitHub. [See the code]
- **Want to help run OPEN?** We're looking for people to serve on OPEN's first board. It will be nominated in public, with 30 days for anyone to comment.
- **Just love the game?** Get updates as OPEN grows.

One filled **Get involved** button (the Tally form `Kp50eD`) for the three asks that aren't GitHub, then "or email info@openpb.org", as today.

### Footer (PR 2)

Tagline: Open Pickleball Evaluation Network. A free, open-source pickleball rating system, driven by the community.

The legal bar gains a Charter link (to `CHARTER.md`, new tab). Everything else stays.

## Steps

Every PR changes `site/public/index.html`, so they land one after another, never in parallel. Each is its own issue under #492, run with `/work-issue`, and each updates `site/AGENTS.md` for what it changes.

- [ ] **PR 0, this plan** (#496).
- [ ] **PR 1, design record** (#497): run `/impeccable init` and record the current system in the files it writes: black and ivory themes, Krona One for the wordmark only, Instrument Sans everywhere else, ruled lists, the scroll reveal, one filled button per screen. No change to the page.
- [ ] **PR 2, hero and promises** (#498): new hero `h1`, lead and two links (the organizer link goes to `#help` for now). What we promise replaces the About section and its four pillars, with id `promises`. The skip link, the nav's About link and the `/about/` redirect point to `#promises`. The "Learn more" glide moves to both hero links. Footer tagline and Charter link. The Open-source nav link goes.
- [ ] **PR 3, how it works and free** (#499): How it works and Free, all of it, after What we promise.
- [ ] **PR 4, players and organizers** (#500): the two-column section with id `partners`. The hero's organizer link and the new For organizers nav link point to it.
- [ ] **PR 5, data and who runs OPEN** (#501): Your data is yours before Built in the open, Who runs OPEN after it.
- [ ] **PR 6, where we are and get involved** (#502): Where we are, and Get involved rewritten with four asks. Then set this plan's status to `done`.

## Risks

- **A line goes stale between this plan and its PR.** The charter, governance, roadmap and policy can change. Criterion 8 makes each PR check its copy again on the day.
- **The page gets long.** Ten sections can bury the reader. The layouts differ from section to section on purpose, and two pairs share a section (players and organizers, governance and funding). If a PR's live drive shows a section adds nothing, the PR raises it rather than shipping it.
- **The old `#about` anchor.** Links from outside to `openpb.org/#about` land at the top of the page after PR 2. The hero says what About said, so a visitor loses nothing. The `/about/` redirect moves to `/#promises`.
- **Hero fit.** The hero is fitted to the render at many aspect ratios. A two-line `h1`, a lead and two links must still fit in the top band at 320px wide and on short screens. PR 2's live drive covers `short:` screens as well as the widths in criterion 5.
- **"I run events or an app" before PR 4.** It points to Get involved, whose "Share match results" ask speaks to organizers and apps, so the link is true from PR 2.
- **The listing on openpb.org.** The page promises it. Building it is a separate issue, opened with PR 4, so the promise has an owner.
- **The Tally form.** Get in touch and the three Get involved asks share `Kp50eD`. The form needs an option for each ask (board, match results, updates). Checking that is a maintainer step outside the repo, listed in PR 4 and PR 6.

What this plan doesn't do: no new third-party service, cookie or storage, so no Privacy Policy change. No email signup tool. No donate button. No link to the app, since it is used for testing. No age-group rankings, partner review criteria or industry working group, since none exists.

## Proof

There are no automated tests for `site/`. Each PR proves its part by:

- `pnpm build` in `site/`.
- Live drive with the `site` entry of `.claude/launch.json` (port 4173): screenshots of each changed section at 320, 375, 768, 1024 and 1440 wide in black and ivory, once with reduced motion, and the hero on a short screen (PR 2). `scrollWidth` never exceeds the window. Every new link reaches its target, and external links open a new tab.
- A grep of the added lines for em dashes, emoji, "open source" without the hyphen, and the words "OPEN rating" outside a "will" sentence.
- The copy check of criterion 8, with the date and the documents read.

This plan (PR 0) was checked on December 6, 2026 against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy in `site/public/privacy/index.html` and `site/public/funding.json` at `a226a73d`.

## Decisions

1. **No comparisons.** The page does not compare OPEN with other rating systems, even without names. The `plans/site-content-v2/` decision stands. The draft's comparison lines and the "without the paywall" headline are out. "Nothing to give up" says OPEN works alongside other ratings, which names nothing and ranks nothing.
2. **Charter's five terms.** What we promise explains `CHARTER.md`'s five terms in plain words, in its order. "No one can buy influence" goes to Who runs OPEN, backed by `GOVERNANCE.md` ("Donors, grant makers, and sponsors get no seat or say because of their support").
3. **Fiscal host.** Open Source Collective declined and OPEN is reapplying. The Open Collective links and claims came off the site and `funding.json` in #493. The funding part says a home for donations is being set up. `GOVERNANCE.md` and `.github` #7 are updated in the `.github` repo.
4. **No link to the app.** Anyone can sign up at app.openpb.org, but it is used for testing and sign-ups aren't encouraged yet. "I'm a player" scrolls to What we promise, and Where we are says the app is in testing. For organizers points to the Tally form, not the app's `/organizer/new`.
5. **Partner promises.** The page promises a listing on openpb.org, worded with "will", and an issue for building it opens with PR 4. The review criteria line is cut until criteria are published. The industry working group is cut because none exists.
6. **Audience.** Players and organizers or apps get equal weight, starting with the hero's two links, which share one style. This reverses the players-first audience decision of `plans/open-story/` (frontend#309). "The 99%" stays off the page.
7. **About becomes What we promise.** Reverses the `plans/site-content-v2/` and `plans/open-story/` About decisions: the "A rating that belongs to the players" headline, the vision line "A rating built by players, checked by anyone, owned by no company", the About intro and the four pillars (Free, Transparent, Community-driven, Proven first) come off the page in PR 2. Their content moves: the intro to the hero lead, the pillars to the five promises, and Proven first to the end of How it works. The id is `promises`, as #492 names it, and the nav label stays "About".
8. **How it works comes back.** Reverses the `plans/site-content-v2/` decision to remove How it works until the rating spec is published. The new section describes how a match reaches a rating, which is true today, and not the rating method, which is not published. It names no factors, no scale and no formula.
9. **The roadmap comes back as Where we are.** Reverses the `plans/site-content-v2/` decision to keep the roadmap off the site. Where we are lists only what is done and the next steps in `ROADMAP.md`, with no dates.
10. **Governance status on the page.** Reverses the `plans/site-content-v2/` decision not to show it. Who runs OPEN says the founder is interim steward today, which is the true status, and that the board takes over by December 31, 2027.
11. **One filled button per screen.** For organizers and apps has the second Tally button on the page, so it uses an outline style, and Get involved keeps the one filled button. The hero links are text links.
12. **Nav.** About, For organizers, Get involved. The Open-source nav link goes in PR 2: the bar holds three links, and For organizers serves half the audience. Built in the open stays on the page.
13. **Copy fixes after #492.** Seven lines of the edited copy in #492 were still not true or not backed, and this plan fixes them:
    - Hero: "Just ratings anyone can check" claims a check that needs the unpublished rules. Now: "Its code is public, so anyone can check how it works."
    - What we promise: "a change can only make them stronger". `GOVERNANCE.md` lets an amendment clarify or strengthen a term, and never weaken or remove one. Now: "a change can't weaken them". The amendment steps are given as the governance gives them: 30 days of public comment and a two-thirds vote of the board.
    - What we promise, One standard: "Only conforming tools can show an OPEN rating" in the present. The conformance requirements are still to be defined (`ROADMAP.md`). Now: "will be able to show".
    - How it works, step 1: "Both teams confirm the score" is true only for a match a player records. A match an organizer or partner app sends is not confirmed by both teams. The players are told, so they can dispute it (Privacy Policy). Now the step says both.
    - Free, all of it: "Nobody can buy, boost or reset one" claims more than any document backs. Now: "No one can pay to raise it", which the charter's no paid tiers and the governance's no say for donors back.
    - Who runs OPEN: "The board will include players..." promises seats `GOVERNANCE.md` only says the board "should represent". Now: "is meant to represent".
    - Funding: "OPEN costs little to run, so it can stay free without depending on one funder" is not backed by any published document, so it is out until a budget is public. "Cheap to run" leaves the heading.
14. **Plan name.** `plans/expanded-home-page/`, worked through issue #496 because #492 spans several PRs and each PR here closes an issue. #492 stays open as the parent and closes with the last PR. The seven issues #496 to #502 are sub-issues of #492.
