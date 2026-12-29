# Call ratings "Pilot rating"

**Status:** active. The app says "Pilot rating" with no switch, and it is live. openpb.org's copy and player screenshots are done (see "openpb.org (2026-12-27)"), but wait for its merge hold and a deploy of `open-sites`. The organizer screenshots (frontend#822), some other repositories and the policy pages are left (see "Changed on 2026-12-25").

## Changed on 2026-12-25

Brad decided to ship the new name now and to drop the switch: nobody uses the app yet, and not everything should land on the day the pilot opens. This replaces what the rest of this plan says about `PILOT_OPEN`, the setting off, and the approved explanations. The rest is kept as the record of the first step.

- `PILOT_OPEN` and `app/src/lib/pilot.ts` are gone, with the tests of the words before the pilot. The thanks (`plans/thank-players/`) shows from now on too.
- The explanation leaves out that confirmed matches will count when official ratings launch. Everything recorded before the pilot opens will be erased (backend#711), so that is not true yet. It also says "match results" and not "real matches", because production still holds made-up matches.
  - Your own ratings: "Your pilot rating is calculated from your match results. It is for testing, and it may change as we refine the system. Every match that counts helps build and improve OPEN."
  - Everywhere else: "Pilot ratings are calculated from match results. They are for testing, and they may change as we refine the system. Every match that counts helps build and improve OPEN."
- The invite and the welcome say "pilot rating" and keep the erasure notice.

Left:

- openpb.org: done on 2026-12-27 for the copy, `funding.json`, the player screenshots with their alt texts, and the site's docs (see "openpb.org (2026-12-27)"). The organizer screenshots are left to frontend#822. `open-sites` must be deployed for any of it to go live.
- `openpickleball/.github`, the backend, the partner docs and the developer site, and the policy pages through #778.
- Done on 2026-12-28 (frontend#778): the lines that said everything will be erased. There is no reset (backend#711), and the app and the site say that matches are permanent. The maintainer left the sentence that confirmed matches will count out of the explanation for now. `PILOT_NOTICE` is now `MATCHES_ARE_PERMANENT`. See `plans/expanded-home-page/issue-778-drop-reset.md`.

## openpb.org (2026-12-27)

The app release with "Pilot rating" is live at app.openpb.org, so the site follows. Risk tier: Low. Static copy and images on one page and its docs, no script or style changes, and nothing goes live until `open-sites` is deployed. Domain skills: impeccable, frontend-design, the accessibility and the backend skills are not applicable, because no layout, component or backend code changes. The checks below cover alt text and the page in both themes.

### Acceptance criteria

1. No text, alt text or comment in `site/public/index.html` says "demonstration" in any form, and `site/public/funding.json` doesn't either. The policy pages are not touched (frontend#778 and its weekly pull request).
2. The copy calls today's ratings pilot ratings, says once, under How it works, that they are for testing and may change, and never suggests that they are official or an OPEN rating. The lines about erasing accounts and matches stay.
3. The four player screenshots are new captures of the app as released, in both themes, under the same file names, widths and formats. Each rating section in them says "Pilot rating", and none says "Demonstration". They meet "Replacing a screenshot" in `plans/app-screenshots/plan.md`.
4. Every number, name and state in a player alt text is what its picture shows, in both themes, and the title and line under each picture stay true.
5. The organizer screenshots, their alt texts and their copy are unchanged (frontend#822).
6. `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md`, `site/.impeccable/design.json` and `plans/app-screenshots/plan.md` ask for the "Pilot rating" label, and no longer describe the change as still to come. `plans/expanded-home-page/plan.md`, which holds the page's decided words, keeps them as the record and says that they changed.
7. The page looks right at 320, 390, 768 and 1280 wide, in black and ivory, with reduced motion, with no sideways scroll and every image loading.

### The words

| Place in `index.html` | New words |
| --- | --- |
| Under the steps in How it works | Today every rating in the app is a pilot rating, and the app labels it so. Pilot ratings are for testing, and they may change as we refine the system. (then the sentence about testing an OPEN rating, unchanged) |
| Intro of In the app today | These are screenshots of the app. The players, clubs and events in them are made up, and every rating shown is a pilot rating. |
| Where we are, Done | Rating engine built, and running with pilot ratings |
| Where we are, Done | App open to players. Ratings in it are pilot ratings, and all accounts and matches will be erased before the pilot opens |
| Where we are, Done | APIs for approved apps to send match results and read pilot ratings |
| Player alt texts | "labeled Pilot rating", with what the new pictures show |
| `funding.json`, the engine | "The engine is a demonstration today. It will be tested" becomes "The engine's ratings today are pilot ratings, for testing. The engine will be tested". The rest is unchanged |

### Order of work

1. Run the backend at its release v0.3.0 and the app from this branch (`PUBLIC_API_MOCK=off`) on a database and ports of their own, outside the repository, with made-up players rated by the engine. Nothing of the setup is committed.
2. Capture Home, Insights, Rankings and the match to confirm at 390 by 844 and 3x, in both themes. The match to confirm shows no label, but Home shows the same match, so both are taken from one run and agree on its date.
3. Export AVIF and JPEG at 400, 800 and 1170 wide over the old files.
4. Change the copy, the alt texts, `funding.json` and the docs.
5. Check the page (criterion 7).

### Risks

- The app has changed since the first captures, so a line under a picture can be false now. Check each against its picture.
- "Pilot rating" beside "before the pilot opens" can confuse. The sentence under How it works says what a pilot rating is, in the app's own words.
- A capture shows something that isn't made up. Every name comes from the seed. The player's picture and code are the seed's too.

### Merge hold

Don't merge until the other repositories and the published Privacy Policy say "pilot rating" too. The pull request lists what is left.

### Proof

- Criteria 1, 5 and 6: `git grep -ni demonstration -- site` finds only the policy pages, the component's own name if a doc needs it, and nothing else. `git diff --stat` lists no organizer image and no policy page. On `main` the same search finds 12 lines in `index.html` and one in `funding.json`.
- Criteria 3 and 4: each capture is opened and compared with its alt text.
- Criterion 7: `pnpm build` in `site/`, then the page in a browser at each width and theme.

## The app (2026-12-23)

Plan for issue #911. Risk tier: Medium. It touches nearly every section that shows a rating, and one popover gets a much longer text. With the setting off nothing changes, and component tests in a real browser cover the setting on.

Domain skills: context7 is not applicable, because no new library API is used. Impeccable and frontend-design are not applicable, because only words change in parts that exist. The accessibility skill is not applicable, because the criteria below name the checks.

## Goal

"Demonstration" tells players that their results won't count. Once the pilot opens they will, so the app then says "Pilot rating" and explains what that means. Until then the new words would be false (all accounts and matches will be erased first), so `PILOT_OPEN` in `app/src/lib/pilot.ts` (frontend#912) keeps them off.

## Acceptance criteria

1. Setting off: every text, accessible name, picture, description and share text is exactly what it is on `main`. No existing test or e2e spec changes to pass. `PILOT_OPEN` stays `false` and `pilot.test.ts` is unchanged.
2. Setting on: no player sees or hears "demonstration" in any form, in either view, in a share card or in its share text. The API field `demonstration`, the types and the component and folder names keep their names.
3. Setting on: each section that has the label today has exactly one, on the same terms (only when the backend's `demonstration` is true and there is a rating to show). Nothing else gets one.
4. Setting on: the words are those in the table below. The explanation says "your" only beside the signed-in player's own ratings. Another player's page, the preview of your own profile, rankings, search, Community, Check your chance and Find even teams get the version without "your". While the app doesn't know whose page it is, it uses the version without "your".
5. No text calls these numbers an OPEN rating or official, and each explanation says that the number can change.
6. Setting on, at 320px with 200% text, in both themes: the badge and its popover stay inside the screen (320 x 568 too), the whole explanation can be read, by scrolling inside the popover when it is taller than the room, also with the keyboard, and no page scrolls sideways.
7. Setting on: a screen reader hears the badge as "Pilot rating, what this means" and the popover under the same name, then the explanation.
8. Setting on: the label fits on each share card and on the player card in front of openpb.org, at no less than 34px.
9. The build with the setting on passes `pnpm check:size`, and the build with it off holds none of the new words.
10. The docs say what is true now, what applies once the setting is on, and what must still be changed by hand.

## The words

| Place | Today (setting off) | Setting on |
| --- | --- | --- |
| Badge, and title of the Simple notices | Demonstration | Pilot rating |
| Badge and popover, accessible name | Demonstration, what this means | Pilot rating, what this means |
| Explanation beside your own ratings: Home, Simple Home, Get help, and on your own view of Insights and Rating history (the preview is not that) Where you stand, Rating history, Stats and All changes, then Season recap, Recent matches, Your matches, Your rating on a match | These numbers are for trying things out while the rating method is being built. | Your pilot rating is calculated from your real matches. Every match that counts helps build and improve OPEN, and your confirmed matches will count when official ratings launch. Your number may change as we refine the system. |
| Explanation everywhere else: another player's page and the preview in both views, How ratings are spread, Matches in OPEN if the API ever marks a chart, Check your chance, Find even teams, Simple Find a player | the same sentence | Pilot ratings are calculated from real matches. Every match that counts helps build and improve OPEN, and confirmed matches will count when official ratings launch. These numbers may change as we refine the system. |
| Players rankings and search | These ranks and ratings are for trying things out while the rating method is being built. | the version without "your" |
| How our predictions turned out: label | Demonstration | Test results |
| How our predictions turned out: explanation | These numbers are for trying things out while the rating method is being built. | These numbers show how the method behind pilot ratings did in a published test. They aren't ratings, and they may change as we refine the system. |
| Get help in Simple view, question | Why does my rating say Demonstration? | What is a pilot rating? |
| Get help, answer | No OPEN rating is live yet. (then the explanation) | the same, with the explanation beside your own ratings |
| Check your chance, note | This is an estimate from demonstration ratings, not a promise. ... | This is an estimate from pilot ratings, not a promise. ... |
| Share card and recap ratings card, pill and description | Demonstration rating | Pilot rating |
| Player card, label and description | Demonstration rating, Demonstration ratings | Pilot rating, Pilot ratings |
| Share texts | It is a demonstration rating. / The rating is a demonstration rating. / The ratings are demonstration ratings. | It is a pilot rating. / The rating is a pilot rating. / The ratings are pilot ratings. |
| Invite for a friend, last two sentences | Today every rating is a demonstration. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then. | Today every rating is a pilot rating, and it can change. Confirmed matches will count when official ratings launch. |
| Welcome at a player's link, last line | Today every rating in the app is a demonstration. (then `PILOT_NOTICE`) | Today every rating in the app is a pilot rating, and it can change as we refine the system. (no `PILOT_NOTICE`) |

## Files that change

All in `app/src/lib/` unless a path says otherwise.

- `ui/demonstration-badge/text.ts`: the one place that reads the setting for the shared words. It exports `DEMONSTRATION_LABEL` (the badge's word), `DEMONSTRATION_TEXT` (without "your", the default), `OWN_DEMONSTRATION_TEXT`, and the word for sentences and pictures: `RATING_KIND` ("demonstration" or "pilot") and `RATING_KIND_LABEL` ("Demonstration rating" or "Pilot rating"). With the setting off `OWN_DEMONSTRATION_TEXT` equals `DEMONSTRATION_TEXT`. Exported from its `index.ts`.
- `ui/demonstration-badge/demonstration-badge.svelte`: new props `yours` (false by default, picks the explanation) and `label`. `text` stays and wins over `yours`. The accessible names come from `label`. The popover gets the height cap and the scrolling that `InfoPopover` has (`max-h-(--bits-popover-content-available-height) overflow-y-auto overscroll-contain`). At the default text size that changes nothing on screen.
- `ui/popover/popover-content.svelte`, the shared popover: a width cap (`max-w-(--bits-popover-content-available-width)`), because its 18rem are 576px at 200% text and ran off a 320px screen. At the default text size it changes nothing. The two Filter popovers keep their own width and cap.
- `features/players/`: `player-profile.svelte` works out `yours` as `owner?.yours ?? own` and passes it to `RatingsCard` and `PlayerDetail`, which passes it to `FormatStats`. `PlayerRatingHistory` has it already (`own`), as does `EveryChange` (`linkMatches`). `PlayerStanding` and `SeasonRecap` are always yours. `players-demo.ts`, `share-card.ts` (with the words `loadCardFonts` loads), `season-recap.ts` and `player-card.ts` take the words from `text.ts`.
- `features/matches/components/`: `player-matches.svelte`, `history-view.svelte` and `match-rating-change.svelte` pass `yours`. Their badge only ever shows for your own rows.
- `features/community/prediction-results.svelte` and `predictions.ts`: the label and explanation for the predictions. With the setting off they are the badge's own defaults. `rating-spread.svelte` and `match-charts.svelte` keep the default.
- `features/match-chance/copy.ts`: the note. The badges there keep the default, because the answer shows other players' ratings too.
- `features/simple-view/`: `simple-home.svelte` and `simple-help.svelte` use the own text, `simple-player-view.svelte` the default. `features/find-players/simple-find-player.svelte`: the default. All take the title from `DEMONSTRATION_LABEL`.
- `features/find-players/invite.svelte.ts` and `features/auth/components/profile-welcome.svelte`.
- Comments that say "Demonstration label" stay: they name the component and the field.
- `ui/demonstration-badge/testing.ts`, for the tests only: the two approved explanations in full, and what a section's label says.
- Tests, below. Docs: `app/AGENTS.md`, `site/AGENTS.md`, `app/README.md` (the label in every mode) and "Replacing a screenshot" in `plans/app-screenshots/plan.md`.

Not changed: `PILOT_NOTICE`, the mocks, the API types, the e2e specs, everything under `site/public/`, the policy pages.

## Order of work

1. `text.ts`, the badge and their tests.
2. Whose ratings: the players, matches and Simple parts, with their tests.
3. Community, Check your chance, the share cards, the player card and the recap, with their tests.
4. The invite and the welcome, with their tests.
5. The fit at 320px with 200% text.
6. Docs. Then the runs with the setting on (Proof), and what they showed goes into the docs.

## Risks

- **A new word shows too early.** Every new word depends on `PILOT_OPEN`, no existing test changes, and the build with it off is searched for the new words.
- **"Your" beside another player's rating.** The default is the version without "your", so a place that forgets to say whose it is can only be less personal, never wrong. The preview counts as another player's page.
- **The longer explanation doesn't fit.** The popover is capped at the room it has and scrolls. Bits UI puts the focus on the popover, so the arrow keys scroll it.
- **First download.** Home is close to its budget (226.7 of 228 KB). Measure it with the setting on too. Don't raise a limit.

## Decisions

- **The prediction results say "Test results".** The section shows how the engine's predictions did in a published test. They are not ratings, and their matches were not recorded in OPEN, so both "Pilot rating" and the sentence that every match helps would be false there. The label stays, because the backend marks the numbers and the section must keep exactly one.
- **The version without "your" is the default**, for the reason under Risks. It keeps the approved text's three points and its order.
- **Check your chance and Find even teams use the version without "your"**, because the answer lists the ratings of every player in the match.
- **The badge says "Pilot rating" in one form**, also over a list, so that it is one term everywhere. Only running text and the player card with two ratings use the plural, as today.
- **The one-line version in the issue is not used.** "Pilot rating. Your matches help build OPEN." is for a place with room for one line only. Every place with a label opens the full explanation or shows it, and the share texts are read by other people, whose matches those are not.
- **Get help asks "What is a pilot rating?"** "Why does my rating say Pilot rating?" says the word twice and asks less clearly.
- **The welcome drops the erasure notice with the setting on**, because it is false then. `PILOT_NOTICE` itself keeps its words: it also shows while signing up, the issue gives no new words for it, and what a new player is told about permanent matches is for the change that opens the pilot.
- **The e2e specs and the tests of today's words stay as they are.** They prove that the setting off changes nothing. The change that turns it on updates them.
- **The width cap is in the shared popover, not in the badge.** `InfoPopover` ("About these ratings" on Home) had the same fault without any new words: with 200% text at 320px it ended at 592px and the page scrolled 272px sideways. With the cap it ends at 304px and nothing scrolls sideways. `info-popover-large-text.svelte.test.ts` failed before the cap ("expected 592 to be less than or equal to 320").
- **"Your confirmed matches will count when official ratings launch" is a deliberate exception** to the rule that copy says "a match that counts", and so are the version without "your" and the invite's "Confirmed matches will count when official ratings launch." The issue gives these words, and they say what the pilot notice says (`PILOT.md` in the organization's `.github` repository): "your confirmed pilot matches will count". They are about which matches go into the official calculation, not about today's rating.
- **Component, folder, prop and field names keep "demonstration".** The issue keeps the API field, and the names follow it.

## Left for the pilot opening

- Turn `PILOT_OPEN` on, with its pin and the tests of the old words, and change `PILOT_NOTICE` (see "The pilot setting" in `app/AGENTS.md`).
- openpb.org: the copy, new app screenshots with their alt texts, and the site's design record (see `site/AGENTS.md`). Done on 2026-12-27, apart from the organizer screenshots (frontend#822).
- `openpickleball/.github`, the backend, the partner docs and the developer site, and the policy pages through #778.

## Proof

Tests with the setting on are in files of their own, with `vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }))`. They write the expected words out in full, never through the app's constants. The two explanations are written once, in `demonstration-badge/testing.ts`. Load heavy modules at the top of the file ("Tests on a busy machine" in `app/AGENTS.md`).

- Existing tests, unchanged: 1. A small test pins that with the setting off the own text equals the other one, and pins the predictions' label and text.
- The shared popover: `info-popover/info-popover-large-text.svelte.test.ts` checks `InfoPopover` at 320px with 200% text, and its width at the default size: 6.
- Badge on: label, names, popover text for `yours` and not, 320 x 568 with 200% text in both themes, a scroll with the keyboard to the end of the text: 4, 6, 7.
- Profile on: your own Home, another player, the preview, an owner not known yet; the same for Stats, Rating history and All changes: 3, 4.
- Recent matches, Your matches, Your rating, Where you stand, Season recap, on: 3, 4.
- Simple Home, a player's page, Find a player and Get help, on: 2, 4, 6.
- Community (spread and predictions), Check your chance and Find even teams, rankings and search, on: 2, 3, 4.
- Share cards, recap card, player card, on: the spec, the description, the share text, and the measured width of the label on the canvas against the room in front of openpb.org: 2, 8.
- Invite and welcome, on: 2.
- Live drive with `PUBLIC_API_MOCK=all`, setting off and then on by an edit that is not committed and is put back: each place in the table, both views, 320px with 200% text in both themes.
- With the setting on (not committed): `pnpm test` and `pnpm e2e` once each in full. Every failure must be a check of an old word. A `PUBLIC_API_MOCK=off` build passes `pnpm check:size`, and no script in it holds "demonstration" as shown text: 2, 9.

### What the runs with the setting on showed (2026-12-23)

- `pnpm test`: 71 of 10,754 tests failed, in 41 files. Each checks an old word, the pin, or the words before the pilot (frontend#912's three files and the two `*-before-pilot` files here).
- `pnpm e2e`: 41 of 1,272 tests failed, in 14 specs: community, even-teams, insights, invite-friend, large-text, match-chance, matches, player-card, players, rankings, record, season-recap, share-rating and simple-find-player. Each stopped at an old word. `large-text` stops at Players there, so the live drive checked the pages with a label for sideways scroll.
- The build passed `pnpm check:size` with Home at 227.0 of 228 KB and Sign in at 200.0 of 203 KB. No script in it shows "demonstration". `PILOT_NOTICE` is still in it, as decided.
- Live drive: each place in the table has its words, in both views. At 320 x 568 with 200% text, in both themes, the popover stayed on screen and could be read to its end by mouse, touch and keyboard, with no sideways scroll. Its smallest height there was 238px. The arrow keys scroll it in WebKit too.

Measured on `main` (fae450ce): `grep -rniE "pilot rating|test results" app/src app/e2e --include=*.ts --include=*.svelte` outside `api/` finds nothing, so no old text can be mistaken for a new one.
