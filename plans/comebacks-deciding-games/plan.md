# Plan: Show comeback wins and the record in deciding games (issue #918)

**Status:** done

Risk tier: Medium. Low, raised for layout, theme, keyboard and a drawn picture that a unit test cannot fully exercise. It mostly adds. It only reads, and it changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string, without changing a string fixed below unless it is wrong (then edit this plan).
- dataviz: not applicable, because the two charts are the bar Close games already has.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the groups, bar, dialog and card already exist.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this is an autonomous run. Brad has not reviewed this plan or the wording. The choices under Decisions are open to Brad's review on the pull request.

Merge hold: none.

## Background

- `GET /api/v1/me/insights/summary` (`get_my_insights`) has two new parts since openpickleball/backend#797:
  - `comebacks`: `state`, `minimum` (5), `needed`, `won`, `matches_count`, `share`. `won` is the best of 3 or 5 matches your team won after losing game 1. `matches_count` is every best of 3 or 5 match in which your team lost game 1. `state` and `needed` go by `matches_count`. The rest are not always losses: a match can end with equal games won.
  - `deciding_games`: the same fields as `close_games`. Game 3 of a best of 3, or game 5 of a best of 5, when each team had won as many games before it.
  - `share` is null unless `state` is `ready`.
- The schema snapshot and the mock already have both (frontend#917). For the mock player Tamsin both are `sparse` in both formats: Doubles comebacks 2 of 3 and deciding games 2 won, 1 lost; Singles 1 of 2, and 3 won, 0 lost.
- Production does not send either part yet, and a backend deploy builds the app from this repository's `main`, so the app can meet a backend without them.
- "How you play" (`how-you-play.svelte`) shows a `ChartGroup` per question. `close-games.svelte` is a two-part bar with a share button in its title row. Share cards are `ShareCard`s from `share-card.ts` in `ShareCardDialog`.
- `services.ts` is in the first download of both Home (226.9 of 228 KB) and Sign in. `fetchMyInsights` is in it. `share-card.ts` is in neither.

## Decisions

- **Two groups, Comebacks then Deciding games, right after Close games** and before Points won, in the picked format, from the read the section already makes.
- **A part the backend does not send leaves its group out**, with no word about it, and everything else in the section works as before. So `comebacks` and `decidingGames` are optional on `InsightsSummary`. This also keeps the made-up summaries in other tests valid.
- **One bar for the three groups.** The bar in `close-games.svelte` moves to `two-part-bar.svelte`, and Close games looks and reads exactly as before.
- **The rest of the comebacks is never called lost**, not in the bar, the table, the card or a name. Its bar says "Won 4" at the left end and "5 in all" at the right end.
- **Words**, with the numbers as sent. `{Format}` is Doubles or Singles.

  | | Comebacks | Deciding games |
  | --- | --- | --- |
  | Ready | You won 4 of 5 matches where you lost game 1 (80.0%). | You won 3 of 5 deciding games (60.0%). |
  | Sparse | You have won 2 of 3 matches where you lost game 1. | You have played 3 deciding games and won 2. |
  | Sparse, next | Your record shows here after 2 more. | Your record shows here after 2 more. |
  | Empty | So far, you have no best of 3 or best of 5 {Format} matches where you lost game 1. | You have no deciding {Format} games yet. |
  | Empty, next | Your record shows here after 5 of them. | Your record shows here after 5 deciding games. |
  | Note, in every state | A comeback is a best of 3 or best of 5 match you won after losing game 1. Best of 1 matches don't count here. | A deciding game is game 3 in a best of 3, or game 5 in a best of 5, when the games were level before it. Best of 1 matches don't have one. |
  | Table caption | {Format} matches where you lost game 1 | Deciding games in your {Format} matches |
  | Table | Result, Matches: Won 4, In all 5 | Result, Games: Won 3, Lost 2 |

  One of each is singular ("1 match", "1 deciding game"). None won in a sparse part reads "won 0 of 3 matches" and "won none". 5 and 2 are `minimum` or `needed` as sent, never written in the code. The empty texts are true for a player with only best of 1 matches (one who lost such a match included) and for one who never lost game 1. No text tells a player to lose game 1.
- **Share cards**, by the rules of the close games card: offered when the backend's `state` is `ready`, also with none won, only with a `sharer` (from 18, on your own Insights). No count is compared with a minimum in the app.

  | | Comebacks | Deciding games |
  | --- | --- | --- |
  | Button and dialog | Share your comebacks | Share your deciding games |
  | Kicker | {Format} | {Format} |
  | Figure | 4 of 5 | 3 of 5 |
  | Caption | best of 3 or 5 matches won after losing game 1 | deciding games won |
  | Share text | After losing game 1 in a best of 3 or 5, I won 4 of 5 {Format} matches on OPEN. | I won 3 of 5 deciding games in my {Format} matches on OPEN. |
  | File | open-doubles-comebacks.png | open-doubles-deciding-games.png |
  | Button test id | share-comebacks | share-deciding-games |

  The comebacks card names best of 3 and 5 because it leaves the app without the group's note. Without them, the card is false for a player who also lost a best of 1 match.

- **The pattern for the next card** (frontend#919 follows it): a function in `share-card.ts` that returns a `ShareCard`, and a `ShareCardDialog` in the `action` of the part's own `ChartGroup`.
- **`fetchMyInsights` moves out of `services.ts`** to its own `fetch-my-insights.ts`, with `toWonAndLost`, so the new mapping adds nothing to what Home and Sign in download first. The size limits don't change.
- **No praise, blame or "clutch"**, and no Demonstration label, because neither part is a rating.
- **Privacy Policy:** the data wording is already collected on frontend#778, and the published policy already covers pictures of a player's other stats. Nothing is stored in the browser.

## Acceptance criteria

1. Your own Insights shows comeback wins out of the matches where game 1 was lost, and deciding games won and lost, in the picked format, as sent.
2. One sentence says what each number counts, in every state.
3. A player with only best of 1 matches sees why there is nothing yet, in text that is also true for a player who never lost game 1.
4. Nothing labels `matches_count - won` as lost.
5. Loading, empty, sparse, full and error each have a component test.
6. An answer without one or both parts, or with null for one, shows the rest of the section with no error and no empty group.
7. Each ready part offers its share card, with the words above. No card below ready, without a sharer, before 18, in the preview or on another player's page. A card names nobody but the player, and only when they turn it on.
8. Works in both themes at 320, 375 and 1280px, at 320 and 390px with 200% text, by keyboard, and with a screen reader's names and roles. axe finds nothing.
9. Close games and its card are unchanged.
10. Home's and Sign in's first downloads do not grow, and the budget is unchanged.
11. `app/AGENTS.md` describes the two groups and the cards. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/features/players/types.ts`: `Comebacks`, and the two optional parts of `InsightsSummary`.
- New `src/lib/features/players/fetch-my-insights.ts`. `services.ts` loses `fetchMyInsights`. The imports in `insights-summary.svelte.ts`, `player-card-dialog.svelte` and `insights-summary-services.test.ts` follow.
- `src/lib/features/players/how-you-play.ts`: the words above. Tests in `how-you-play.test.ts`.
- New `two-part-bar.svelte`, `comebacks.svelte`, `deciding-games.svelte` in the same folder. `close-games.svelte` and `how-you-play.svelte` use them.
- `src/lib/features/players/share-card.ts`: `comebacksCard`, `decidingGamesCard`. Tests in `share-card.test.ts` and `share-card-dialog.svelte.test.ts` (the drawn picture too: up to three-digit counts with a long name, with the comebacks caption on two lines).
- New `how-you-play-comebacks.svelte.test.ts`: the states and a missing part. `how-you-play-share.svelte.test.ts`: the two buttons.
- `src/lib/features/players/index.ts`: the header comment.
- `src/lib/ui/chart/chart-group.svelte`: one class, so a title beside its share button never widens the group. At 320px with 200% text, "Comebacks" did, by 1px of sideways scroll.
- `src/lib/features/players/share-card-dialog.svelte`: one class, so "Share your comebacks" stays clear of Close at 320px with 200% text. Test in the new `share-card-dialog-title.svelte.test.ts`.
- New `e2e/three-game-matches.ts`: the made-up matches that make both parts ready.
- `e2e/insights.spec.ts` and `e2e/share-stats.spec.ts`: see Proof. `e2e/large-text.spec.ts`: wait for the two groups.
- `AGENTS.md`: the Share card and Insights bullets, a few sentences each.
- This plan.

## Order of work

1. Move `fetchMyInsights`, then map the two parts, test first.
2. The words, test first.
3. The shared bar (no visible change), then the two groups, state by state.
4. The cards, then the buttons.
5. e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- `services.ts` and `share-card.ts` are shared. Measure `pnpm check:size` before and after.
- The generated type says both parts are always there, so lint or a later cleanup can call the check for a missing part needless. A comment says why it is there, and a test sends an answer without them.
- "Won" and "Lost" labels now show in more groups, so an existing locator can become ambiguous. Narrow a locator without changing what it checks.
- The long bar label and the card's caption at 320px and 200% text.
- frontend#801 runs at the same time. Keep edits to shared files small, and leave the Community page alone.

## Proof

- Criteria 1 to 4: unit tests of the words, and component tests that read the group's whole text.
- Criteria 5, 6: component tests. The service test sends an answer without the parts, and one with null.
- Criterion 7: unit, component and e2e tests. The e2e makes both parts ready with `window.__openMock.edit`, on made-up matches, since the mock's own are sparse.
- Criterion 8: e2e at the three widths in both themes with axe and the keyboard, and the large text spec, with both parts ready in at least one large text check.
- Criterion 9: the existing tests keep what they expect of Close games and its card. Two files changed around that. `share-stats.spec.ts` loops over two sets of cards, and its tests for no card start from four cards, not two. The helpers in `how-you-play-share.svelte.test.ts` can make the two new parts, and they reset the text size.
- Criterion 10: `pnpm check:size` on `origin/main` (8d2d0ea6): Home 226.9 KB, Sign in 199.9 KB.
- Live drive on the mock dev server: empty, sparse, ready, an answer without the parts, and a failure with Try again, at 320, 375 and 1280px in both themes and at 200% text, by keyboard, with each saved PNG opened and looked at.
- Measured on `origin/main` (8d2d0ea6): `grep -rniE "comeback|deciding game" app/src/lib/features app/src/routes` finds only two helper names in tests of other features (`sendThenComeBack`, `comeBack`), so no player-facing text there has these words, and each "absent" test sits beside a "present" one that differs in one condition.
