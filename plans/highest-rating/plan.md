# Highest rating on Insights

**Status:** done, with the PR waiting on Holds below. Brad approved the plan on 2026-12-26 (frontend#365), then decided the same day that a highest rating needs a reliability of 60 or more (openpickleball/backend#866). This version has both.

Branch: `issue-365-highest-rating`, with `main` as the PR's base. It was stacked on `issue-982-estimated-rating` (PR #998), whose API types this needs, until #998 merged on 2026-12-27.

Issue: frontend#365. Risk tier: **High**. It only reads data, but an own view that leaks into the preview would show dates others may not see, layout at large text can't be checked by a unit test, and it touches more than a few files (two raises from Low).

Brad's choices (2026-12-26, on the issue): **1a** a new "Highest rating" section on Insights, right after Rating history. **2a** both highs, as one line when they are the same. **3a** the 0 to 100 reliability number beside them, only there.

## Goal

On any player's Insights, a player sees the highest rating of the last 12 months and the lifetime high in the picked format, as the backend sends them.

## The API

`GET /api/v1/players/{code}/peak-ratings` (`get_player_peak_ratings`, backend#417 and backend#868, ADR 0079), with `view_as`. The snapshot from #982 (backend v0.3.0) has it, with the new required `minimum_reliability`, so this work changes no schema or generated file. Production's API document had both on 2026-12-27.

- `peaks` is keyed by rating format. Each has `window_peak` (or null) and `lifetime_high`, and each of those has `rating`, `reliability`, `reached_on` (or null) and `demonstration`.
- The backend leaves out every match after which the player's reliability was under `minimum_reliability` (now 60). The app applies no minimum and keeps no 60: it prints the number sent.
- With no highest rating in any format, `peaks` is `{}` and `replay` is null.

One answer holds every format, so a format pick sends no new request.

## Acceptance criteria

1. "Highest rating" comes right after Rating history on Insights, on your own page, another player's and the preview, before "Your chance in a match". It is nowhere else: not on Home, a profile, Rating history, Partners, Compare or Simple pages.
2. It follows the Doubles and Singles switcher with no new request. Other formats in the answer (mixed, men's, women's) are never shown.
3. It shows the states in the table below, with every value as sent. Nothing is worked out from the history, the current rating or the other high.
4. Each high shows its rating to two decimals, "Reliability N out of 100" as a whole number, and "After a match on 4 Oct 2026" only when the API sent a date. A missing date has no words about why.
5. One request per page load. In the preview it has `view_as=signed_in`, and your own answer never shows there. Nothing is read before the page knows whether it is the preview.
6. One Pilot rating label, only when a high shows and the backend says it is a demonstration. Its text says "your" only on your own view.
7. No sideways scroll at 320 and 390 with 200% text, in the standard and Simple layouts and both themes. Checked at 320, 375 and 1280.
8. Sign in and Home stay within 203 and 228 KB, with the limits unchanged (202.0 and 227.5 before this work).
9. The 0 to 100 number of a rating appears in no other place in the app.
10. The minimum in the empty text is `minimum_reliability` as sent. No app file outside the mocks and tests holds a 60 for it.

## What it shows

| The API's answer for the picked format | The section |
| --- | --- |
| Both highs, different | "Highest in the last 12 months" and "Lifetime high", each with rating, date and reliability |
| Both highs the same (rating, reliability and date all equal as sent) | One: "Lifetime high, reached in the last 12 months" |
| `window_peak` null | "Highest in the last 12 months": "No match from the last 12 months counts here yet." Then the lifetime high |
| The format is missing, or `peaks` is empty | "No highest Doubles rating yet. It needs a match that leaves the reliability at 60 or more. A new match can take up to about a week to count here." The 60 is `minimum_reliability` as sent. No label. The same words on every page, with no "your" |
| 404 (an older backend, an unknown code, an inactive account) | No section, no message |
| Failure, offline, too many requests | `StatsAlert` with Try again, in this section only: "Highest rating didn't load." / "Highest rating needs a connection." |
| Still loading | The page's own loading state. After Try again, or when another account signs in on the open page, a line in the section: "Loading highest rating…" |

- `window_days` of 365 reads "the last 12 months". Any other number reads "the last N days". The label never assumes 12 months.
- Equal ratings from two different matches keep two lines, because their date and reliability differ. The same goes for two ratings that only round to the same two decimals.
- With at least one high, a note under it: "A new match can take up to about a week to count here. Reliability, from 0 to 100, is how settled the rating was right after that match." The empty state has its own text, above, and no note.
- A highest rating is never shown as zero, and never filled from the current rating. The app says nothing about a missing mixed, men's or women's format, because the viewer may not be allowed to see it.
- "No match from the last 12 months counts here yet." is also true when there are matches but none reached the minimum. It never says that the player has not played.
- Copy never says why a high went down, that a match was disputed or voided, "peak", "best", "accurate", "trust" or "confidence", and never advises on divisions.

**Other players.** The API answers every signed-in player with the same ratings, players aged 13 to 17 included, as for current ratings. Dates go to the player. Others get one only on singles, when they can see the opponent's ratings. The app sends `view_as` in the preview, shows what comes and copies no rule. Choice 1a says "any player's Insights", so this is decided.

**Screen reader.** A region named "Highest rating" with an `h2`, then a `dl`: the label, the rating, the date, the reliability, as separate text with no symbols between them. No live region: the page's own loading status covers it. After Try again, focus goes to the section, as in the recaps.

**Layout.** Two `dl` groups, one column on a phone and two from `@md`, in plain text as Stats draws figures, with no tiles, ring, color, arrow or comparison with the current rating. Insights has no Simple version, but opens inside the Simple layout, where the section is the same.

## Files that change

All under `app/`.

New, in `src/lib/features/players/`:

- `highest-rating.ts`: `toPeakRatings(dto)` (code, `windowDays`, `minimumReliability`, and Doubles and Singles only, each with `windowPeak` or null and `lifetimeHigh`), `highestRows(peaks, format)`, the labels and the words. Pure.
- `highest-rating-services.ts`: `fetchPeakRatings(code, { api, viewAs })` through `nullOn404`. Apart from `services.ts`, which Home downloads.
- `highest-rating.svelte`: the section. Props `view`, `format`, `yours`.
- Tests for each, and `highest-rating-testing.ts` with made-up answers.

Changed:

- `own-insight-view.svelte.ts`: the fetch gets the player's code (`(player: string) => Promise<T | null>`), so this read reuses its states and late-answer rules instead of a new class. The two views built on it don't change. Its comment says that a read about any player may use it.
- `types.ts`, `index.ts`.
- `src/routes/players/[code]/insights/+page.svelte`: the view, given to `PlayerProfile` with the history as `section={combineSections(series, highest)}`, so the page waits for both and nothing jumps when a 404 leaves the section out. `<HighestRating>` right after `<PlayerRatingHistory>` in the `history` snippet. An effect on the signed-in account reads `highest` again for another account, and clears it for none. Its test is `insights-account-change.svelte.test.ts` beside the page.
- Mocks: `handlers/highest-rating.ts` and one line in `handlers/index.ts`, after the OPEN handlers so their gates run first. Fixed made-up answers with a fixed window and `minimum_reliability: 60`. Every reliability in them is from 60 to 100. The mock follows the backend's rules on dates, `view_as` (`readViewer`), other formats (`showsCategories`) and the 404 (`isListed`). `missing` mode leaves the route to the backend. The players:
  - Tamsin: Doubles with two different highs, no Singles (her Singles never reached 60). Her women's doubles (reliability 40) has none.
  - Oren: Singles and Doubles, so another player's page shows a Singles date (his opponent is active) and no Doubles date.
  - Bea: Singles with one match as both highs.
  - Everyone else: `peaks` is `{}` and `replay` is null. That covers a player with a rating and no highest rating, such as the ranking players, which is a true state until the next recalculation.
  - No match in the window: made-up answers in the component tests and one e2e test, unless a fixture player fits.
- e2e: new `highest-rating.spec.ts`. Lists that must change: `read-once.spec.ts` (one `peak-ratings` read), `profile-preview.spec.ts` (`/peak-ratings` in the Insights reads), `match-chance.spec.ts` (section order), `large-text.spec.ts` (wait for the section on Insights). `a11y.test.ts` has no Insights page, so the new spec runs axe on the section itself.
- `pilot-rating.svelte.test.ts` (the label), `mocks/preview.test.ts` (the read joins `READS`, and its count in the comment), `mocks/handlers/index.test.ts` (left to the backend in `missing`). The mock's own tests go in `mocks/highest-rating.test.ts`, as for the match map.
- `players.spec.ts` ("shows reliability only inside the rating tiles") lists where Insights may show reliability. The new section joins that list, and nothing else in the test changes.
- Any other test that lists the reads or the sections of Insights and fails because of the new one. Change only the list.
- `player-detail.svelte`, `player-profile.svelte` and `index.ts`: comments only, where they described the old rule on reliability or what Insights shows.
- `app/AGENTS.md` (also the lines on `OwnInsightView`, the meter's exceptions and where Your chance in a match comes, which this work made untrue):
  - The reliability bullet: "Highest rating on Insights (frontend#365) is the one place that shows the 0 to 100 number, because a highest rating has no level: the engine doesn't report whether a rating was established after one match (backend ADR 0079). Never show the number elsewhere, and never work out a level for a highest rating."
  - The Pilot rating label list: add "Highest rating".
  - The Insights bullet: a short part on the section, its states, `view_as`, the dates, the one-line rule, and never filling one high from the other, the history or the current rating.
- This plan: status, steps and decisions, in the same PR.

Not changed: the API snapshot and generated types, the rating history chart, the tiles, "About these ratings", `check-size.mjs`, the policy pages.

## Order of work

- [x] 1. `highest-rating.ts`, its types and the service, test first.
- [x] 2. `OwnInsightView` passes the code to its fetch. The Milestones and Opponents tests pass unedited.
- [x] 3. The mock and its tests, checked against the backend's rules in `apps/ratings/peaks.py`.
- [x] 4. The section, each state in component tests.
- [x] 5. The Insights page, then the e2e spec and the lists above.
- [x] 6. `app/AGENTS.md`, then the full gate and `pnpm check:size`.
- [x] 7. Live drive at 320, 375 and 1280, both themes, both layouts, 200% text, keyboard only.

## Risks

- **Your own dates in the preview.** The view loads through `PlayerProfile`, which waits until it knows whose page it is and loads again when the preview changes. The page itself loads it only when the signed-in account changes, and never in the preview. An e2e test checks the request and that a doubles date on your own page is gone in the preview.
- **Every Insights visit waits for one more read.** It runs beside the others, and the backend measured about 4 ms for its query. A slow or failed one can only show this section's error, but a hanging one holds the page, as the history and Stats do today.
- **Download size.** On #982's head, 8900dc5d: Home 227.5 of 228 KB, Sign in 202.0 of 203, Insights 270.9 (no limit). Nothing here is imported by Home. If shared chunks still push Home up, save the bytes in this PR and don't raise the limit.
- **A high under the current rating looks like a fault.** The note says that a new match can take about a week. A match that leaves the reliability under the minimum can also raise the current rating alone.
- **The minimum as text.** `minimum_reliability` is a number such as `60.0`, which prints as 60. A later 62.5 prints as 62.5, not rounded.
- **After the backend release nobody has a high until the first full recalculation.** Everyone sees the empty state until then. It is true, and the release notes can say it.

## Overlaps

- #981 (match map) and #983 (try a score), named in the first version of this plan, are merged and in this branch.
- **#998 (estimated rating, #982)** was this branch's base. It is merged and in this branch.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 2, 5 | e2e: the order on all three pages, a format pick with one request, `view_as` in the preview |
| 3, 4 | unit tests for each row of the table, 365 and other window lengths, equal and nearly equal highs. Component tests for what shows and what doesn't |
| 5, another account on the open page | `insights-account-change.svelte.test.ts`, which renders the route's page |
| 6 | component: the label with a demonstration, without one, and in the empty state, in both wordings |
| 7 | `large-text.spec.ts`, axe on the section in both themes, live drive |
| 10 | unit: a made-up minimum other than 60 (62.5) shows in the empty text |
| 8 | `PUBLIC_API_MOCK=off pnpm build && pnpm check:size` |
| 9 | the existing "out of 100" checks on the chart, change list, rankings and Stats stay unedited |

Measured on 8900dc5d: `grep -rnE "out of 100" src e2e` (generated files left out) finds only tests that say it must not show, so no app file shows the number today.

Domain skills: test-driven-development and verification-before-completion for the implementer. Frontend design: not applicable, because every part is an existing pattern. Django, Python, payments and email: not applicable.

## Holds

The PR stays open when its checks pass, until both are true:

1. Privacy Policy version 32 (PR #986) is live on openpb.org. It describes the highest ratings. Merging #986 publishes it, because the `open-sites` app deploys on every push to `main`. #986 has its own hold, which puts the backend release that asks players to accept version 32 before it.
2. The backend release with backend#417 and backend#868 is live in production. On 2026-12-27 production's API document had the route and `minimum_reliability`, so this looks met. Whether the first full recalculation has run there was not checked.

Two holds are over: the #954 merge freeze, and the wait for #998 (#982), which merged on 2026-12-27, before version 32 was live.

Merging this PR doesn't change the live app. A `v*` tag does.

A human merges it.

## Privacy Policy (for #778, not in this PR)

Nothing new is stored in the browser. Version 32 (#986) has the wording on both highs, their reliability, the minimum and who sees the date, so nothing is left to add to #778.

## Decisions

- Brad, 2026-12-26: 1a, 2a, 3a (above).
- "The same" means the whole entry as sent, not the rounded number, so one line never hides a second match.
- The section waits with the page, not on its own, because it sits between two sections that do.
- Brad, 2026-12-26: a highest rating needs a reliability of 60 or more, applied by the backend. The texts it changes are from the comments of 2026-12-26 and 2026-12-27 on the issue.
- The minimum shows only in the empty text, where it explains what is missing. With a high on the page every reliability shown is over it already.
- When another account signs in on the open page, the page reads the highest rating again, because the first player's dates are theirs alone. The preview is left to `PlayerProfile`, which reads again by itself. The page's other reads behaved this way before, so they are out of scope here.
