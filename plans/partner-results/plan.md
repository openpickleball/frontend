# Plan: Show partner results compared with what was expected (issue #800)

**Status:** done

Risk tier: Medium. Low, raised once because layout at large text, theme and keyboard behavior need a real browser. It only reads, and changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on the new strings, without changing a string fixed below unless it is wrong (then edit this plan).
- dataviz: not applicable, there is no chart (see Decisions).
- context7: only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, the rows and states already exist.
- Django, allauth, Celery, ninja, Expo, React, payment and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/players/{code}/stats/partners`, which the Partners page already reads, has `versus_expected` on each partner in the player's own answer (openpickleball/backend#850, on backend `main`, in no release yet). `average_difference` is a share of the points (0.03 is 3 points in every 100), null under `minimum` (5). `needed` is how many more matches it takes. `matches_compared` plus `matches_left_out` is `matches_played`.
- No key: another player's list, the preview (`view_as=signed_in`), or a backend from before the release. Null: the merged "Deleted player" or "Inactive player" item.
- The backend sorts by matches played, then wins, then OPEN Code, whatever the values.
- The app's schema snapshot does not have the field yet.
- #798 (PR #975) has the same idea per match. Its `performance.ts` words a difference as "points in every 100", and its fixtures have `expectedShare`. This work builds on that branch.

## Decisions

- **Values as text on the rows, no bar chart.** Bars below zero beside names would be the worst partner list that the issue rules out. The Insights plan's "bars around zero" is left out for that reason.
- **Best first, with no worst.** Partners whose average is above zero once rounded come first, highest first, at most 3, in a group "Best results together". Everyone else is in "Your other partners", in the backend's order, never by value. Nobody is in both. Equal averages keep the backend's order. So a low value has no special place.
- **With no partner in the first group, the list is one list** in the backend's order, with no group labels, as today. With nobody in the second group, only the first shows.
- **Each row says its value** in `PlayerRow`'s existing `note` line. An average below zero is shown as sent, in the same tone as any other: no color, icon or sign.
- **The group labels are `h2`s in the group label style**, because the page has no section title above them and a screen reader should not meet a skipped level.
- **The first 5 other partners show**, then Show all partners, which focuses the first row it added.
- **One Pilot rating label** (`DemonstrationBadge` with `yours`, which picks its words) above the list, because the page has no section title. It shows only when a row shows an average that the backend marks `demonstration`.
- **Own view only, and the answer says so.** The new parts need only the field in the answer, not `owner.yours`: the backend sends it only in the player's own list with no `view_as`. At first they needed both, but the page shows its list before `GET me/player` has answered, so the groups came late and moved rows under a finger or the keyboard, and never came when that read failed. The page doesn't wait for that read either. Another player's page, the preview and an older backend show the page exactly as it is today.
- **The app works nothing out.** It rounds the average for display and compares it with zero and with the other averages, for the order only.
- **Words.** Numbers as sent. `{n}` is `needed`.

  | Where | Text |
  | --- | --- |
  | First group | Best results together |
  | Second group | Your other partners |
  | Average above 0 | 3.2 more points in every 100 than predicted, over 12 matches |
  | Average below 0 | 3.1 fewer points in every 100 than predicted, over 12 matches |
  | Rounds to 0.0 | About as many points as predicted, over 12 matches |
  | Under the minimum | {n} more matches to compare your results ("1 more match") |
  | Null (merged item) | (no line) |
  | Under the list, when any row has a value or a count | This compares the points your team won with what the ratings predicted. It's about your results as a team and doesn't rate you or your partner. Some matches can't be compared, and these values can change when ratings are recalculated. |

  No text says why a match is left out, or says worst, weak, blame, best partner, accurate, accuracy, trust, confidence, odds, bet, beat, OPEN rating or chance to win.
- **Share the rounding with #798.** `performance.ts` exports the helper that gives "3.2 more points in every 100 than", so both pages word a difference the same way.
- **Built on #798.** PR #975 was still open at the start, so the branch is cut from its head (6ff29906), not from `main`. #975 merged unchanged during the work, and the branch was then rebased onto `main`.
- **The schema is pulled from backend `main`** (77d508a1). It also adds types for highlights and peak ratings. All changes are additions, and nothing uses them here.
- **First download.** Home is near its budget (227.5 KB of 228). If mapping the field in `partner-stats.ts` puts Home or Sign in over, move `fetchPartnerStats` and its mapping out of `services.ts`, as `recap-services.ts` does. Never raise the limit.
- **Privacy Policy:** the app stores nothing new. The wording for the backend's values is already collected on frontend#778.

## Acceptance criteria

1. Your own Partners page shows each named partner's average as sent, rounded to one decimal as points in every 100, once the backend sends one.
2. Up to 3 partners with an average above zero come first, highest first. The rest keep the backend's order. Nobody shows twice, and no text or order marks a worst partner.
3. Under the minimum, a row says how many more matches it takes, from `needed`, with no average.
4. The merged item shows only its record.
5. Another player's page, the preview and an answer without the field show exactly what they show today, with no Pilot rating label.
6. There is one Pilot rating label when an average shows, and none otherwise.
7. Loading, empty, sparse, full and error states each have a test.
8. Works in both themes at 320, 375 and 1280px, at 320px with 200% text, by keyboard and with a screen reader's names and roles. axe finds nothing.
9. The page still sends each read once. Home's and Sign in's downloads stay within budget.
10. Made-up players only. `app/AGENTS.md` describes the change. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/api/schema/open.json` and `src/lib/api/generated/open.d.ts`: `BACKEND_DIR=<checkout of backend main> pnpm api:pull`, then `pnpm api:gen`.
- `src/lib/features/players/types.ts`: `PartnershipResults`, and `versusExpected?: PartnershipResults | null` on `PartnerRecord`. `partner-stats.ts`: the mapping, which leaves the key out when the backend does.
- `src/lib/features/players/performance.ts`: exports the shared difference wording. Its output does not change.
- New `src/lib/features/players/partner-results.ts`: the strings, `partnerNote(item)`, `groupPartners(partners)` (best and others) and whether the label shows.
- `src/lib/features/players/partner-records.svelte`: the groups, the notes, the label and the text under the list, all from the answer.
- `src/lib/mocks/handlers/player-stats.ts`: `versus_expected` for the player's own list with no `view_as`, null on the merged item, `Cache-Control: no-store`. The per match comparison comes from `performanceOf` in `handlers/performance.ts`, exported with its `MINIMUM`, so both mocks agree.
- Tests: `partner-results.test.ts` (new), `partner-stats.test.ts`, `partner-records.svelte.test.ts`, `partner-stats-testing.ts`, `src/lib/mocks/player-stats.test.ts`, new `e2e/partner-results.spec.ts`, and the Partners page, sparse, added to `e2e/large-text.spec.ts` (the new spec checks the full state at 320px with 200% text, because adding matches would change the other pages there). `e2e/profile-preview.spec.ts` and `e2e/read-once.spec.ts` pass unedited.
- `AGENTS.md`: the Partners sentences in the Insights bullet, and the page in the list of labelled sections and of large text pages.
- This plan, as `plans/partner-results/plan.md`.

## Order of work

1. The schema, in its own commit.
2. The mapping, then the mock, test first.
3. The words and the grouping, test first.
4. The component state by state, then the page.
5. e2e, `AGENTS.md`, the full gate, the live drive. Set the status to done.

## Risks

- The riskiest step is the grouping: a partner lost or shown twice, or Show all focusing the wrong row once the list is split. Unit tests check that both groups together hold every partner exactly once.
- The own answer must never show in the preview, because nothing but the field decides. `PlayerProfile` clears its answers when the page becomes the preview or stops being it, before anything is drawn, and an e2e test looks at each frame.
- Naming partners beside a value can read as a judgment. The fixed words and the order are the guard, and a test checks the banned words.
- Existing component tests read whole rows. They pass answers without the field, so they must pass unedited.
- The fixtures have at most 2 matches with any partner, so the mock shows the sparse state by default. Tests of the full state add matches through `window.__openMock.edit`.
- A release of the app before the backend's shows today's page, which is safe.

## Proof

- Criteria 1 to 4 and 6: unit tests of the words and the grouping, with averages above, at, below and rounding to zero, ties, more than 3 above zero and none above zero. Component tests per state read the whole rows.
- Criterion 5: a component test without the field, mock tests that only your own list has it, and e2e on another player's page and the preview, also when switching to the preview and back inside the app, with a read held. `e2e/partner-results-owner.spec.ts` holds and fails `GET me/player`.
- Criterion 7: component tests, new ones for sparse and full, the existing ones for loading, empty and error.
- Criterion 8: e2e at the three widths in both themes with axe and the keyboard, and the large text spec.
- Criterion 9: the unedited `read-once.spec.ts`, and `pnpm check:size`.
- Live drive on the mock dev server: sparse, full, another player's page, the preview, and Show all by keyboard, at 320 and 1280px in both themes.
- Measured on `origin/main` (da576a4c), for "phrase absent": `git grep -n -i -E "than predicted|as predicted|results together|other partners|versus_expected" origin/main -- app/src app/e2e` finds only the Community predictions, never the Partners page. So a test that these are absent can only fail on this change.
