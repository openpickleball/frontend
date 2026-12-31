# Expanded home page (issue #492)

**Status:** active

Risk tier: High. The home page deploys to openpb.org on merge, so a wrong line goes live. Nothing in `site/` has automated tests: layout, both themes and the scroll animation are proven only by looking. Each PR changes copy that is already live, and the whole project touches every section of `site/public/index.html`.

Domain skills: impeccable, invoke in PR 1 (`/impeccable init`) and when building each section after it. humanizer, invoke on each section's copy before it is final. chrome-devtools-mcp, invoke for each PR's live drive (screenshots at each width and theme, reduced motion emulation). frontend-design, not applicable because impeccable covers the same ground and the issue names it. Every other listed skill (Django, Expo, React, Celery, API, auth, payments, email) is not applicable because `site/` is a static page.

## Goal

The home page at openpb.org tells players what OPEN promises, how it works, what they never pay for, what happens to their data, who runs OPEN and how it is paid for, and where the project stands today. It speaks to organizers and apps that could send match results with the same weight as players. Every line is true today or a promise worded with "will", and nothing on the page is called an OPEN rating.

The source is the landing page copy draft of December 6, 2026, copy edited and fact checked in #492. This plan fixes more lines that the check in #492 missed, and records its other wording changes (see "Copy fixes after #492" and "Other wording changes from #492" under Decisions).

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
| Hero | `#top` | One screen, as today. New `h1` and two quiet text links in place of "Learn more". The lead opens What we promise (Decision 18) | 2, links finished in 4 |
| What we promise | `#promises` | The hero lead, then a numbered list of five, in the charter's order | 2 |
| How it works | `#how` | Three steps in a row from `md`, stacked below, step number large | 3 |
| Free, all of it | `#free` | Plain checklist in two columns from `md`, one check icon, no cards | 3 |
| Players and organizers | `#players-and-organizers` | Nothing to give up and For organizers and apps, two columns from `md`, each with its own heading. The For organizers and apps column has the id `#partners` | 4 |
| Your data is yours | `#data` | Three short items and a Privacy Policy link | 5 |
| Built in the open | `#open-source` | Kept as it is | none |
| Who runs OPEN | `#who` | Governance and funding in one section, two parts | 5 |
| Where we are | `#status` | Two lists, Done and Next, state marked by a word and an icon, not color alone | 6 |
| Get involved | `#help` | Four asks, one filled button | 6 |

Nav: About (`#promises`), For organizers (`#partners`, from PR 4), Get involved (`#help`). Below `md`, only Get involved shows, as today. The Open-source nav link goes in PR 2, so the nav doesn't change shape twice. In PRs 2 and 3 the nav has two links, About and Get involved, and For organizers joins in PR 4. Three links is the most the bar holds.

## Copy

**Changed on 2026-12-27 (frontend#911).** Where the text below says "demonstration", the page now says "pilot rating": see "openpb.org (2026-12-27)" in `plans/pilot-rating/plan.md` for the words in use. The text below stays as the record.

Final wording for each section. Text in [brackets] is a placeholder that must be filled or removed before its PR merges. Spelling follows the site: "open-source" with a hyphen, "player", "match", "organizer", no em dashes. A PR may change wording only to make a line truer or plainer, and records the change under Decisions.

### Hero (PR 2)

`h1`: **Your rating belongs to you.**

Lead (opens What we promise, above its `h2`, see Decision 18): OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no ads, no investors. Its code is public, so anyone can check how it works.

Links, one style, equal weight: **I'm a player** (to `#promises`) · **I run events or an app** (to `#help` in PR 2, to `#partners` from PR 4).

Announcement, in a small panel at the bottom of the teaser (Decision 24): The OPEN pilot is launching in January 2027. Read the pilot notice (to `PILOT.md` on GitHub, new tab).

### What we promise (`#promises`, PR 2)

`h2`: **What we promise**

These five promises come from OPEN's public charter, in plain words. Once OPEN's board is seated, changing one will take 30 days of public comment and a two-thirds vote of the board, and a change can never weaken them. Until then, the charter's wording can only be corrected or clarified, in public.

1. **Free, forever.** Every rating, stat and ranking is free. No subscriptions, no paid tiers, no ads.
2. **Open.** OPEN's code is public, so anyone can read it and run it. The rules for how a rating is worked out will be published, and anyone will be able to check a rating against them. Changes to the rules will be proposed and discussed in public, and anyone can comment.
3. **No company or person will control it.** No company, sponsor or person will own or control OPEN, the founder included.
4. **Your data goes with you.** Download your match and rating history whenever you want.
5. **One standard.** Anyone can copy the code. Only tools that follow the published rules will be able to show an OPEN rating, so it means the same thing everywhere.

Under the list, in PR 2 only: Before anyone relies on an OPEN rating, we'll test it on real matches and publish how accurate it is. PR 3 moves this line to How it works.

Link: Read the charter (to `CHARTER.md` on GitHub, new tab).

### How it works (`#how`, PR 3)

`h2`: **How it works**

1. **You play.** You record the match in the app and both teams confirm the score. Once our pilot opens, organizers and approved apps will be able to send results too, and you'll be told about each match.
2. **The open code rates each match that counts.** The same public code runs for every player, every time.
3. **You see your rating, free.** Check it, follow it and download it. If you want to know how it was worked out, the code is public.

Today every rating in the app is a demonstration rating, and the app labels it so. Before anyone relies on an OPEN rating, we'll test it on real matches and publish how accurate it is.

### Free, all of it (`#free`, PR 3)

`h2`: **Free, all of it**

Nothing is held back for a paid tier, because there isn't one.

- Your rating and its full history
- Your stats: wins, losses and points, and your record with your partners and against your opponents
- Rankings everywhere, in your region and in your city
- No ads, ever
- Disputing a wrong score before your team confirms it

Your rating is not for sale. No one can pay to raise it.

### Players and organizers (`#players-and-organizers`, PR 4)

Left column, `h2`: **Nothing to give up**

You don't have to pick one rating. Send your matches to OPEN and to every other rating you use.

- **Keep your current rating.** Your record elsewhere stays where it is.
- **Your OPEN rating will build from new matches.** Each match that counts will add to it.
- **Use as many as you like.** OPEN will never ask you to leave anything.

Ready to start? Sign up in the app (link, same tab) and record your matches. Matches are permanent, even if you delete your account. Read the pilot notice (to `PILOT.md` on GitHub, new tab).

Right column (`#partners`), `h2`: **For organizers and apps**

**Send your matches. Pay nothing.**

OPEN asks organizers and apps for match results, never money. We'll start with a small pilot of a few leagues and apps. Get in touch now, but wait until the pilot opens to send match results. Read the pilot notice (to `PILOT.md` on GitHub, new tab).

Already reporting somewhere else? Keep doing it, and send results to OPEN too once the pilot opens. No fees, no exclusivity and no contracts that lock you in.

What you get:

- Free tools to send results, and free public APIs once they ship
- A free listing on openpb.org for each verified organizer that wants one. See the list (`/organizers/`)

The same for everyone:

- **One tier.** There are no premium partners. Money buys no early access and no extra say.
- **No extra say.** Organizers and apps get no more say over how ratings are worked out, the rules or governance than anyone else.

Button: **Get in touch** (the Tally form `Kp50eD`, popup). This is the page's second Tally button. It uses the outline style, so Get involved keeps the one filled button (see Decisions).

### Your data is yours (`#data`, PR 5)

`h2`: **Your data is yours**

- **Take it with you.** Download your full match and rating history any time, as a file you can keep.
- **Never sold.** We never sell your data.
- **Leave cleanly.** Delete your account in the app and your name, email and personal details go. Your matches stay, shown as "Deleted player", so your past opponents' ratings stay right.

Link: Privacy Policy (`/privacy/`).

### Who runs OPEN (`#who`, PR 5)

`h2`: **Who runs OPEN**

Part one, `h3`: **Built to stay independent**

Today the founder runs OPEN as interim steward, under a written charter and public rules. A five-person board will take over before any OPEN rating goes live, and no later than December 31, 2027.

- **No seat is for sale.** Donors and sponsors get no seat or say for their support.
- **No company can take control.** No more than one board member can work for the same company, and members don't vote on anything they have a stake in.
- **More than one kind of voice.** The board is meant to represent players, club and event organizers, developers, and people who know ratings or statistics.

Link: How OPEN is governed (to `GOVERNANCE.md` on GitHub, new tab).

Part two, `h3`: **Not for sale**

Donations will be gifts. They will buy no tier, no access and no say. Players are never asked to give.

We're setting up a home for donations. When it's ready, every dollar in and out will be public.

No donate link and no ledger link show until OPEN has a fiscal host or its own entity.

### Where we are (`#status`, PR 6)

`h2`: **Where we are**

OPEN is just getting started, and we'd rather say so.

Done:

- Rating engine built, and running with demonstration ratings
- App open to players. Ratings in it are pilot ratings
- Code published on GitHub
- Charter, Terms of Service and Privacy Policy published

Next:

- Publish the first rating rules
- Test ratings on real matches and publish how accurate they are
- Seat OPEN's first board
- Set the rules a tool must follow to show an OPEN rating or use the OPEN name
- A results API for apps
- A ratings and stats API, so any app can show ratings and stats for free
- Organizer tools to confirm starting ratings
- Open the pilot in January 2027, with the first leagues and apps sending real results

Check both lists against `ROADMAP.md` and the app before every PR that touches the page, and move items as they finish.

### Get involved (`#help`, PR 6)

`h2`: **Be part of it from the start** (unchanged)

Intro, in place of "OPEN is being built right now, by players, for players...": OPEN is being built right now. The people who join early will shape what it becomes.

- **Run events or an app?** Get in touch now about sending match results once our pilot opens.
- **Write code or work with data?** Help on GitHub, with a See the code link (new tab).
- **Want to help run OPEN?** We're looking for people to serve on OPEN's first board: players, club and event organizers, developers, and people who know ratings or statistics. It will be nominated in public, with 30 days for anyone to comment.
- **Just love the game?** Get updates as OPEN grows.

One filled **Get involved** button (the Tally form `Kp50eD`) for the three asks that aren't GitHub, then "or email info@openpb.org", as today.

### Footer (PR 2)

Tagline: Open Pickleball Evaluation Network. A free, open-source pickleball rating system, driven by the community.

The legal bar gains a Charter link (to `CHARTER.md`, new tab). Everything else stays.

## Steps

PRs 2 to 6 change `site/public/index.html`, so they land one after another, in order, never in parallel. PR 1 and PR 1b don't touch the page and only need to land before PR 2. Whichever of PR 1 and PR 1b merges first sets this plan's status to `active`. Because they land in order, PR 6 also waited on PR 5's `GOVERNANCE.md` gate, which was met when `.github` PR #46 merged on December 7, 2026. Each PR is its own issue under #492, run with `/work-issue`, and each updates `site/AGENTS.md` for what it changes.

- [x] **PR 0, this plan** (#496).
- [x] **PR 1, design record** (#497): run `/impeccable init` and record the current system in the files it writes: black and ivory themes, Krona One for the wordmark only, Instrument Sans everywhere else, ruled lists, the scroll reveal, one filled button per screen. No change to the page.
- [x] **PR 1b, legal pages** (#503): a new version of the Privacy Policy and Terms of Service that matches the live app: player accounts are open, the delete button exists, and organizers can upload results. Partner apps stay future. It merges before PR 2, because PR 2's promise 4 and later sections describe the app as working today.
- [ ] **Maintainer, outside the repo:** update `ROADMAP.md` in `.github` before PR 2, because PR 2's promise 4 and the later sections describe the app, data export and organizer upload as working today, and criterion 8 checks each PR against `ROADMAP.md`. Its Next item for organizer tools still lists uploading results as not built. It also lists data export and the public app as Later and the privacy policy as not published.
- [x] **PR 2, hero and promises** (#498): new hero `h1`, lead and two links (the organizer link goes to `#help` for now). What we promise replaces the About section and its four pillars, with id `promises`. The skip link, the nav's About link and the `/about/` redirect point to `#promises`. The "Learn more" glide moves to both hero links. `#promises` gets `tabindex="-1"` and `outline-none`, because the glide script calls `focus()` on it and the skip link targets it. `#help` gets `tabindex="-1"` and `outline-none` while the hero's organizer link glides to it. The Proven first line stays under the promises list until PR 3. Footer tagline and Charter link. The Open-source nav link goes. If the lead doesn't fit in the hero on short or narrow screens, it moves out of the hero to open What we promise, and the hero keeps the `h1` and the two links. The live drive decides, and the PR records which under Decisions.
- [x] **PR 3, how it works and free** (#499): How it works and Free, all of it, after What we promise. The Proven first line moves to the end of How it works. Rewrite the rule in `site/AGENTS.md` that bars copy about the rating method, data or roadmap, so it allows How it works as planned: how a match reaches a rating, with no method.
- [x] **PR 4, players and organizers** (#500): the two-column section with id `players-and-organizers` and an accessible name. The For organizers and apps column has the id `partners`, with `tabindex="-1"` and `outline-none` as in PR 2. The hero's organizer link and the new For organizers nav link point to `#partners`, so on phones, where the columns stack with players first, they land on organizer copy. Remove the `tabindex` from `#help`, since nothing glides to it any more. Before PR 4 merges, a maintainer checks that the Tally form `Kp50eD` has a match-results option. Open the issue for the listing on openpb.org (#512), and the issue for the Privacy Policy update it needs (#513, Decision 5). On December 7, 2026, when PR 4 was built, the form had no match-results option, so the Tally check stays a maintainer step before merge.
- [x] **PR 5, data and who runs OPEN** (#501): Your data is yours before Built in the open, Who runs OPEN after it. It waited until `GOVERNANCE.md` said OPEN holds no funds and made no Open Collective ledger claim, because Who runs OPEN links to `GOVERNANCE.md` next to "We're setting up a home for donations". The gate was met when the revised `.github` PR #46 merged on December 7, 2026 (Decision 3).
- [x] **PR 6, where we are and get involved** (#502): Where we are, and Get involved rewritten with four asks. Rewrite the same `site/AGENTS.md` rule so it allows Where we are. Add a general rule to `site/AGENTS.md`: a time-bound line on the page is checked again when an event makes it false, such as the board being seated, the rules being published, a fiscal host being found, an API shipping or starting ratings being seeded from another rating. A maintainer checks that the Tally form `Kp50eD` has board, match-results and updates options. If the form has all three options, tick the Tally step in `plans/open-story/plan.md`, set its status to `done`, and set this plan's status to `done`. If not, both plans stay active until a maintainer adds them. Whoever adds them ticks the Tally step in `plans/open-story/plan.md` and sets its status to `done`, and sets this plan's status to `done` once PR 6 has merged. On December 7, 2026, when PR 6 was built, the form had board and updates options and no match-results option, so both plans stay `active` (Decision 22).

## Risks

- **A line goes stale between this plan and its PR.** The charter, governance, roadmap and policy can change. Criterion 8 makes each PR check its copy again on the day.
- **The page gets long.** Ten sections can bury the reader. The layouts differ from section to section on purpose, and two pairs share a section (players and organizers, governance and funding). If a PR's live drive shows a section adds nothing, the PR raises it rather than shipping it.
- **The old `#about` anchor.** Links from outside to `openpb.org/#about` land at the top of the page after PR 2. The hero and What we promise carry most of what About said. Some About lines are dropped (Decision 7): the vision line, "It's not a company, and there's nothing to sell", "Your rating decides which events you can enter...", "It's a rating for every player..." and "After every match, you'll be able to see what changed your rating and why". The `/about/` redirect moves to `/#promises`.
- **Hero fit.** The hero is fitted to the render at many aspect ratios. A two-line `h1`, a lead and two links must still fit in the top band at 320px wide and on short screens. At 320 by 568 the top grid row is about 248px, and the wordmark, a two-line `h1`, a lead of about seven lines and the links need about 400px. If the lead doesn't fit, it moves out of the hero to open What we promise, and the hero keeps the `h1` and the two links. PR 2's live drive decides and records which. It covers `short:` screens as well as the widths in criterion 5.
- **"I run events or an app" before PR 4.** It points to Get involved, whose "Share match results" ask speaks to organizers and apps, so the link is true from PR 2.
- **The listing on openpb.org.** The page promises it. Building it is a separate issue, #512, opened with PR 4, so the promise has an owner. The listing shows only organizers that opt in, and it needs a Privacy Policy update, in its own issue, #513, before it ships (Decision 5). Built: the list is at `/organizers/`, see `plans/organizer-listing/`.
- **The Tally form.** Get in touch and the three Get involved asks share `Kp50eD`. The form needs an option for each ask (board, match results, updates). Checking that is a maintainer step outside the repo, listed in PR 4 and PR 6. Until the form has all three options, this plan and `plans/open-story/` stay active. Whoever adds them ticks the Tally step in `plans/open-story/plan.md` and sets its status to `done`, and sets this plan's status to `done` once PR 6 has merged.
- **The fiscal host in `GOVERNANCE.md`.** Resolved: the revised `.github` PR #46 merged on December 7, 2026, and `GOVERNANCE.md` now says OPEN has no fiscal host yet and holds no funds, with no Open Collective ledger claim, so PR 5 could link to it (Decision 3). "We're setting up a home for donations" goes stale when a fiscal host approves OPEN, and PR 6's rule on time-bound lines covers it.

What this plan doesn't do: no new third-party service, cookie or storage. The only Privacy Policy change is PR 1b, plus the update the listing needs before it ships (Decision 5). No email signup tool. No donate button. No link to the app, since it is used for testing. No age-group rankings, partner review criteria or industry working group, since none exists.

## Proof

There are no automated tests for `site/`. Each PR proves its part by:

- `pnpm build` in `site/`.
- Live drive with the `site` entry of `.claude/launch.json` (port 4173): screenshots of each changed section at 320, 375, 768, 1024 and 1440 wide in black and ivory, once with reduced motion, and the hero on a short screen (PR 2). `scrollWidth` never exceeds the window. Every new link reaches its target, and external links open a new tab.
- A grep of the added lines for em dashes, emoji and "open source" without the hyphen.
- A grep of the added lines for "OPEN rating", with each hit read by hand: it must be a promise ("will", "we'll") or a condition ("before any OPEN rating goes live").
- The copy check of criterion 8, with the date and the documents read.

This plan (PR 0) was checked on December 6, 2026 against `CHARTER.md`, `GOVERNANCE.md` and `ROADMAP.md` at the head of `openpickleball/.github` main, the Privacy Policy in `site/public/privacy/index.html` and `site/public/funding.json` at `a226a73d`.

## Decisions

**Changed on 2026-12-27 (frontend#911).** Where a decision below gives "demonstration" as the word for today's ratings (4, and the one that chose the app's label over "test rating"), the page now says "pilot rating", because the app's label changed: see "openpb.org (2026-12-27)" in `plans/pilot-rating/plan.md`. The decisions stay as the record.

1. **No comparisons.** The page does not compare OPEN with other rating systems, even without names. The `plans/site-content-v2/` decision stands. The draft's comparison lines and the "without the paywall" headline are out. "Nothing to give up" says a player doesn't have to pick one rating, which names nothing and ranks nothing. Two more lines are cut because they compare on price and ownership: "and this one is free" after "Your matches count in one more place", and "Less dependence on any one company for your ratings". "Keep your current rating" and "Already reporting somewhere else?" stay, because they rank nothing. PR 4 replaced the "Works alongside" intro (Decision 20).
2. **Charter's five terms.** What we promise explains `CHARTER.md`'s five terms in plain words, in its order. "No one can buy influence" goes to Who runs OPEN, backed by `GOVERNANCE.md` ("Donors, grant makers, and sponsors get no seat or say because of their support").
3. **Fiscal host.** Open Source Collective declined and OPEN is reapplying. The Open Collective links and claims came off the site and `funding.json` in #493. The funding part says a home for donations is being set up. `GOVERNANCE.md` described Open Source Collective as holding the funds, and the first version of `.github` PR #46 kept "Every dollar in and out is published on OPEN's Open Collective page", so it was revised. `.github` #7, still open, describes Open Source Collective as the fiscal host. PR 5 (#501) waited until `GOVERNANCE.md` said OPEN holds no funds and made no Open Collective ledger claim, because PR 5 links to `GOVERNANCE.md` next to "We're setting up a home for donations". The gate was met when the revised `.github` PR #46 merged on December 7, 2026: `GOVERNANCE.md`'s Funds section now says OPEN has no fiscal host yet, holds no funds and accepts none, and that every dollar in and out will be published once it has one.
4. **Link to the app (reversed in #613; it was "No link to the app").** The app is open to players. A Sign in text link to app.openpb.org sits at the top right from the first screen, beside the theme toggle, in the same tab. Nothing to give up ends with an invitation to sign up in the app, and says all accounts and matches will be erased before OPEN's pilot opens (Decision 23). Where we are says the app is open, its ratings are demonstrations and all accounts and matches will be erased before the pilot opens. "I'm a player" still scrolls to What we promise. For organizers still points to the Tally form, not the app's `/organizer/new`. Drop the erase lines once the pilot opens. (Dropped on 2026-12-28, before the pilot: Decision 25.)
5. **Partner promises.** The page promises a listing on openpb.org, worded with "will", and an issue for building it opens with PR 4. The review criteria line is cut until criteria are published. The industry working group is cut because none exists. The listing shows only organizers that opt in. It would show organizer names, which the Privacy Policy limits to the people who act for the organizer and staff, and a name may be a person's. So the listing needs a Privacy Policy update, in its own issue, before it ships. PR 4 opened both: #512 builds the listing, and #513 updates the policy first. #513 updated the policy (Version 12), worded with "will" because the backend opt-in wasn't built. #512 built the list at `/organizers/` and its opt-in in the app, so the page's line and the policy (Version 23) are in the present tense. See `plans/organizer-listing/`.
6. **Audience.** Players and organizers or apps get equal weight, starting with the hero's two links, which share one style. This reverses the players-first audience decision of `plans/open-story/` (frontend#309) and the "Audience (frontend#309)" decision in `plans/site-content-v2/`. "The 99%" stays off the page.
7. **About becomes What we promise.** Reverses the `plans/site-content-v2/` and `plans/open-story/` About decisions. The "A rating that belongs to the players" headline, the vision line, the About intro and the four pillars (Free, Transparent, Community-driven, Proven first) come off the page in PR 2. Where each line goes:
    - The intro's first sentence goes to the hero lead.
    - The vision line "A rating built by players, checked by anyone, owned by no company" is dropped. Promises 2 and 3 say the same in the charter's terms.
    - "It's not a company, and there's nothing to sell" is dropped. The hero has no room for it (see "Hero fit" under Risks), and promise 3 and Not for sale carry the idea.
    - "Your rating decides which events you can enter and who you play with, so you should be able to see how it works" is dropped. Promise 2 says the code is public and the rules will be.
    - "It's a rating for every player, from your first open play to your first tournament" is dropped. The hero's two links speak to every player and to organizers.
    - Free goes to promise 1. "Players are never asked for money" goes to the funding part, as "Players are never asked to give". "One free rating that any club, league or app will be able to use" goes to promise 5, One standard.
    - Transparent: "After every match, you'll be able to see what changed your rating and why" is dropped. How it works step 3 says what is true today: you see your rating, and the code is public. "Any change to how ratings work will be proposed and discussed in public" goes to promise 2.
    - Community-driven goes to promises 3 and 4 and the funding part.
    - Proven first stays under the promises list in PR 2, and PR 3 moves it to the end of How it works.

   The id is `promises`, as #492 names it, and the nav label stays "About".
8. **How it works comes back.** Reverses the `plans/site-content-v2/` decision to remove How it works until the rating spec is published. The new section describes how a match reaches a rating, which is true today, and not the rating method, which is not published. It names no factors, no scale and no formula.
9. **The roadmap comes back as Where we are.** Reverses the `plans/site-content-v2/` decision to keep the roadmap off the site. Done lists what is live or published, checked against the app and the site. Next follows `ROADMAP.md`'s Now, Required and Next items, plus first organizers sending real results. It leaves out the privacy policy item, because the Privacy Policy is already published. There are no dates. `ROADMAP.md` is stale: its Next item for organizer tools lists uploading results as not built, though organizers can upload results today. Confirming starting ratings is still to come. Reviewing flagged matches is partly built: organizers can settle disputes and vouch for held matches. PR 6 rechecks the whole item against the app. It also lists the public app as Later and the privacy policy as not published. Updating it is a maintainer step (see Steps).
10. **Governance status on the page.** Reverses the `plans/site-content-v2/` decision not to show it. Who runs OPEN says the founder is interim steward today, which is the true status, and that the board takes over by December 31, 2027.
11. **One filled button per screen.** For organizers and apps has the second Tally button on the page, so it uses an outline style, and Get involved keeps the one filled button. The hero links are text links.
12. **Nav.** About, For organizers, Get involved. The Open-source nav link goes in PR 2, so the nav doesn't change shape twice. In PRs 2 and 3 the nav has two links, About and Get involved, and For organizers joins in PR 4. The bar holds three links at most, and For organizers serves half the audience. Built in the open stays on the page.
13. **Copy fixes after #492.** Some lines of the edited copy in #492 were still not true or not backed. This plan fixes these lines:
    - Hero: "Just ratings anyone can check" claims a check that needs the unpublished rules. Now: "Its code is public, so anyone can check how it works."
    - What we promise, intro: "a change can only make them stronger". `GOVERNANCE.md` lets an amendment clarify or strengthen a term, and never weaken or remove one. An amendment needs 30 days of public proposal and a two-thirds vote of the full board, and there is no board yet. Before it is seated, the steward can only correct errors or clarify the charter's wording, through a public pull request. Now the intro says the promises come from the charter, gives the amendment steps for once the board is seated, says "a change can never weaken them", and says that until then the wording can only be corrected or clarified, in public.
    - What we promise, promises 1 and 3: "Players are never asked for money" is not in the charter, so it leaves promise 1 and stays in the funding part. "No owner ... or sway ratings" claims more than the charter says. Now promise 3 is "No company or person will control it." It follows the charter's "no person, company, or sponsor owns or controls it", and uses the charter's subjects so it doesn't clash with "A five-person board will take over". The body says no company, sponsor or person will own or control OPEN, the founder included.
    - What we promise, One standard: "Only conforming tools can show an OPEN rating" in the present. The conformance requirements are still to be defined (`ROADMAP.md`). Now: "will be able to show".
    - What we promise, promise 2 (Open): "anyone can check" a rating needs the rules, which are not published. Now: "anyone will be able to check". Its last sentence, "Changes to the rules will be proposed and discussed in public, and anyone can comment", comes from `GOVERNANCE.md`'s public RFC process, not the charter. It stays, because it was the Transparent pillar's live promise.
    - How it works, step 1: "Both teams confirm the score" is true only for a match a player records. A match an organizer or partner app sends is not confirmed by both teams. The players are told, so they can dispute it (Privacy Policy). Now the step says both. Partner apps don't send results today (`ROADMAP.md` lists it as Next), so the step says they will be able to.
    - Nothing to give up: "Your OPEN rating builds from new matches. Every match you play adds to it." calls something an OPEN rating in the present. Now: "Your OPEN rating will build from new matches. Every match that's confirmed will count toward it." (Disputed, voided and held matches don't count.) "Check whichever you like" goes too, and "Use both" keeps only "OPEN will never ask you to leave anything". PR 4 changed both lines again (Decision 20).
    - How it works, step 2: "The open code rates every match" is not true for disputed, voided or held matches. Now: "The open code rates each confirmed match".
    - Free, all of it, stats: "wins, losses, games and points, with your partners and against your opponents". The app shows no games figure, and partner and opponent figures are a record. Now: "wins, losses and points, and your record with your partners and against your opponents".
    - For organizers and apps, No extra say: "no more say over ratings" is false, because organizers settle disputes on their own events' matches and vouch for held matches (Privacy Policy, "Your matches"). Now: "no more say over how ratings are worked out, the rules or governance".
    - Free, all of it: "Nobody can buy, boost or reset one" claims more than any document backs. Now: "No one can pay to raise it", which the charter's no paid tiers and the governance's no say for donors back.
    - Who runs OPEN: "The board will include players..." promises seats `GOVERNANCE.md` only says the board "should represent". Now: "is meant to represent".
    - Who runs OPEN: "A five-person board takes over before any OPEN rating goes live" states a future step in the present. Now: "will take over".
    - Funding: "Donations are gifts" is not true while OPEN can't take donations. Now: "Donations will be gifts. They will buy no tier, no access and no say."
    - How it works and Where we are: "test rating" is not what the app says. The app labels every rating "Demonstration". Now: "Today every rating in the app is a demonstration rating, and the app labels it so", and Done says "running with demonstration ratings".
    - Funding: "OPEN costs little to run, so it can stay free without depending on one funder" is not backed by any published document, so it is out until a budget is public. "Cheap to run" leaves the heading.
    - How it works, step 1 (PR 3, maintainer's decision): "you're told so you can dispute a score that's wrong" promised a dispute the app does not offer: it has no Dispute on a match that is already confirmed. Now: "you're told about each match". frontend#510 will let players dispute a confirmed match, and the dispute wording comes back when it ships.
    - How it works, step 2 (PR 3, maintainer's decision): "rates each confirmed match" is not true for held matches or matches from organizers that aren't verified, which are confirmed but don't count. Now: "rates each match that counts".
    - Free, all of it (PR 3, maintainer's decision): "Disputing a wrong score" claimed more than the app does, because a score can be disputed only while your team has not confirmed it. Confirmation is per team, and recording a match counts as the recorder's team confirming, so in doubles the recorder's partner never gets Dispute. "Before you confirm it" was not true for that partner either. Now: "Disputing a wrong score before your team confirms it". It goes back to the shorter line when frontend#510 ships.
14. **Plan name.** `plans/expanded-home-page/`, worked through issue #496 because #492 spans several PRs and each PR here closes an issue. #492 stays open as the parent and closes with the last PR. The issues #496 to #503 are sub-issues of #492.
15. **Legal pages first (PR 1b, #503).** The Privacy Policy and Terms still say player accounts are not open, and the policy says the delete button is not built yet. But the app is live with sign-up, export, deletion (#265) and organizer upload. The maintainer chose a new PR that updates both pages before PR 2, because PR 2's promise 4 and later sections describe the app as working today. Partner apps stay future in the policy.
16. **Other wording changes from #492.** The Copy section asks for every wording change to be recorded. These change #492's copy without fixing a false line:
    - The Free intro is replaced with "Nothing is held back for a paid tier, because there isn't one." "The good stuff is the whole point" implied that others hold it back.
    - The kickers "Your history goes where you go", "Early, and building in the open" and "Here is where things stand" are dropped. The site keeps section titles without kickers (the frontend#281 reversal in `plans/site-content-v2/`).
    - The live dashboard line is dropped. No dashboard exists, and it promised money figures before OPEN has a fiscal host.
    - Nothing to give up: #492 had a "For players:" list and a "For organizers and apps:" list. The "For players:" label goes, because the column heading carries it. The two organizer bullets ("Keep reporting where you report now" and "No fees, no exclusivity...") fold into the For organizers and apps paragraph, so organizer copy sits in one column.
    - Where we are: #492's Next item "First organizers and apps sending real results" becomes "First organizers sending real results", because apps need the results API, now its own item. The list also gains the conformance item, the two API items and the organizer tool still to come, confirming starting ratings (Decision 9).
    - How OPEN is paid for is merged into Who runs OPEN, so governance and funding answer one question in one section.
    - Get involved keeps its current `h2` and one button, not a button for each of the four asks, because of the one filled button rule (Decision 11).
    - The board ask adds that the board will be nominated in public with 30 days for comment, as `GOVERNANCE.md` says. It lists the seats again, as the current page does and #492 asked.
    - The Get involved intro "OPEN is being built right now, by players, for players..." becomes "OPEN is being built right now. The people who join early will shape what it becomes." in PR 6, for the equal-weight audience (Decision 6).
    - "Delete your account" becomes "Delete your account in the app", so it reads as the button that PR 1b describes.
17. **More reversals of `plans/site-content-v2/`.** Besides Decisions 6 to 10 and 12:
    - The charter link comes back, as "Read the charter" under the promises and a Charter link in the footer, because the promises now explain the charter.
    - `CHARTER.md`'s "including the founder" comes back. The copy says "the founder included".
    - Get involved gains a GitHub link, and the page gains a second Tally button in For organizers and apps. This reverses "the Get involved section has only that button" and "GitHub links live in the footer".
    - Who runs OPEN adds a "How OPEN is governed" link to `GOVERNANCE.md` on GitHub, which #492 did not have. It is another GitHub link in the body, so it also reverses "GitHub links live in the footer". The section quotes `GOVERNANCE.md`, so readers can check it.
    - Get involved goes from two asks to four.
    - The nav changes (Decision 12).
18. **Hero fit (PR 2).** The lead did not fit in the hero, so it opens What we promise, above its `h2`, and the hero keeps the wordmark, the `h1` and the two links. With the lead in the hero, the copy outgrew the top grid row and the hero grew past one screen at five of six sizes: 320x568 (copy 322px in a 248px row, hero 737px), 375x667 (322 in 291, hero 737), 1024x768 (290 in 264, hero 846), 1440x900 (362 in 309, hero 1053) and 900x430 (282 in 174, hero 765). Only 768x1024 fit. Without it, every size is one screen and the copy clears the crest by 14px (900x430) to 258px (768x1024). Short screens also tighten the hero's spacing, because even the copy without the lead overflowed at 900x430, as it already does on `main`. Details in `pr-2-hero-and-promises.md`. No wording changed.
19. **How it works and Free (PR 3).** humanizer found no line that a change would make plainer. Review then fixed three lines that claimed more than the app does (see Decision 13). The step numbers reuse the Headline size in Muted, the checklist uses the Lead compact size in Ink with one stroke check icon (the only list in the page's sections whose items each start with an icon, recorded in `site/DESIGN.md`), and Free's closing line is Muted. The `site/AGENTS.md` rule now allows how a match reaches a rating and still bars the method, rating data and the roadmap. Details in `pr-3-how-and-free.md`.
20. **Players and organizers (PR 4).** Two maintainer wording changes, recorded in `pr-4-players-and-organizers.md` (Decisions 1 and 10). "Every match that's confirmed will count toward it" had the defect PR 3 fixed in How it works, because a held match, or one from an organizer that isn't verified, is confirmed but doesn't count. It is now "Each match that counts will add to it". The intro "OPEN works alongside the ratings you already have. Your matches count in one more place." and "Use both." become "You don't have to pick one rating. Send your matches to OPEN and to every other rating you use." and "Use as many as you like.", because players can send matches to as many rating systems as they like, "count in one more place" was present tense while no OPEN rating is live, and "Use both" assumed one other rating. Wording such as "monopolies" stays off the page (Decision 1). The section is two columns from `md`, and `#partners` is the right column, a named group with `tabindex="-1"`, so the hero's organizer link glides to organizer copy on phones too. Get in touch is an outline pill, and `site/DESIGN.md`'s One Button Rule now allows one outline button. The Privacy Policy calls Tally form `Kp50eD` "the Get involved form". Get in touch opens the same form, and the maintainer folded naming both buttons into #513, so accounts accept one new policy version, not two. #512 builds the listing and #513 updates the policy first. Details in `pr-4-players-and-organizers.md`, and the Privacy Policy choice in a maintainer comment on #513.
21. **Your data and who runs OPEN (PR 5).** The copy shipped as planned, with no wording change. Your data is yours puts its title beside its list from `md`, and Who runs OPEN puts its two parts side by side in unequal columns under one title, so neither repeats the columns around it. No donate or ledger link, no Open Collective link and no Tally button. Details, the live drive's judgment that both sections add something, and the copy check on the day are in `pr-5-data-and-who-runs-open.md`.
22. **Where we are and get involved (PR 6).** The copy shipped as planned, with no wording change. Where we are puts Done and Next side by side from `md` in 5 and 7 of 12 columns, each a ruled list under an `h3` that names the state, and each row opens with a status mark hidden from screen readers (a filled dot for Done, an open ring for Next), so the state never rests on color and Done does not look like Free's checklist. Get involved keeps its one filled button, with See the code as a text link inside the GitHub ask. `site/AGENTS.md` now allows Where we are and adds the rule on time-bound lines. The copy check on the day found the backend's partner match and ratings endpoints deployed on api.openpb.org but not open to apps (no partner docs site, production access by moderator approval), so both API items stay under Next. The Tally form still has no match-results option, so this plan and `plans/open-story/` stay `active`. Details, the live drive and the judgment that Where we are adds something are in `pr-6-where-we-are-and-get-involved.md`.
23. **The pilot notice (#778).** `PILOT.md` in the organization's `.github` repository, merged December 19, 2026, is the source for what the page says about the pilot. It says OPEN will erase everything recorded before the pilot opens, accounts included, and that organizers and apps should get in touch now but set nothing up until it opens. So "may be reset before launch" is gone, no line says organizers or apps send results today, and Nothing to give up and For organizers and apps link the notice. "Already reporting somewhere else?" now says to send results to OPEN "once the pilot opens". Two lines stay, by the maintainer's decision: the tagline "Send your matches. Pay nothing.", a slogan that the next paragraph qualifies, and "Your matches stay, shown as 'Private player'" in Your data is yours, which describes how account deletion works. This replaces the last Next item in Decisions 9 and 16, and Decision 13's wording of How it works step 1. The Done items for organizer tools and APIs stay, because they say what is built. The app's signup screen carries the same erase line. `site/AGENTS.md` says which lines to change when the pilot opens. Details in `issue-778-pilot-notice.md`. Decision 25 replaces what this says about the erasure and about what organizers and apps should wait for.
24. **The pilot's month (#989).** The home page says that the pilot is launching in January 2027, by the maintainer's decision: in an announcement at the bottom of the teaser, with a link to the pilot notice, and in the last Next item of Where we are. This is the one exception to "no dates" in Where we are, and it replaces that item in Decision 23. It is about the pilot only. No line says or suggests that official ratings launch then, and the lines about erasing accounts and matches stay. The month depends on three things: comments close January 19, 2027, the outcome is recorded on openpickleball/.github#63, and the reset in backend#711 comes before the opening. openpickleball/.github#89 must be in before the page is deployed, or on the same day, so the notice the page links to says the same. `site/AGENTS.md` says when to change or remove both lines. Details in `issue-989-pilot-month.md`. The month no longer depends on a reset, and the lines about erasing are gone (Decision 25).
25. **No reset before the pilot (#778).** On 2026-12-28 the maintainer decided that accounts and matches will not be erased before the pilot opens (backend#711), and to keep the January date and only drop the reset. `PILOT.md` says so since openpickleball/.github#93. So Nothing to give up says "Matches are permanent, even if you delete your account." beside its link to sign up. For organizers and apps asks them to wait for the pilot only to send match results, and Where we are says nothing about erasing. In the app, signup, the screen to finish a sign-up with a provider and the welcome at a player's link say that matches are permanent, and the invite for a friend only drops its last sentence. The maintainer approved the words, and chose to leave the "Pilot rating" explanation as it is. This replaces the erasure in Decisions 4, 23 and 24. The policy pages change in #986, and this goes live on the same day. Details in `issue-778-drop-reset.md`.
