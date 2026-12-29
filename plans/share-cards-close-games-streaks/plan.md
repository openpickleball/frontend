# Plan: Add share cards for close games and streaks (issue #805)

**Status:** done

Risk tier: Medium. Low, raised for a dialog and a drawn picture that a unit test cannot fully exercise. It mostly adds: the rating card's words, picture and rules stay as they are. No auth, stored data or request to the backend changes.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- dataviz: not applicable, because the card is one number and one line, not a chart.
- frontend-design, impeccable: not applicable, because the card reuses the rating card's design.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request.

Merge hold: met. The pull request waited for frontend#846 (#788) and frontend#847 (#789), and both have merged.

Branch: cut from `issue-789-show-streaks-variety-and-format-split` (`d9fdbfc3`). That branch is on `main` now, so `main` is merged in (never a rebase) and the pull request goes to `main`, not stacked. "The diff" is the diff against `origin/main`.

## Background

- The rating card (frontend#797) is `share-card.ts` (words, colors, drawing, the age rule) and `share-rating-dialog.svelte` (button, preview, name switch, Share, Save picture), both in `app/src/lib/features/players/`. `app/AGENTS.md` ("Share card") has its rules. Home passes it through `ratingAction`, only when `canShareCard(myCode.birthYear, myCode.birthMonth)`.
- "How you play" (`how-you-play.svelte`) on your own Insights holds `close-games.svelte` and `streaks.svelte`, each a `ChartGroup`. The numbers are `InsightsSummary.closeGames` (`won`, `lost`, `state`) and `.streaks` (`bestWin`, `state`).
- The backend's Insights plan (`docs/insights/03-proposal.md`, "Share cards") gives these cards "one number and one line", and its wireframe is OPEN, "9 of 14", "close games won", openpb.org.
- Privacy Policy version 26 covers these cards while they work as the rating card does: drawn on the device, not sent to OPEN, the name only when turned on, never the OPEN Code or another player, only from 18.

## Decisions

- **One dialog for every card.** The dialog's body moves to a new `share-card-dialog.svelte`, which takes a `ShareCard` (below), the player's `name` and a `testid` for the button. `ShareRatingDialog` stays, with the same props and the same words, as a thin wrapper that builds the rating's card. So the preview and the steps are the same by construction, and the rating card's own tests pass unchanged.
- **`ShareCard`** in `share-card.ts`: `{ title, fileName, text, spec: (name: string | null) => CardSpec }`. `title` names both the button and the dialog. `CardSpec` becomes `RatingCardSpec | StatCardSpec`. `RatingCardSpec` is today's `CardSpec`, field for field.
- **`StatCardSpec`**: `name`, `kicker`, `figure`, `caption`, `footer`, `host`, `description`. The picture has the same mark, name line, kicker, big figure, rule, footer and host in the same places and type as the rating card, with `caption` where the ring and level are. It has no ring, no level and no pill. The figure starts at the rating's 270px and shrinks to fit between the side margins, so "123 of 456" is never cut.
- **No Demonstration label.** These are counts from matches, not ratings, as in the section itself.
- **Words** (`{Format}` is Doubles or Singles, the picked format):

  | | Close games | Streak |
  | --- | --- | --- |
  | Button and dialog | Share your close games | Share your best run |
  | Kicker (drawn in capitals) | {Format} | Best {Format} run |
  | Figure | 5 of 8 | 4 |
  | Caption | close games won | wins in a row |
  | Description | {Name. }Doubles. 5 of 8 close games won. openpb.org | {Name. }Best Doubles run. 4 wins in a row. openpb.org |
  | Share text | I won 5 of 8 close games in my Doubles matches on OPEN. | My best Doubles run on OPEN is 4 wins in a row. |
  | File | open-doubles-close-games.png | open-doubles-best-run.png |

  "Run" is the section's own word ("Your best run is"). No praise and no "clutch".
- **When each is offered.** Close games: the backend's `state` is `ready`, which is its 5 close games. So the app counts nothing there. Streak: `bestWin` is 3 or more. The API's `state` for streaks counts matches, not the run, so this one compares a count here: `STREAK_CARD_MINIMUM = 3`, from the issue, with a comment. The best run is used, not the latest one, because a latest run of wins is never longer than the best, and a run of losses has no card.
- **Close games with none won** still has its button: the issue asks for 5 close games and nothing more, and the player chooses.
- **From 18, on your own page only.** The Insights route passes `HowYouPlay` a `sharer` (`{ name: string | null }`) only when `canShareCard` says so, and `HowYouPlay` is only on your own view. Without `sharer` there is no button. An unknown birth means none.
- **`ChartGroup` gets an optional `action` snippet**, at the right end of its title row, in every state (the group decides when to pass it). The title takes the space left and wraps. The button is the rating tile's 44px ghost icon button. A negative vertical margin keeps the title row the height it has without a button, so the group's spacing does not change.
- **A picture that is out of date is never shared or saved.** Today, after the name switch moves, Share and Save picture still hold the picture before the change until the new one is encoded. So a quick press after turning the name off could share the name. The dialog now drops the old picture as soon as its words change, and both buttons wait (`aria-disabled`) for the new one. This is a small fix in code this change moves, and it also covers the rating card.
- **The stale picture's test waits up to 10 seconds, not 1.** Brad approved this on 2026-12-22 (a comment on the issue records it), and only this: each `expect.poll` in the frozen `share-stale-picture.svelte.test.ts` gets `{ timeout: 10_000 }`. On a busy machine the browser took from 1 to 6.7 seconds to encode a picture the app had already asked for, so the test could fail in its setup, before its check. App code can't change that. What it checks stays the same, and it is frozen again. Vitest's own limit for a browser test is 15 seconds and is left as it is, so one wait can take its full 10 seconds, but not two in the same test. Since 2026-12-28 the longer wait is gone (frontend#1006, `1006-share-picture-test.md`): the test answers with a ready blob, so nothing in it waits for the browser to encode, and each wait is Vitest's usual one again.
- **The dialog fits a phone at 200% text.** The live drive found its content cut off at the right edge, by 75px at 320px wide, on the rating card's dialog as well. Its column can now shrink and its buttons wrap. At normal text size no measurement of it changes.
- **Nothing is saved in the browser**, no new origin, no new storage name. The policy pages don't change.

## Acceptance criteria

1. On your own Insights, Close games has "Share your close games" when its state is `ready`, and Streaks has "Share your best run" when the best run is 3 wins or more. Neither shows below that.
2. Each opens the rating card's dialog: the exact picture, "Show my name" off at each opening, Share only where the browser can share a file, Save picture, the same notes.
3. The words are those in the table, with the numbers as the API sent them, in the picked format.
4. The picture and everything shared with it never hold a player code, another player's name, or the player's own name while the switch is off. The link is `https://openpb.org`.
5. No button before 18, with an unknown birth, in the preview, or on another player's page.
6. Nothing is sent before Share is pressed.
7. After the name switch moves, neither Share nor Save picture can use the earlier picture.
8. The rating card's words, picture and steps are unchanged. Its existing tests pass unedited, and its picture has the same pixels as before.
9. Works in both themes at 320, 375 and 1280px, by keyboard (open, switch, close, focus back on the button) and with a screen reader's names and roles. axe finds nothing. No sideways scroll at 320 and 390px with 200% text.
10. The picture's text is never cut or overlapping, up to three-digit counts and with a long name.
11. `app/AGENTS.md` describes the cards, `ChartGroup`'s `action` and the exception for the streak minimum.
12. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/features/players/share-card.ts`: `RatingCardSpec`, `StatCardSpec`, `CardSpec`, `ShareCard`, `ratingCard(rating)`, `closeGamesCard(part, format)`, `bestRunCard(part, format)` (null below 3), `STREAK_CARD_MINIMUM`, and `drawCard` for both kinds. Tests in `share-card.test.ts` (additions only).
- New `src/lib/features/players/share-card-dialog.svelte`: the dialog. `share-rating-dialog.svelte`: the wrapper.
- New `src/lib/features/players/share-stale-picture.svelte.test.ts`: the stale picture, in its own file because it is frozen.
- New `src/lib/features/players/share-card-dialog.svelte.test.ts`: the stat cards in the dialog and drawn.
- `src/lib/features/players/types.ts`: `Sharer`, the `{ name }` that `sharer` holds.
- `src/lib/ui/chart/chart-group.svelte`, its fixture and test: `action`.
- `src/lib/features/players/close-games.svelte`, `streaks.svelte`, `how-you-play.svelte`: `sharer`, and the buttons. New `how-you-play-share.svelte.test.ts`.
- `src/routes/players/[code]/insights/+page.svelte`: passes `sharer`.
- `src/lib/features/players/index.ts`: the header comment, if it lists the parts.
- `e2e/insights.spec.ts`: Tab reaches the Streaks share button before the marks.
- New `e2e/share-stats.spec.ts`. `e2e/large-text.spec.ts` already covers Insights: add a check that the two buttons are on the page there.
- `AGENTS.md`: the Share card, Insights and Charts bullets.
- This plan.

## Order of work

1. Save the rating card's picture from the base (data URL, both themes, name on and off) to compare with later.
2. The stale picture: write its test against `ShareRatingDialog` as it is (hold back `canvas.toBlob`, move the switch, press Save picture, and nothing is saved), see it fail, freeze it, commit it red. Run `pnpm check` on it before it is frozen.
3. Move the dialog to `share-card-dialog.svelte`, with the fix.
4. The stat cards' words, then their drawing, test first.
5. `ChartGroup`'s `action`, then the two buttons, then the route.
6. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- `drawCard` is shared, so a change for the stat card can move the rating card's picture. Step 1 is the check.
- Two dialogs on one page share the ids inside (`share-name`). Only an open dialog renders its content, so there is one at a time. Keep it so.
- A new button in "How you play" can make an existing locator ambiguous, or change the title row's height and so the existing layout tests. Run the whole suite.
- The button's 44px must not cover the marks or links around it.
- frontend#842 changes the same page and the same `AGENTS.md` bullets. Both sides are additions.
- `reliability-copy.test.ts` scans every file that mentions reliability for banned words, comments included.

## Proof

- Criteria 1, 5: component tests of `HowYouPlay` with and without `sharer`, close games `sparse` and `ready`, best run 2 and 3, and a latest run of 3 losses with a best run of 2. e2e for the preview, another player's page and an under 18 player (edit the mock player's birth).
- Criteria 2, 4, 6: e2e with and without a share sheet, as `e2e/share-rating.spec.ts` does, for both cards.
- Criterion 3: unit tests, Singles and Doubles.
- Criterion 7: the frozen test. On `origin/main` (`01f4d8d9`), with only this file added, both cases fail on the check itself: `AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times` (line 99). On this branch it passed in 10 of 10 runs of `pnpm vitest run how-you-play chart share` with 48 busy loops on 24 cores. With the 1 second wait it had failed in 3 of 8 such runs.
- Criterion 8: the unedited tests, and the compared data URLs.
- Criterion 9: e2e at the three widths in both themes with axe and the keyboard, and the large text spec.
- Criterion 10: a drawn "123 of 456" with a long name, checked by its painted pixels staying inside the side margins, and by eye in the live drive.
- Live drive on the mock dev server: both cards, both themes, 320, 375 and 1280px, 200% text, keyboard, Singles and Doubles, and a saved PNG of each opened and looked at.
- Measured on `d9fdbfc3`: `grep -rn "Share your close games\|Share your best run" app/src app/e2e` finds nothing, so each "absent" test sits beside a "present" one that differs in one condition. `share-rating-dialog.svelte` keeps `blob` when `spec` changes and clears it only on close, read in its two effects. The red test in step 2 proves that a press can use it.
