# Where you stand in your age group and division (issue #1001)

**Status:** approved by Brad on 2026-12-28, with all four recommendations. In progress.

Branch: `issue-1001-group-standing`. It was cut from #999's branch at b686a6f0. #999 is merged, so on 2026-12-28 the branch moved to `main` at 430ec09a, which is also the PR's base.

Risk tier: High. Low, raised for states that a unit test can't fully show (loading, layout, focus), for changing when an existing section shows, and for more than a few files. It only reads data. The answer is private to the player, so who sees it gets the most tests.

## Goal

On your own Insights, "Where you stand" also says where your rating stands in your age group and in your division, in the picked format, or why it can't.

## Background

- `GET /api/v1/me/insights/group-standing?rating_format=` (`get_my_group_standing`, backend#738, backend#893, backend ADR 0168) is on the backend's `main` and not released. On 2026-12-27 production answered 404. It has no feature flag.
- It takes no player code. It always answers for the signed-in player.
- `age` and `division` each have either a `standing` with `group` and `released_on`, or a `reason`. `demonstration` is always true.
- The backend checks who counts on every request. The chart it compares with changes once a month.
- "Where you stand" (#366) is the first section on your own Insights. Today it has only the bar for everyone in rankings, and nothing shows when `percentile` is null.

## Decisions

Brad approved the plan and all four recommendations on 2026-12-28 ("approve the plans for #994, #1000, #1001 and #996"). The options are in [the plan comment](https://github.com/openpickleball/frontend/issues/1001#issuecomment-8138211863).

1. **Where it shows:** in "Where you stand", under the bar, with the section's one "Pilot rating" label.
2. **When there is no bar:** the section still shows, with the reason for each group. This replaces the decision of 2026-12-13 on #366, to show nothing when there is no percentile. `app/AGENTS.md` and `plans/player-standing/plan.md` say so in this PR.
3. **A reason about a setting** has no link to the setting.
4. **The words** are the ones in the tables below, with the three differences from ADR 0168 listed under them.

## What the player sees

The section keeps its title and its one "Pilot rating" label. It has up to three groups, each with a group label (`h3`):

> **Where you stand** (Pilot rating) · Rankings
>
> **Among ranked players**
> Your doubles rating is higher than 64% of ranked players. (the bar and See the numbers, as today)
>
> **In your age group**
> Your doubles rating is around or below the middle of the 30 to 39 age group.
> Compared with the chart of 1 Dec 2026.
>
> **In your division**
> Your doubles rating is in the top half of the women's division.
> Compared with the chart of 1 Dec 2026.
>
> These compare your rating now with the players counted in a chart that OPEN makes once a month: players aged 18 or older who appear in rankings, show their age or gender to other players, and have a settled rating. Only you can see how you compare with these groups.

### Standings

"doubles" becomes "singles" with Singles picked.

| `standing` | Age group | Division |
| --- | --- | --- |
| `top_25` | Your doubles rating is in the top 25% of the 30 to 39 age group. | Your doubles rating is in the top 25% of the women's division. |
| `top_50` | Your doubles rating is in the top half of the 30 to 39 age group. | Your doubles rating is in the top half of the women's division. |
| `middle_or_below` | Your doubles rating is around or below the middle of the 30 to 39 age group. | Your doubles rating is around or below the middle of the women's division. |

- The age group's name is printed as sent ("60 and over" gives "the 60 and over age group"). There is no list of age groups in the code, because they merge.
- `mens` and `womens` read "the men's division" and "the women's division", as on Community. Any other name reads "your division".

### Reasons

| `reason` | Age group | Division |
| --- | --- | --- |
| `under_18` | This is for players who were 18 or older on January 1. | This is for players aged 18 or older. |
| `not_in_rankings` | This is for players who appear in rankings. | the same |
| `detail_hidden` | This is for players who show their age to other players. | This is for players who show their gender to other players. |
| `not_established` | You need a settled doubles rating to see this. | the same |
| `provisional` | Your doubles rating is new or just changed. It can be compared after OPEN's next full recalculation. | the same |
| `not_enough_players` | Not enough players yet to show this without pointing at someone. | the same |
| `unavailable` | This isn't available right now. | the same |

- `not_in_rankings`, `not_established` and `provisional` are about the player, not a group. When both answers have the same one of these, it shows once, under "In your age group and division". `not_enough_players` and `unavailable` always show under each group, so nobody reads them as one group made from both.
- A standing or a reason this version of the app doesn't know reads "This isn't available right now."
- The last paragraph shows only with at least one standing.
- Different from ADR 0168's suggestions: "settled", which the app already uses for `established`; "gender", as the switch is named; and `provisional` doesn't say "comes back", because a new rating was never there.

### States

| When | What shows |
| --- | --- |
| Loading | The bar, if there is one, then "Loading your age group and division…" in a space about as high as an answer with reasons: two under the bar, one without it. Room for two standings made the page jump after a 404 (0.21 at 390px, found in review) |
| It fails to load | The bar, then "Your age group and division didn't load." with Try again. With no connection, the shared words for a section: "You're offline. Your age group and division need a connection. Check it, then try again." |
| 404 (a backend without it) | The section as it is today: the bar with no group label, or nothing |
| No bar, and an answer | The section with the groups only. No Rankings link, because that belongs to the bar |
| Another player's page, the preview, Home, Simple Home | Nothing, and no request |

The label shows with the bar when the rating is a demonstration, or with at least one standing when the answer says `demonstration`. With only reasons there is no rating shown, so there is no label.

## Acceptance criteria

1. Each standing and each reason has the words above, for both details and both formats.
2. The two answers are never joined into one standing. The app compares no rating with a chart, works out no place, and gives no number of players.
3. The groups follow the format picker. Each format is read once per visit. A late answer for another format or player changes nothing.
4. They load and fail apart from the profile. After Try again, focus is on the section, or on the page title when a 404 leaves the section out.
5. No request to `group-standing` on another player's Insights, in the preview of your own, or before the page is known to be yours. Nothing of the answer is in the address, the browser's storage or a log.
6. When another account signs in on the open page, the first player's answer goes, and a late one is dropped.
7. "Where you stand" has at most one "Pilot rating" label, in the "your" wording, on the terms above.
8. The bar, its summary, its table and the Rankings link are as they are today.
9. Layout shift on Insights with slow answers is 0.1 or less at 390px and 1280px, with a bar and with no bar.
10. No sideways scroll at 320px and 390px with 200% text, standard and Simple layouts, both themes. Groups and headings read in order with a screen reader. Try again works by keyboard.
11. The API snapshot gains only what the backend's `main` has for this. `pnpm api:gen` leaves no diff.
12. Home and Sign in stay within their limits (227.6 of 228 KB and 202.1 of 203 KB on 2026-12-28), and no limit changes.
13. `app/AGENTS.md` says all this. No change under `site/`.

## Files that change

All under `app/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: the backend's `openapi/openapi.json` at c1dcfa08 (the merge of backend#893), from `git show`, into a scratch folder that `BACKEND_DIR` names, then `pnpm api:pull` and `pnpm api:gen`. Compared by script with today's snapshot (v0.3.0), it adds one path and five schemas (`GroupStandingsOut`, `GroupStandingOut`, `GroupStandingQuery`, `Standing`, `NoStanding`), and changes only descriptions in `PrivacyIn`, `PrivacyOut` and the tags. Nothing else unreleased comes in. If the backend's `main` has moved, still take c1dcfa08.
- New in `src/lib/features/players/`:
  - `group-standing.ts`: the words above, as plain functions of the answer.
  - `group-standing-view.svelte.ts`: `fetchMyGroupStanding(format)` (`null` on a 404, through `nullOn404`) and `GroupStandingView`, an `OwnFormatView`. Not in `services.ts`, which Home downloads.
  - `group-standing.svelte`: the two groups, or one, from `ChartGroup` (`full` with a `summary` and a `note` for a standing, `empty` with `unlock` for a reason), and the loading and failed states.
  - `group-standing-testing.ts`, and tests beside each file.
- `src/lib/ui/chart/chart-group.svelte`: the `title` can be left out. After a 404 the bar has no group label, and it stays the same bar, so nothing a player opened or focused in it goes when the answer comes.
- `src/lib/features/players/types.ts`: the answer's type. `index.ts`: the exports.
- `src/lib/features/players/player-standing.svelte`: a `Section` that holds the bar (in a `ChartGroup`, "Among ranked players") and the groups, and decides when the section shows and when it has the label. `player-standing.ts`: the new group label.
- `src/lib/features/players/player-detail.svelte` and `player-profile.svelte`: `standing` becomes `GroupStandingView | false` in place of a boolean. `player-profile.svelte` already passes it on and only checks whether it was given, so only its type and comment change, and Home downloads nothing more.
- `src/routes/players/[code]/insights/+page.svelte`: the view, loaded like `performance` with `[you, pick.group]`, and `standing={owner.yours && standing}`. The page also waits until it knows whose it is, or can't tell, before it shows. Without that, the profile could come first and the section then pushed the whole page down (a shift of 0.50 at 390px, found while building, and there before with the bar alone). It is one more part of `section`, waited for once, so a later change of account clears nothing else.
- `src/lib/mocks/handlers/group-standing.ts` and `handlers/index.ts`: after the backend's `group_standing.py`: the reasons in its order, the group from `COMMUNITY_INSIGHTS`, at least 50 players by the size range, and the 0.05 margin compared as decimals. It leaves out the engine version, which the mocks don't have, so `unavailable` comes from a test's own answer. Tamsin's Doubles then gives "Top half" in the women's division (3.41 against a median of 3.3) and "around or below the middle" in 30 to 39 (a median of 3.6), and her Singles `not_established`.
- `src/lib/mocks/handlers/insights-summary.ts`: `formatParam` takes the parameter's name, because this read calls it `rating_format`. `src/lib/mocks/player-rules.ts`: `ageOn` is exported, for the age on January 1.
- `e2e/`: a new `group-standing.spec.ts`. `insights.spec.ts`, `large-text.spec.ts`, `read-once.spec.ts` and `steady-loading.spec.ts` get Insights with the groups. `profile-preview.spec.ts`: a comment only.
- `src/lib/mocks/fixtures.ts`: a comment only, that Tamsin's percentile now decides only the bar.
- `AGENTS.md`: the Insights bullet (Where you stand and when it shows), the label list, and Charts ("Where you stand, which has none" is no longer true of the whole section).
- This plan, and `plans/player-standing/plan.md`, whose "Nothing when null" decision this replaces.

Existing tests that may change, only because the section now shows without a bar: `player-profile-standing.svelte.test.ts` and `insights.spec.ts` ("gone on Singles"), and lists of headings or requests on Insights. The bar's own tests keep every assertion about its words, marker, table and link.

## Order of work

1. [x] The snapshot and types.
2. [x] The words, test first.
3. [x] The read and the view, test first.
4. [x] The mock and its tests, checked against `apps/insights/group_standing.py`.
5. [x] The section in every state, in component tests.
6. [x] The page, then the e2e tests for who sees it and who asks.
7. [x] Layout shift, large text, axe.
8. [x] `app/AGENTS.md`, then the full gate and `pnpm check:size`.
9. [x] Try it in a browser: every state, both layouts, both themes, 320, 390 and 1280px, 200% text, keyboard only.

## Risks

- **Someone else's age group on the screen.** The answer names no player, and the backend answers for whoever the cookie signs in. The page asks only when it is known to be yours, drops a late answer, and clears when the account changes. This is the pattern of the page's other private sections. The riskiest part, so it gets the route test that #999 added for its dates.
- **The page jumps.** The groups come first on the page and load on their own. So their space is held while they load, and a test limits the shift.
- **One state misses criterion 9: standings with no bar.** With slow answers, two standings and a null `percentile` move the page by 0.1514 at 390px (0.0539 at 1280px). The backend works out the groups from who counts now, but stores the percentiles every 15 minutes. So a player who has just started to count, after a full recalculation or after turning their ranking back on, can get this for up to about 15 minutes, until the percentiles are refreshed. It stays, because more held space makes the page jump for a 404 and for the usual reasons, and a page that waits for the groups breaks criterion 4. Brad can still choose otherwise before the merge.
- **A player who left rankings, hides a detail or is under 18 sees a section that only says what it is for.** That is decision 2. The words state a fact and ask for nothing.
- **Most players get a reason at first.** A group needs 50 counted players, and a rating that just changed waits for the next full recalculation.
- **Conflicts.** #999 and #1000 touch nearby files. If another PR brings a newer snapshot first, take that one and leave these two files out.

Not done: a standing by state, a share button, a chart for the groups, a link to Community, and any change to the bar.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 2 | unit: each cell of both tables, both formats, an unknown value, a made-up age group name |
| 3, 6 | view tests with late answers, and a route test for the account change |
| 4, 7, 8 | component tests for every state, with the label counted in each |
| 5 | e2e: record the requests on your own page (one per format), on another player's and in the preview (none) |
| 9 | `steady-loading.spec.ts` on Insights at both widths: two standings, one joined reason, two reasons and a 404, with and without the bar where each can be |
| 10 | `large-text.spec.ts`, axe on the section, the browser check |
| 11 | `pnpm api:gen`, then no diff, and a scripted comparison of the two snapshots |
| 12 | `PUBLIC_API_MOCK=off pnpm build && pnpm check:build && pnpm check:size` |

Measured on b686a6f0, 2026-12-27:

- Insights shifts by 0 at 390px and 0.074 at 1280px, with every answer held for 250 ms as `steady-loading.spec.ts` does (a temporary test, removed). So the limit of 0.1 holds today, with little room at 1280px.
- The snapshot comparison above. The backend's `openapi.json` is the same file at c1dcfa08 and at its `main` (1557e453).

Domain skills: test-driven-development, a11y-debugging (the browser check), humanizer (the words) and verification-before-completion apply. dataviz and frontend design: not applicable, because there is no new chart or look. Django, email, payments and authentication: not applicable.

## Holds

The PR stays open with green checks until all three are true:

1. #999 is merged. Done on 2026-12-28.
2. backend#893 is live in production.
3. The published Privacy Policy on openpb.org describes age group and division standing. The exact words are in [a comment on #778](https://github.com/openpickleball/frontend/issues/778#issuecomment-8159979797), fitted to version 32 (#986). Whether they go into version 32 is Brad's choice.

Merging doesn't change the live app. A `v*` tag does. A human merges it.
