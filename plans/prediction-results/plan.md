# Plan: Show how our predictions turned out, on a new Community page (issue #794)

**Status:** done

Risk tier: Medium. Low, raised one tier for a chart that a unit test cannot fully exercise (SVG layout, 320px, both themes, large text), and one more for touching several files across the guard, the nav, the mocks, a new feature and the Insights route. Below High: the backend enforces the sign-in, and the page only reads numbers that are already public.

Domain skills:

- dataviz: invoke (predicted against actual, with a diagonal and ranges).
- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- frontend-design, impeccable: not applicable, because the chart uses the shared parts, tokens and `Section`, and adds no new visual language.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to his review on the pull request. The page shell is here and not in frontend#792: the brief for the run confirmed the scope change proposed in the comment on frontend#794.

Merge hold: the pull request waits for a backend release with `get_prediction_results` in production. The Insights plan puts community charts after the pilot opens, so this must also stay out of app releases until then.

## Background

- `GET /api/v1/insights/predictions` (`get_prediction_results`, backend#724, merged in backend PR 756, not released) needs sign-in and takes no parameters. It sends the published evaluation's table, the same for everyone: `demonstration` (always true), `matches_count` (285), `clubs_count` (1), `format` (`doubles`), `production_configuration` (false), `limits` (six sentences to show as they are), `report_url`, `method_url`, `small_group_matches` (20) and `groups`, lowest chance first. A group has `chance_from`, `chance_to`, `predicted_chance` (the mean chance the engine gave one team in each match), `win_rate` (how often that team won), `win_rate_low` and `win_rate_high` (the 95% range), `matches_count` and `small`. Chances and rates are fractions from 0 to 1. It is not about OPEN's players or about matches recorded in OPEN.
- `app/src/lib/api/schema/open.json` and the generated types already have the operation, identical to the backend's `main` (compared 2026-12-22). No schema change is needed.
- The numbers and the limits are in the backend's `apps/insights/published_predictions.py`. They are published and name nobody, so the mock uses them as they are.
- The design is in the backend's `docs/insights/03-proposal.md`: the wireframe "How our predictions turned out", "Page structure" (one link from your own Insights, no new tab) and "Visual rules".
- `/community-stats` (`ROUTES.communityStats`, frontend#795) is "How community stats work", a settings page linked from Profile visibility.
- Open and held pull requests change nearby files: 842 (When you play), 846 (How you play) and 847. All three add to the Insights route's `PlayerProfile` children, `app/AGENTS.md`, `e2e/insights.spec.ts`, `e2e/large-text.spec.ts`, `features/players/index.ts` and `mocks/handlers/index.ts`. This branch comes from `main`. It stays out of `features/players/index.ts`, `features/players/services.ts`, `chart-tooltip.svelte` and `ui/chart/index.ts`, and puts additions next to different lines where it can.

## Decisions

- **Address `/insights/community`, `ROUTES.community`.** Not `/community`, which is easy to mix up with `/community-stats`. The h1 and the tab title are "Community". There is no page at `/insights` itself.
- **Trail: Home › Insights › Community.** Insights links to your own Insights page and keeps the format pick: the link to this page carries `?format=`, the page's `load` reads it, and only the trail uses it for now. frontend#792 can use the same value for a picker. The page has no picker yet, because its one chart is doubles only and says so. The code is `myCode.code`, or else one read with `ownPlayerCode`, which never creates a player. A skeleton holds the step while the code loads, and only an account with no player gets Home › Community. A code once known stays, and nothing is read while a sign out is pending, because the root layout forgets the code at once on a sign out or an account deletion. When the read fails, the step stays and goes to `/ratings/history`, which opens your own Insights and keeps the format, until `myCode` has the code.
- **Nav:** `isCurrent` marks Home there (`HOME_PAGES`), as on your own Insights.
- **Sign-in:** the address is in `GUARDED_BASES` and the page's `load` calls `requireSession`, like the other pages. After signing in the player comes back to it. The backend is what enforces it.
- **The link** is a last section on your own Insights only (`owner.yours`), never on another player's page or in the preview: title "Community", the sentence "See how OPEN's predictions turned out in a published test." and a section link "Community page". Later stats change the sentence.
- **A new feature, `features/community/`.** Later community stats are not about one player, and it keeps this work out of files three open pull requests change. It may import `features/players` (`StatsAlert`, `myCode`, `ownPlayerCode`), never the other way.
- **The shell** is `community-page.svelte`: the trail, the h1, an intro, the link to How community stats work, then one component per stat. A later stat is its own component with its own `Section`, its own read, its own states and at most one Demonstration label, added as one line in `community-page.svelte`. There is no registry and no shared loader: a failure of one stat never hides another.
- **Intro:** "Charts about OPEN as a whole, never about one player. None of them counts OPEN's players yet." and then the link "How community stats work".
- **`/community-stats` stays true.** It says "No community stats are shown in the app yet." With a chart on a page called Community that would read as false, so it becomes "No community stats about OPEN's players are shown in the app yet. This page says how they will work, so you can choose now." and gains "The Community page shows how OPEN's predictions turned out. That chart comes from a published test, not from matches recorded in OPEN." "Community page" there is a link. Profile visibility said "None are shown yet" about "charts about OPEN as a whole", which would be false too, so it says "None that count players are shown yet." The rest is about charts of players and match totals, none of which show yet, so it keeps "will".
- **States.** Loading: `LoadingState` in the section. Error: `StatsAlert` with Try again, which moves focus to the section once it settles; offline has its own words. Empty (no groups): "No prediction results to show yet." and nothing else, no badge. Sparse (every group is small): "Every group here is small, so these results say little." in place of the summary, then the chart, the limits, the table and the links. Full: the summary, then the same.
- **Summary, full state:** "Teams won more often than predicted in 5 of 9 groups, less often in 3, and as often as predicted in 1." It compares each group's `win_rate` with its `predicted_chance` as sent and counts the groups: no rate, difference or score is worked out. A part with no group is left out. It takes no side on whether that is good. It never says accurate, accuracy, proven, trust or confidence.
- **Where the numbers come from** is the next line, always visible: "Based on 285 doubles matches at 1 club, from a published test. They are not matches recorded in OPEN."
- **The chart:** across, the mean chance the engine gave (`predicted_chance`); up, how often that team won (`win_rate`); both 0 to 100%. A dashed diagonal is where the two are equal. Each group is a dot with a thin vertical line for its 95% range. A small group is a hollow dot: shape, not color. Colors come from `CHART_TONES` only: dots `neutral`, ranges and the diagonal `subtle`. No green or red.
- **Axis names** are text above and under the drawing, "Up: how often teams won" and "Across: average chance the engine gave", so they wrap at large text. They are hidden from screen readers, which get the caption and the table.
- **How to read it, one sentence under the chart:** "A dot on the dashed line means teams won as often as the engine predicted, above it more often, and below it less often." Then a note: "Each dot is a group of matches where the engine gave one team a similar chance to win. The thin line is the 95% range for how often they won. A hollow dot is a small group, with fewer than 20 matches, so it says little." The last sentence shows only when a group is small, and 20 is `small_group_matches`.
- **Limits** are always visible, under a group label "What these results don't show" (`h3`), as a list of the API's own sentences, in order, unchanged. With no limits sent, the heading is left out.
- **Table** behind See the numbers: Chance given ("10% to 20%"), Average chance, Won, 95% range ("0% to 60%"), Matches ("5 (small group)"). Lowest chance first, as sent. Percentages show up to one decimal ("14.6%", "20%").
- **Links:** "How this works" goes to `method_url` and "Read the report" to `report_url`, both in a new tab.
- **No tooltip and no tab stops on the dots.** The table gives every value to a pointer, a keyboard and a screen reader alike, so the drawing is hidden from screen readers behind its caption, as in Where you stand and When you play. The dots open nothing.
- **One Demonstration label,** by the section title, only when the answer is shown and says `demonstration`.
- **Nothing is stored** in the browser, and the policy pages do not change: the read sends nothing about the player beyond the session, and the answer holds no personal data.

## Acceptance criteria

1. Signed-out visitors to `/insights/community` go to sign in and come back to it after.
2. Your own Insights has the Community section with its link, last, keeping the format pick. Another player's Insights and the preview have neither.
3. The page has the h1 "Community", the tab title "Community · OPEN Pickleball", and the trail Home › Insights › Community, which walks up without a loop. Home is current in the nav.
4. The page links to How community stats work, and both pages say only what is true with this chart live.
5. The chart shows each group's predicted chance against its actual win rate, with a diagonal and the range, at the right places.
6. One sentence explains how to read it.
7. Small groups are marked by shape in the chart and in words in the table.
8. The limits show without opening anything, word for word as sent.
9. The method and the report are linked.
10. One Demonstration label in the section, and none while loading, on an error or when empty.
11. Loading, empty, sparse, full and error states each have a component test. Try again reloads and keeps focus in the section. A late answer after the page is left is dropped.
12. No copy calls the engine accurate or proven.
13. No sideways scroll at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. Labels do not overlap or leave the chart, there too. The table opens by keyboard. axe finds nothing.
14. The mock answers with the published table, and a 401 when nobody is signed in.
15. The full gate passes.

## Files that change

All under `app/`.

- New `src/lib/features/community/`: `index.ts` (with the how-to-add-a-stat note), `types.ts`, `services.ts` (`fetchPredictionResults`), `predictions.ts` (pure: state, summary, source line, note, percent text, table), `prediction-results.svelte.ts` (`PredictionResultsView`, on the pattern of `PlayerStatsView`: a newer load wins, `retry`, `cancel`), `prediction-results.svelte` (the section), `prediction-chart.svelte`, `community-page.svelte`, `community-link.svelte`, and their tests.
- New `src/routes/insights/community/+page.svelte` and `+page.ts`.
- `src/routes/players/[code]/insights/+page.svelte`: `CommunityLink` in `PlayerProfile`'s children while `owner.yours`.
- `src/lib/domain/routes.ts`, `src/lib/features/auth/guard.ts`, `src/lib/ui/app-shell/nav.ts`, with their tests and `src/routes/routes.test.ts`.
- `src/lib/ui/chart/chart-point.svelte`: a `hollow` option, page color inside and the tone as its outline, drawn no larger than a filled dot looks, so a small group never weighs more. `src/lib/ui/chart/colors.ts`: the class for its inside.
- `src/lib/features/players/community-stats.svelte` and its test: the sentences above and the comment. `privacy-settings.svelte` and the comment in `settings.ts` in the same folder.
- New `src/lib/mocks/predictions.ts` (the published table) and `src/lib/mocks/handlers/predictions.ts`, registered in `handlers/index.ts`, and `src/lib/mocks/predictions.test.ts`.
- New `e2e/community.spec.ts`. `e2e/breadcrumbs.spec.ts` (the trail), `e2e/large-text.spec.ts` (the page), `e2e/a11y.test.ts` (the page), `e2e/helpers.ts` (Home as a nav page).
- `AGENTS.md`: a Community page bullet, and the line on How community stats work.

## Order of work

1. Mock, types, service, helpers, view, tests.
2. Chart and section with every state.
3. The page and the route with its constant, guard and nav. They go together, because `routes.test.ts` wants a page for every constant.
4. The link on Insights and the text on `/community-stats`.
5. e2e, `AGENTS.md`, live drive at 320, 375 and 1280px in both themes and at 200% text.

## Risks

- **Overclaiming.** The largest group happens to match exactly. The summary must not lead with it.
- **Labels at 200% text on a 320px phone.** The paddings follow the root font size, and the x axis labels only 0%, 50% and 100%.
- **A dot or a range at 100%** (two groups) must not be cut off, and one at 100% to 100% has no visible range.
- **Merge conflicts** with 842, 846 and 847 in the Insights route's children, `AGENTS.md`, `e2e/large-text.spec.ts` and `mocks/handlers/index.ts`. Each is an addition beside another.

## Proof

- Criteria 1 to 4: `guard.test.ts`, `app-shell.test.ts`, `routes.test.ts`, `community-page.svelte.test.ts`, `community-stats.svelte.test.ts`, `e2e/community.spec.ts`, `e2e/breadcrumbs.spec.ts`.
- Criteria 5 to 12: `predictions.test.ts`, `prediction-results.svelte.test.ts` (dot places read from the drawn SVG), `prediction-results.test.ts`, and a copy test over the feature's own files for the words criterion 12 bans.
- Criterion 13: `e2e/community.spec.ts` and `e2e/large-text.spec.ts`, and the live drive.
- Criterion 14: `mocks/predictions.test.ts`.
