# Plan: Privacy Policy version 15 and Terms version 5 (issues #523, #456, #479)

**Status:** done

Risk tier: Medium. Static text only, but the pages make legal promises to players and merging deploys them to openpb.org. The steward reviews the wording before merging.

Domain skills: humanizer: invoke, for every new or rewritten sentence. frontend-design, impeccable: not applicable because no style or layout changes. Svelte, Django and other framework skills: not applicable because only static HTML changes.

## Goal

The published documents say, before the next backend release, what partner apps will see about players (aged 13 to 17 included), that match results are used to improve the rating engine, and that OPEN's emails load a logo. All three ship in one version, so players accept new documents once.

## Decisions

- One PR closes #523, #456 and #479, because they share one version bump (milestone "Next Privacy Policy and Terms version").
- Partner sharing follows backend ADR 0123. Partners see a player aged 13 to 17 like an adult.
- #523 lists the display name among what partners see. ADR 0123 says no partner operation returns one today. The text says so conditionally: if an app is ever given a display name, it is the one other players see.
- Players aged 13 to 17 are included in the copies used to improve the engine. #456 and its 2026-12-05 comment say they are left out. The project owner reversed that on 2026-12-07 (backend#535, backend#485, ADR 0123), so the later decision wins.
- The copies for volunteers are not built (backend#485 is open), so that section uses "will" and says none has been made.
- Wording change from the humanizer pass: "Volunteers do this work" became "Volunteers will do this work", because no copy exists yet. Later wording changes came from review.
- The partner text also follows backend ADR 0128: an app can send in matches with no organizer, if OPEN's moderators approved it for that.
- Gender division is left out of the copies. That is the default in backend#485, for the steward to confirm.
- Whether the matches of players removed for being under 13 go into the copies is undecided on backend#485, and the text says so.
- Consent records for Log in with OPEN are left to #520, because the consent page doesn't exist yet.
- No notice email: the project owner recorded on backend#535 (2026-12-10) that OPEN has no partners or players yet. If a player has signed up by the time this merges, the notice rule in "Changes to this policy" applies.
- No legal review. OPEN has no money and no lawyer (decided 2026-12-08). The steward checks the text instead, and the PR records that.
- The other lines about players aged 13 to 17 describe privacy settings, which do not change, so they stay.

## Acceptance criteria

1. "We will never share the identity or rating of a player aged 13 to 17 with a partner" and "Their data is never shared with partners until they turn 18" are gone. Nothing else on either page contradicts ADR 0123.
2. Partner apps says what a partner app will see, what it will never see, that players aged 13 to 17 are treated like adults, that privacy settings don't change it, and that nothing is shared today.
3. A section says how match results will be used to improve the engine: who gets a copy, what it holds, players aged 13 to 17 included, deleted accounts, 90 days, never published, opt-out planned.
4. The Terms name testing and improving the rating engine and the rating spec as a use.
5. The email section has the logo sentence from #479.
6. Version lines: Privacy "Version 15 · Effective December 12, 2026", Terms "Version 5 · Effective December 12, 2026".
7. No em dashes, emojis or competing rating system, and no claim that an OPEN rating is live. `pnpm build` passes and both pages read well in black, ivory and reduced motion.

## Files that change

- `site/public/privacy/index.html`
- `site/public/terms/index.html`
- `plans/privacy-policy-v15/plan.md`

## Order of work

Keep the structure, classes and 120 character wrapping.

1. Change both version lines.
2. Privacy, "Emails OPEN sends": add a last paragraph:
   > If your email app loads images, opening an OPEN email loads the OPEN logo from OPEN's server (api.openpb.org). The logo is the same for everyone, and OPEN keeps no record of who loaded it.
3. Privacy, replace the body of "Partner apps":
   > `<p>` Approved partner apps, such as club or tournament software, will be able to show players' ratings and send in match results. They will send results for an organizer that has allowed them to, or on their own if OPEN's moderators have approved the app for that. OPEN has no partner apps yet, so we share no player data with any today. `</p>`
   > `<p>` Once there are partner apps: `</p>`
   > `<li>` `<strong>What they will see:</strong>` your OPEN Code, your singles and doubles ratings with their history and how reliable each one is, how many matches you played in each and when you last played, and the app's own ID for you. An app can look up your ratings with your OPEN Code, without asking you first. `</li>`
   > `<li>` `<strong>Matches:</strong>` an app will see the matches it sent in. If it sends in a match that players had already recorded and that still waits for confirmation, OPEN may show it that match as recorded. `</li>`
   > `<li>` `<strong>The app's ID for you:</strong>` OPEN will get it when you link your account to the app, or when an organizer that uses the app links it to you. The people who act for that organizer will see the links they made. `</li>`
   > `<li>` `<strong>Your display name:</strong>` apps won't get it at first. If that changes, they will see the same display name other players see, which is your first name and last initial if you are 13 to 17. They won't get your first and last name in any other way. `</li>`
   > `<li>` `<strong>What they will never see:</strong>` your email address, birth month and year, city and region, gender division or picture. They won't get your ratings in mixed, men's or women's doubles either, because those show your division. `</li>`
   > `<li>` `<strong>Players aged 13 to 17:</strong>` apps will see the same things about them as about adults. A rating is a measure of skill at a game, and it only works as a standard if every player can be rated and looked up the same way. `</li>`
   > `<li>` Your privacy settings choose what other players see in OPEN. They don't change what partner apps see, except how your display name is written if apps ever get it. `</li>`
   > `<li>` `<strong>Inactive and deleted accounts:</strong>` apps can't look up a player whose account is inactive or deleted. An app will still see the matches it sent in, but without that player's OPEN Code or the app's ID for them. It can tell that OPEN no longer shares that player. `</li>`
4. Privacy, new h2 "Improving the rating engine" after "Partner apps":
   > `<p>` OPEN will use match results to test and improve the rating engine and the rating spec, the public rules for how ratings work. Volunteers will do this work, from copies of match results with the names taken out. No copy has been made yet. `</p>`
   > `<li>` `<strong>Who will get a copy:</strong>` only volunteers who work on the engine or the rating spec, each approved by OPEN. Each will sign an agreement not to try to identify anyone, not to share the copy, and to delete it. `</li>`
   > `<li>` `<strong>What it will hold:</strong>` who played with and against whom, the scores, the format (singles or doubles), the kind of match (such as tournament, league or self-reported), and dates. Each player is a random code made for that copy, and every date is moved by the same random amount, so the real dates don't show. `</li>`
   > `<li>` `<strong>What it will leave out:</strong>` names, email addresses, birth months and years, gender divisions, OPEN Codes, cities, places, events and clubs. `</li>`
   > `<li>` `<strong>Players aged 13 to 17:</strong>` their matches will be included, like everyone else's. `</li>`
   > `<li>` `<strong>Deleted accounts:</strong>` their matches will be included, because other players' results depend on them. A deleted player gets a new random code in every match, so nobody can follow them from one match to the next. `</li>`
   > `<li>` `<strong>Players removed for being under 13:</strong>` we haven't decided yet whether their matches will be included. We will update this policy before they are. `</li>`
   > `<li>` `<strong>How long:</strong>` each copy must be deleted within 90 days. `</li>`
   > `<li>` We will never publish these copies. Someone who knows a match well might still recognize it, so we treat each copy as personal data. `</li>`
   > `<li>` You can't opt out yet. We plan to add a way to. `</li>`
5. Privacy, "Ages": replace "Their data is never shared with partners until they turn 18." with:
   > Partner apps, once OPEN has any, will see the same things about them as about adults (see "Partner apps" above).

   In the last item, about a player found to be under 13, add at the end:
   > One thing is different: we haven't decided yet whether their matches will be used to improve the rating engine (see "Improving the rating engine" above).
6. Privacy, "Deleting your account", "What stays": add at the end:
   > Matches that stay can also be used to improve the rating engine (see "Improving the rating engine" above).

   In "What goes", add the IDs after the club roles:
   > your organizer memberships and club roles, any IDs partner apps have for you,
7. Privacy, "Getting a copy of your data", "What it holds": add the IDs after the partner apps:
   > partner apps you own, any IDs partner apps have for you,
8. Terms, "Your information": the second sentence becomes:
   > You let OPEN store it, show it and use it to run OPEN, calculate ratings, and test and improve the rating engine and the rating spec, as the Privacy Policy describes.

   Keep the link on "Privacy Policy".

## Risks

- A promise that isn't true. Each sentence traces to ADR 0085, 0086, 0104, 0123 or 0128, or to a decision on backend#485 or #535.
- The backend still requires Privacy 10 and Terms 3 by default. It must move to 15 and 5 with the release, or no account is asked to accept this text. That is a backend change, not part of this PR.
- Before merging, the steward must confirm that production has no player accounts. If it has any, the notice email in "Changes to this policy" is owed first.

## Proof

There are no automated tests for static copy. A text check confirms every new sentence is present and the two old promises are gone, red before the change and green after. Then `pnpm build`, and a live drive of `/privacy/` and `/terms/` in both themes and with reduced motion.

On `origin/main` at `8f257790`, "We will never share the identity" and "never shared with partners" each appear once in the policy, and "Version 15" does not appear.
