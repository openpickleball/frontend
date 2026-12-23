# Plan: Let players share a player card (issue #922)

**Status:** done

Risk tier: High. Low, raised for a dialog and a drawn picture that unit tests cannot fully exercise, for two async loads beside the drawing, and for more than a few files. No auth, stored data or API contract changes. The main risk is a picture that shows something the player turned off.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the issue and its mockup give the design.
- dataviz: not applicable, because the card is figures and labels, not a chart.
- superpowers:subagent-driven-development: not applicable, because there are five tasks.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, because nothing outside `app/` and `plans/` changes.

Approval: Brad approved plans at every tier in advance for this run (2026-12-23). The Privacy Policy wording (version 28) is published on openpb.org and takes effect on January 9, 2027.

**Frozen test changed with approval.** Brad approved it on 2026-12-23. In `app/src/lib/features/players/player-card-account.svelte.test.ts` the expected string on line 66 became "Your stats didn't load. You can share the card without them." Reason: `toHaveTextContent` compares the whole text, so the shorter string was red with the right behavior, and another test already expects the full message. Only that string changed, and Prettier put its statement on three lines. The test is frozen again. The runs are under Proof.

**Merge and release.** Brad decided on 2026-12-23 that this merges when green. He times the app release, because version 28 of the policy takes effect on January 9, 2027.

## Background

- `share-card.ts` (words, colors, drawing) and `share-card-dialog.svelte` (the one dialog for every share card) are in `app/src/lib/features/players/`. `app/AGENTS.md` ("Share card") has their rules.
- `share-profile.svelte` is the pattern for a button on Home whose dialog loads after the page. Home may download 228 KB and is at 225.9 KB.
- Privacy Policy, "Sharing a picture of your ratings and stats", second paragraph: the ratings, how reliable each is and that they are demonstration ratings always show. The name, the profile picture or initials and the main stats show unless turned off. City and region show only when turned on. Never the OPEN Code or another player. Drawn on the device, not sent to OPEN, from 18.

## Decisions

### The button

- An outline button "Share your player card" (Share icon, `size="sm"`, as Share profile) under the rating tiles in "Current ratings", inside the section's `gap-4` grid. The card is made of those ratings, and there it pushes nothing above the ratings down.
- `RatingsCard` gets an optional `foot?: Snippet<[Rating[]]>`, drawn after the tiles only when there is a Doubles or Singles rating, and given those ratings, Doubles first. `PlayerProfile` passes it through as `ratingsFoot`. Only Home gives one, and only while `canShareCard(myCode.birthYear, myCode.birthMonth)`. So it is never on another player's page, the preview or Simple Home.
- The button is in the page from the start of the section, and the dialog's code loads after the page, as `ShareProfile` does. A press waits for it and gets a try of its own, and a failure is a toast. The shared part of `ShareProfile` moves to one internal component (`late-dialog-button.svelte`) that both use, so Home downloads that logic once. `ShareProfile`'s behavior and words do not change.

### The dialog

- `ShareCardDialog` stays the only dialog. It gains, all optional: a bindable `open`, `onCloseAutoFocus`, a `controls` snippet (where the name switch is), and a `note` for the last line (`share`, said where the browser can share, and `more`, always said). `testid` becomes optional: without it there is no trigger, and the caller opens the dialog. Existing callers pass what they pass today and get the same markup.
- `ShareCard.spec` may also return a `PaintedSpec`: `{ description: string; paint(ctx, colors): void }`. The dialog calls `paint` when there is one and `drawCard` otherwise. So the drawing code of the player card is in its own file, and Insights does not download it.
- The dialog already drops the earlier picture when the spec changes, and both buttons wait for the new one. Every switch, and the picture or the stats arriving, changes the spec, so the same rule holds here.
- `player-card-dialog.svelte` wraps it. It holds the four switches and the loads, and passes `name={null}` so the dialog's own name switch does not show.
- Switches, in this order: "Show my picture", "Show my name", "Show my city and region", "Show my stats". On, on, off, on at every opening. Nothing is saved.
- A switch shows only when there is something to turn off. Picture: the player has one and it did not fail to load. Name: there is a display name. Place: a city or a region. Stats: they are loaded and hold at least one row.
- **Stats** load at every opening, for the code Home shows, through `PlayerStatsView` (`GET players/{code}/stats`) and `fetchMyInsights` for each format on the card. While they load, their row says "Loading your stats…" (a status) and the card shows without them and can be shared. If any of the reads fails, the row says "Your stats didn't load. You can share the card without them." with Try again, and the card has no stats. All or nothing keeps the card honest: no half-filled table that looks like a zero. Try again leaves the page when pressed, so focus goes to the row that replaces it, and to the switch if it comes while focus is still there. A 404 of the stats, or no counted match, leaves the row out, also when a best run failed: the stats answer decides first, though the reads start together.
- **Whose stats**: `GET me/insights/summary` answers for whoever the cookie signs in and names no player, and another tab can change that. So once the reads have answered, the dialog asks `stillSameAccount()` (`watchSameAccount`). For another account, or nobody, it keeps no stats and leaves the row out. When the backend can't say, it is the same failure as a read's.
- An answer that lands after the dialog closed, or for an earlier opening or player, is dropped.
- **Picture**: `myCode.picture.large` through an `Image`, decoded before it is drawn. It is same-origin, so the canvas can still be saved. Until it is here, the initials show. If it fails, they stay and the switch goes. If that switch had focus, focus goes to the next switch.
- The last line. Where the browser can share: "Nothing leaves this device until you tap Share. The post links to openpb.org and never shows your OPEN Code. Once you share a card, you can't take it back." Where it can't: today's sentence, then "Once you share a card, you can't take it back." The other cards' line says that nothing identifies the account, which is not true of a card with a name and a picture.

### The card's words

- `player-card.ts` has the pure spec and the painter. The input is the ratings, the stats per format, and each switch's result. What is off never reaches the spec.
- Per format: Matches (`matchesPlayed`), Won-Lost (`wins-losses`), Points won (`pointsWonPercentage` as a whole percent, as in the mockup, where Stats shows one decimal), Best run (`streaks.bestWin`). Best run is left out when it is 0 or longer than the wins shown. It shows from 1, whatever `streaks.state` says, on purpose. A null percentage is left out. A row that no format has is left out. In a row that one format lacks, its place is empty.
- A format with a rating and no stats entry shows its rating alone.
- "Demonstration rating" with one format, "Demonstration ratings" with two. Always, as on the other cards.
- File: `open-player-card.png`. Share text: "My player card on OPEN. The rating is a demonstration rating." with one format, "My player card on OPEN. The ratings are demonstration ratings." with two. Link: `https://openpb.org`.
- The description says what the picture shows, in its order: "Profile picture" when it shows, the name, the place, then for each format "Doubles rating 3.62. Reliability: Reliable. 48 matches, 29 won, 19 lost, 53% of points won, best run 6 wins", then the Demonstration words and openpb.org. Counts of one are singular.

### The drawing

The mockup is the design ("Horizon", the top row of the maintainer's sheet). Sizes are canvas pixels.

- Page color, then the ball: circle (540, 1190) r 960. Light: radial gradient centered (640, 1310) r 1130, `#bad446` at 0.7 to `#d3e874` at 1. Dark: centered (640, 1380) r 1180, `#050505` at .66, `#1d1d1d` at .73, `#8b8b8b` at .82, `#d2d2d2` at .93, `#e8e8e8` at 1.
- Holes, `#5d7010` light and `#000` dark: ellipses at (150, 425) and (930, 425), 112 by 50, turned -27 and 27 degrees, and a circle at (540, 412) r 150.
- Picture: circle (540, 418) r 140, filled to cover. Or the initials at 106px 600 on `surface`. Or, with no name and no picture, the OPEN mark there, about 150px.
- The mark at (64, 60), 84px, and OPEN in Krona One 46 at (168, 120).
- Name centered under the picture (baseline 672), 600, up to 84px and as large as fits 920. When it would be under 48px it goes on two lines (baselines 616 and 674), 34px to 56px. A text that doesn't fit its two lines at 34px is cut with an ellipsis: about 100 letters, or one very long word. The same holds for a very long place. Place at baseline 728, 40px, muted (`#2f3512` on green), down to 34, then two lines 42px apart. With no name, the place is at 690, the middle of the room for both. The name and place stay between the picture and the ratings, whatever shows.
- Ratings: columns at x 300 and 780, or one at 540. Format 42px 600 at 826, figure Krona One 122 at 948 (smaller if it does not fit its column), ring 44px and level 38px 600 at 1006, the pair centered by its measured width.
- Stats: rows 54px apart from baseline 1082, values 42px 600. Two formats: labels 36px centered at 540, values centered at 210 and 870. One: labels end at 510 and values start at 570.
- With no stats, the ratings move down to the middle of the free space.
- Foot at baseline 1310: the Demonstration words 34px 600 from 64, openpb.org Krona One 34 to 1016.
- The ring on green is drawn in the text color, and its empty parts in `#8fa62f`. On the dark ball it has the usual colors, with `#4a4a4a` for the empty parts. `drawRing` takes these colors instead of a second ring.
- No text under 34px. The fonts load for the card's own words, so a name with accents gets its face.
- The theme is the one on screen when the picture is drawn. The painter learns it with a probe, as `readCardColors` does.
- The ball's colors are constants in `player-card.ts`. They are paint in a picture, not interface colors, so they are not tokens.

### Not done

No change to the policy pages (frontend#778 collects the change of tense), Simple view, or the other cards' look.

## Acceptance criteria

1. The dialog shows the exact picture before sharing, and nothing leaves the device until the player presses Share.
2. The picture, its file name, the share text and the link never hold an OPEN Code or another player's name.
3. Anything switched off is not in the picture, its description or the share text. After a switch moves, the earlier picture can't be shared or saved.
4. Every rating has its reliability level, and the card always has the Demonstration label.
5. No button before 18, with an unknown birth month and year, with no rating, in the preview, or on another player's page.
6. A long name, one format, two formats, no picture, no place, and three-digit counts all fit with no text cut off or overlapping.
7. Loading and error states each have a test.
8. Works in both themes, at 320, 375 and 1280 pixels, at 200% text, by keyboard, and with a screen reader.
9. The other share cards look and work as before: their tests pass unedited, and their pictures have the same pixels.
10. `pnpm check:size` passes with the limits unchanged.
11. Picture, name and stats start on and place starts off at every opening, and a switch shows only when there is something to turn off.
12. Picture off: the initials. Name off as well: the OPEN mark. A picture that fails: the initials.
13. Best run is left out when it is longer than the wins shown.
14. `app/AGENTS.md` ("Share card") describes the card.

## Files that change

Under `app/` unless noted.

- New in `src/lib/features/players/`: `player-card.ts`, `player-card-dialog.svelte`, `share-player-card.svelte` (the button), `late-dialog-button.svelte`, and their tests, with `player-card-testing.ts`.
- Changed there: `share-card.ts` (`PaintedSpec`, `drawRing` colors, exports the painter needs, fonts for given words), `share-card-dialog.svelte`, `share-profile.svelte`, `ratings-card.svelte`, `player-profile.svelte`, `index.ts`.
- `src/routes/+page.svelte`.
- New `e2e/player-card.spec.ts`. `e2e/large-text.spec.ts`: the dialog at 200% text.
- `AGENTS.md`, and this plan.

## Order of work

1. Save the other cards' pictures from the base (rating, close games, best run, recap, both themes) to compare with later.
2. The spec in `player-card.ts`, test first.
3. The painter, test first, then compared by eye with the mockup.
4. The dialog's new options and `player-card-dialog.svelte`, test first.
5. The button, Home, e2e, `AGENTS.md`, the gate and the live drive.

## Risks

- A switched-off item left in the picture, the description or a shared file. The spec never holds it, and tests check the pixels as well as the words.
- The shared dialog and `drawRing` serve the other cards. Step 1 is the check.
- Home's budget has 2.1 KB left.
- `reliability-copy.test.ts` scans every file that mentions reliability for banned words, comments included.
- Two dialogs share ids inside. Only an open one renders its content. Keep it so, and give the new switches ids of their own.
- An effect that writes what it reads could redraw forever. The spec is derived from plain values.

## Proof

- 1, 2, 3: component tests with a share sheet that records what it gets, for each switch, plus a held-back `canvas.toBlob` after a switch moves. Pixel tests: the name's band has no text color with the name off, the picture's color is gone with the picture off, and the stats' band is empty with the stats off. e2e that no request but a GET is made before Share.
- 4, 12, 13: unit tests of the spec, and pixel tests of what is in the hole.
- 5: component tests of `RatingsCard` with and without a rating, and e2e for the preview, another player, an under 18 player and an unknown birth. Each "absent" check sits beside a "present" one that differs in one condition.
- 6: pixel tests that text stays inside the margins and rows and columns don't touch, for one and two formats, a 60 letter name, a long place, and 188-176 records.
- 7, 11: component tests with stats held back, failed and retried, a failed picture, and a second opening.
- 8: e2e at the three widths in both themes with axe and the keyboard, and the large text spec.
- 9: the unedited tests, and the compared pictures of step 1.
- 10: `pnpm check:size`.
- Live drive: both themes, the three widths, 200% text, keyboard, a saved PNG of each case opened and looked at beside the mockup, a failed stats read, a failed picture, a slow stats read, and a dialog closed while loading.
- Measured on `b766492c`: `grep -rni "player card" app/src app/e2e` finds nothing, and Home is 225.9 KB of 228.
- The corrected frozen test, `player-card-account.svelte.test.ts`, still catches its defect:
  - At `898b3a5d`, before the fix, with only the corrected test applied: "Tests 4 failed (4)". The stats switch (`player-card-stats`) shows for another account, no error row shows (`Cannot find element with locator: ... getByRole('alert')`), and in the last two the account is never asked about (`expected +0 to be 1`).
  - On this branch: "Tests 4 passed (4)".
