# Plan: Lay out recent matches like a court (issue #564)

**Status:** done

Risk tier: Medium. One component and its tests, but it changes how an existing row looks and reads, and the layout at 320px and the screen reader order need a browser test and a live look, not only a unit test.

Domain skills: impeccable, not applicable because the maintainer already chose and approved the design on the issue (2026-12-13), so there is no direction to pick. frontend-design, not applicable for the same reason. chrome-devtools (live drive), invoke for the live look at 320px and from `lg`. No API, data, auth, payments or email skill applies: the change reads the same `Match` fields as today.

## Goal

A player can tell partners, opponents and the winner in each recent match at a glance, at 320px and from `lg`. `PlayerMatchRow` (Home, a player's profile with Show more, and an Event's matches) becomes the approved "scoreboard with a net".

## Acceptance criteria

1. A top line: the format and date (`matchSubtitle`, "Doubles · Sat 14 Nov") on the left, and Won or Lost on the right when the row has a result (as today: the profile's player played and the match has a winner).
2. The two teams stacked, each team's players on their own lines. The profile's player's team is always first. With `player` null, or a player in neither team, team A is first.
3. A dashed net line between the two teams, hidden from screen readers.
4. One column per game at the right, each team's score on its own row, with tabular figures. The columns line up between the two teams.
5. When the row shows Won or Lost, the winning team (names and scores) is bold and the other is muted. Won or Lost stays in words, so weight and color are never the only cue. With no result shown (no player, a player in neither team, or no winner), neither team is bold or muted.
6. A screen reader reads: format and date, result, the first team and its scores, then the second team and its scores. Names are joined by a hidden " and ", and scores by a hidden ", ", so a team's scores read as "11, 9, 11" and the link's accessible name reads in that order.
7. The row keeps what it shows today: the Event or the app that sent it (`MatchExtras`), the rating change on the player's own matches, and the status tags. Names stay plain text (no links). With `href`, the whole row is still the one link with the chevron; without it, still an `article`. The voided match's scores keep the line-through.
8. It fits a 320px phone with long names and five games, with no sideways scroll.
9. The organizer's list (`organizer`, `player` null) still shows no Won or Lost and no Event name.

## Files that change

- `app/src/lib/features/matches/components/player-match-row.svelte`: the new layout.
- `app/src/lib/features/matches/components/player-match-row.svelte.test.ts`: tests for the criteria above, replacing the ones on the old "With ... vs ..." line and the "7-11, 11-9, 4-11" score line.
- `app/e2e/matches.spec.ts` (Home's recent matches test, about line 146) and `app/e2e/players.spec.ts` (Oren's profile test, about line 300): use the new test ids instead of `feed-players` and `feed-score`.
- `app/src/lib/features/organizer/components/event-matches.svelte.test.ts`: its two row checks read the old "... vs ..." line and score line, so they read the row link's accessible name instead (team A first, then team B, with no result). Found by the gate.
- `app/src/lib/features/matches/index.ts`: the module's doc comment on `PlayerMatchRow`, which described the old order.
- `app/AGENTS.md`: a few sentences on the row's layout where the Home bullet describes `PlayerMatchRow`, and the Event's matches bullet, which named "First team" and "Second team" labels the row never showed.

## Order of work

1. Red tests in `player-match-row.svelte.test.ts` for criteria 1 to 9. New test ids: `feed-team` on each team block (in reading order), `feed-names` on its names, `feed-scores` on its scores, `feed-net` on the net line, `data-won="true|false"` on a team only when the row shows a result. Keep `feed-row`, `feed-result`, `feed-event`, `feed-app`, `feed-rating`.
2. Rewrite the row's `body` snippet:
   - Top line: `flex items-baseline justify-between gap-x-4 text-sm`, the subtitle in `text-muted`, the result as today.
   - Each team: a flex row, names in a `min-w-0` block (one `wrap-anywhere` line per player, hidden " and " between them), the scores in a `flex-none` row of fixed-width (Tailwind default, such as `w-6`) right-aligned `tabular-nums` cells. The cells are `aria-hidden`, and one hidden line before them reads the scores joined by ", " (see Decisions). Bold winner: `font-semibold text-secondary`; the other `text-muted`; no result: `text-secondary` for both.
   - Between the teams, a `border-t border-dashed border-line` div with `aria-hidden="true"`.
   - Keep `MatchExtras` and `MatchTags` after the teams. `MatchTags` drops its `mt-1`, because the row's `gap-2` already puts it one step (8px) below whatever comes before it.
   - Drop the helpers the row no longer needs (`partners`, `opponents`, `names`, `AND`, `rowPlayers` and `scoreLine` imports), and leave `format.ts` alone, since other rows still use those helpers.
   - Vertical spacing stays on the app's steps (`1` or `2` inside the row).
3. Update the two e2e tests to the new test ids, asserting the same facts (who played, the scores, Won or Lost).
4. Run the full gate and the live drive.

## Risks

- Columns that do not line up between the two teams if a cell's width depends on its digits. Fixed-width cells avoid it.
- A link's accessible name that runs names and numbers together. The hidden separators avoid it; a test reads the link's text.
- The e2e filter on Oren's profile picked the row by its score line. It must pick the same row by the new scores.
- Rows get taller. That is the approved trade-off; the drawn court was rejected for being tallest.

What I chose not to do: change the match page's scoreboard, `MatchRow` on Matches, or `format.ts`; add per-game bolding (the decision bolds the winning team).

## Proof

- Criteria 1, 2, 5, 6, 9: component tests reading the top line, the team order (`feed-team` nth 0 and 1) for each side and for `player` null, `data-won`, and the link's text in order.
- Criterion 3: the net element exists, is dashed and `aria-hidden`.
- Criterion 4: each team's `feed-scores` has one cell per game, and the cells of the two teams share their left edges.
- Criterion 7: the existing Event, app, rating, tags, link and article tests, kept.
- Criterion 8: the 320px test with five games and long names, kept.
- e2e: Home's recent matches and Oren's profile.
- Live drive: Home and a player's profile in the mock app at 320px and at 1280px, in both themes, and the link's accessible name read from the accessibility tree.
- Measured on `origin/main`: the "no points" assertion. `grep -n points app/src/lib/features/matches/components/player-match-row.svelte` finds nothing, and the existing test asserting no "points" passes on main (the baseline `pnpm test`: 663 files, 6679 tests passed).

## Steps

- [x] Red tests
- [x] New layout
- [x] e2e updated
- [x] Gate and live drive

## Decisions

- The design is the maintainer's choice on the issue (2026-12-13): the scoreboard with a net. Teams side by side and a drawn court were not chosen.
- Bold and muted only when the row shows Won or Lost, so weight is never the only cue. The organizer's list has no result, so it shows no winner by weight either.
- The scores are read from one hidden line ("11, 9, 11") and the drawn cells are `aria-hidden`, instead of a hidden ", " between cells. Each cell is a flex item, so it counts as a block when the accessible name is worked out, and a hidden separator (itself absolutely positioned, so a block too) read as "11 , 9". Found while making the reading order test pass.
