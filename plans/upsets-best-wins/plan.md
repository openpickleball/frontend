# Plan: Show upsets, best wins, and results against stronger teams (issue #799)

**Status:** done

Risk tier: Medium. Low, raised for layout, theme, large text and keyboard behavior that a unit test cannot fully exercise. It adds a section, only reads, and changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- dataviz: invoke before the bars. Our tokens and shared chart parts win over its palette.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on the new strings, without changing a string fixed below unless it is wrong (then edit this plan).
- context7: only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, the section, rows, bars and states already exist.
- Django, allauth, Celery, ninja, Expo, React, payment and email skills: not applicable, nothing outside `app/` and `plans/` changes.

## Background

- `GET /api/v1/me/insights/highlights?format=singles|doubles` (`get_my_highlights`, openpickleball/backend#849) is on backend `main` (77d508a1) and in no release yet. The app's schema snapshot does not have it. It answers for the signed-in player only, over all time.
- `upsets`: matches won by a team the engine gave under a 40% chance. `won` and `lost` are the newest 10 each, newest first. `won_count` and `lost_count` are full. `upsets.matches_left_out` counts the outer `matches_left_out` plus the matches the engine gave no chance for, which were not checked for upsets. `state` is `empty` or `ready`.
- `best_wins`: at most 5 wins, highest `opponent_rating` first. The list is empty until `ready` (3 wins). `wins_count` is every win compared.
- `rating_gaps`: always five groups, `much_lower` to `much_higher`: the other team's rating minus the player's team's. Each has `gap_from`, `gap_to`, `state`, `minimum` (5), `needed`, `matches_count`, `won`, `lost` and `share`. `share` is null under the minimum, and when no match in the group had a winner.
- `win_chance` is always the player's own team's, so it is over 0.6 in an upset they lost.
- `matches_left_out` never says why. A backend from before the release answers 404.
- The nearest code is `results-against-rating.svelte` (#798) for the read, states and label, and `two-part-bar.svelte` for the bar.

## Decisions

- **One section, "Highlights"**, on your own Insights only (`owner.yours`), right after Results against your rating. It holds three `ChartGroup`s from one read: Upsets, Best wins, Results by opponent strength. It follows the format pick, with one read per format (`OwnFormatView`), apart from the profile.
- **A 404 leaves the section out**, with no word about it.
- **Losses are worded kindly.** An upset the player lost is "for the other team". No text there says lost, beaten, failed or should have won, and both lists look the same: no color, icon or sign. The bars and table by opponent strength say Won and Lost, as Close games does.
- **The opponent rating has no reliability beside it.** The API sends `opponent_reliability` from 0 to 100, with no level, and asks apps to show it. `app/AGENTS.md` says the app never shows that number, and Stats already shows the mean opponent rating without it. This follows the app's rule. The value is not mapped.
- **Each listed match is one link to its match**: who you played against, then the date and one figure. Upsets show your team's chance. Best wins show the other team's rating to two decimals. The first 3 of each upset list show, then Show all, which focuses the first row it added. Best wins shows every row sent.
- **Not `PlayerRow`.** It is about one player and keeps a name hint for their code. A small `highlight-row.svelte` on the same `Item` parts is enough.
- **Five bars, strongest opponents first**, the reverse of the API's order. A `ready` group with a win or a loss has a `TwoPartBar`. Any other group has words only, so a few matches never look like a trend. The app never adds groups up.
- **Group names come from `gap_from` and `gap_to` as sent**, never from numbers in the code.
- **A chance that rounds onto the limit** ("40.0%" won, "60.0%" lost) says "just under 40%" or "just over 60%", so a row never contradicts the definition.
- **Words.** `{Format}` is Doubles or Singles. Numbers as sent.

  | Where | Text |
  | --- | --- |
  | Title | Highlights |
  | Upsets, summary | You won 3 upsets, and 2 went to the other team. ("You won 1 upset." and "1 upset went to the other team." when only one side has any. Singles: "went to the other player") |
  | Upsets, list labels | Upsets you won / Upsets for the other team ("Upsets for the other player" in Singles) |
  | Upsets, row | 8 Nov 2026 · Your team's chance was 31.4% ("Your chance was 31.4%" in Singles) |
  | Upsets, Show all | Show all (a screen reader hears "Show all upsets you won" or "Show all upsets for the other team", and "player" in Singles) |
  | Upsets, more than listed | Your newest 10 are listed. (under that list, once every row of it shows) |
  | Upsets, empty | No upsets in your {Format} matches yet. / The first one shows here. |
  | Upsets, note | An upset is a match won by a team with less than a 40% chance, going by the ratings just before it. ("won by a player" in Singles) |
  | Upsets, note, when `upsets.matches_left_out` is over the outer count | (last, in every state, the number as sent) 6 matches that count weren't checked for upsets. / 1 match that counts wasn't checked for upsets. |
  | Best wins, summary | Your wins against the highest-rated teams. ("players" in Singles) |
  | Best wins, row | 8 Nov 2026 · Team rating 4.12 ("Rating 4.12" in Singles) |
  | Best wins, sparse | You have 2 {Format} wins we can compare. / Your best wins show here after 1 more. |
  | Best wins, empty | You have no {Format} wins we can compare yet. / Your best wins show here after 3. |
  | Best wins, note | Ratings are from just before each match. In doubles, a team's rating is the average of its two players'. (second sentence in Doubles only) |
  | Strength, title | Results by opponent strength |
  | Strength, summary | Against teams rated 0.3 or more above yours, your team won 3 of 8 matches with a winner (37.5%). (the strongest group with a share; Singles: "Against players rated ... above you, you won") |
  | Strength, sparse (no group with a share) | You have 4 {Format} matches we can compare. / A group gets a bar after 5 matches in it. (this second line is left out when a group is `ready` with no winner in any) |
  | Group names | 0.3 or more above / 0.1 to 0.3 above / Within 0.1 / 0.1 to 0.3 below / 0.3 or more below |
  | Group with a bar | Won 3 / Lost 5 (the bar's ends) |
  | Group, sparse | Won 2, lost 1. 2 more matches to show a bar. |
  | Group, empty | No matches yet. |
  | Group, ready with no winner in any | 5 matches, none with a winner. |
  | Table caption | Your {Format} results by opponent strength |
  | Table | Opponents, Matches, Won, Lost, Share won (a dash without a share) |
  | Nothing compared, some left out | None of your {Format} matches can be compared right now. (in place of the three groups) |
  | Nothing compared, none left out | You have no {Format} matches that count yet. (in place of the three groups) |
  | Section note, with a match compared | These values can change when ratings are recalculated. |
  | Section note, some left out | (last) 2 more matches that count aren't compared. / 1 more match that counts isn't compared. |
  | Loading | Loading your highlights… |
  | Error | Your highlights didn't load. / Your highlights need a connection. |

  40, 5, 3 and the gaps: 40 is the API's definition of an upset, the rest are `minimum`, `needed`, `gap_from` and `gap_to` as sent. No text says why a match is left out, or says odds, bet, underdog, beat, accurate, accuracy, trust, confidence, worst or OPEN rating.
- **The label** is one `DemonstrationBadge` with `yours`, by the section title, only when the answer says `demonstration` and at least one match is compared.
- **Not in `services.ts`**, which Home and Sign in download first.
- **The schema is pulled from backend `main` at 77d508a1**, the commit that #800's branch pulled, so the two merge cleanly.
- **No share card, no time range, no other player's highlights.** Not asked for.
- **Privacy Policy:** the app stores nothing. The wording for the backend's values is already collected on frontend#778.

## Acceptance criteria

1. Your own Insights lists upsets you won and upsets for the other team, each with your team's chance before the match, as sent and rounded for display.
2. It lists your best wins in the order sent, with the other team's rating.
3. It shows your results in the five rating gap groups, with a bar only for a group the API calls ready.
4. Losses are worded kindly: the upset lists use the words above and one look for both sides.
5. Each listed match opens by pointer and by keyboard.
6. Loading, empty, nothing to compare, sparse, full and error states each have a test. A 404 leaves the section out.
7. The app works out no chance, rating, gap, group or share. Matches left out are counted, those not checked for upsets too, never explained.
8. The section never shows, and its read is never sent, on another player's page or in the preview.
9. Each format is read once, also after switching back. Try again reads again, and focus goes to the section, or to the page title when it is then left out.
10. There is one Pilot rating label when a match is compared, and none otherwise.
11. Works in both themes, at 320, 375 and 1280px, at 320px with 200% text, by keyboard, and with a screen reader's names and roles. axe finds nothing.
12. Home's and Sign in's first downloads stay within budget. The other sections are unchanged.
13. Made-up players only. `app/AGENTS.md` describes the section. The full gate passes.

## Files that change

All under `app/` unless noted. New files in `src/lib/features/players/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: the backend's `openapi/openapi.json` at 77d508a1, then `pnpm api:gen`. No hand edits.
- `types.ts`: `Highlights`, `HighlightMatch`, `Upsets`, `BestWins`, `RatingGap`.
- `highlights-view.svelte.ts`: `fetchMyHighlights(format)`, null on a 404, and `HighlightsView` on `OwnFormatView`.
- `highlights.ts`: the words, group names, rows and states.
- `highlights.svelte` (the section), `upsets.svelte`, `best-wins.svelte`, `opponent-strength.svelte`, `highlight-row.svelte`.
- `index.ts`: the exports. `src/routes/players/[code]/insights/+page.svelte`: the view, loaded as Results against your rating is, and the section.
- `src/lib/mocks/fixtures.ts`, `store.ts`: made-up `prediction` (`winChance` and both teams' ratings) for some of Tamsin's counted matches, from her team's side. New `src/lib/mocks/handlers/highlights.ts`, registered in `handlers/index.ts`: 401 signed out, 422 for a missing or wrong format, `no-store`, all parts empty for an account with no player, and a match with no values or an inactive player only counted. Gaps are compared at 6 decimals, as the backend does.
- Tests: `highlights-testing.ts` (made-up answers), `highlights.test.ts`, `highlights-view.test.ts`, `highlights.svelte.test.ts`, `highlights-not-checked.svelte.test.ts` (from the API's answer to the note), `highlights-no-winner.svelte.test.ts` (what unlocks a bar), `src/lib/mocks/highlights.test.ts`, new `e2e/highlights.spec.ts`. `e2e/insights.spec.ts`, `e2e/match-chance.spec.ts` and `e2e/results-against-rating.spec.ts`: the section order lists only. `e2e/profile-preview.spec.ts`: your own Insights has the new read, the preview does not. `e2e/large-text.spec.ts`: wait for the section on Insights.
- `AGENTS.md`: the Insights bullet and the list of labelled sections, a few sentences.
- This plan.

## Order of work

1. The schema, in its own commit.
2. The mock and its test.
3. The fetch and view, then the words, test first.
4. The section state by state, then the page.
5. e2e, `AGENTS.md`, the full gate, the live drive. Set the status to done.

## Risks

- Riskiest: the section is long on a phone (up to 6 upset rows, 5 best wins, 5 bars), and it moves what is below it while it loads. It holds a loading line from the start, as its neighbors do.
- A wrong side: `win_chance` is the player's team's in both lists. A test uses a lost upset at 0.68.
- Long names, two opponents a row, at 320px with 200% text.
- New `chart-summary`, `chart-unlock` and `summary` elements can make an unscoped locator in another spec ambiguous. Narrow the locator without changing what it checks.
- #800 is in progress and touches `index.ts`, the schema, `handlers/performance.ts` and `AGENTS.md`. Whichever lands second rebases.
- A release of the app before the backend's shows no section, which is safe.

## Proof

- Criteria 1 to 4, 7 and 10: unit tests of the words, and component tests per state that read the whole section and count labels. A fixture whose shares, counts and chances don't add up proves the app prints what was sent. A test checks the banned words, and that the upset lists have no "lost".
- Criteria 5, 8, 9 and 11: e2e at the three widths in both themes with axe and the keyboard, a count of the reads, another player's page, the preview, and the large text spec.
- Criterion 12: `pnpm check:size` against the baseline, and the neighbors' own tests unedited, apart from the section order lists.
- Live drive on the mock dev server: every state, a failure with Try again, Show all, at 320, 375 and 1280px in both themes and at 200% text, by keyboard.
- Measured on `origin/main` (6da1e5f9), for "phrase absent": `git grep -n -i -E "upset|best wins|opponent strength|insights/highlights" origin/main -- app/src app/e2e ':!app/src/lib/api'` finds nothing. So a test that the section is absent can only fail on this change, and each one sits beside a test that it is present.
