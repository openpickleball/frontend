# Show how each match changed your rating (issue #921)

**Status:** active

Risk tier: High. It alters what every match row and the match page say, adds a small read after an action (async), and touches more than a few files. The code itself is small.

Domain skills: none apply (Svelte UI text; no Django, API, auth, payments or email work). Follow `app/AGENTS.md`.

## Goal

A player sees on each of their own matches how it changed their rating, also when it did not. This is step 1. Step 2, other players' profiles and the preview, waits for openpickleball/backend#787, so issue #921 stays open.

## Acceptance criteria

1. Every row on Home's Recent matches and on Matches has a rating line, and so does the match page's "Your rating" section, for a match the player played in.
2. The text comes from what the backend sent, never worked out:

   | Sent | Text |
   | --- | --- |
   | A change | "Rating +0.04" or "Rating −0.03", colored by its sign as today |
   | Exactly 0 | "No rating change" |
   | Not 0, but 0.00 to two decimals | "Rating change under 0.01" |
   | Null, on a confirmed match | "Rating change not available" |
   | Null, on a pending, disputed or voided match | "Not rated" |

   Only a rise or a fall is colored. Null never reads as "No rating change".
3. A field the backend did not send (`undefined`) on a confirmed match is unknown, so it draws nothing. It never reads as "not available". On a pending, disputed or voided match it reads "Not rated", because the status alone makes that true.
4. Another player's profile, and the player's own preview, stay as they are today: no rating line and no Demonstration label. No schema, API type or mock changes for `GET players/{code}/matches`.
5. An organizer's lists stay as they are: an Event's matches, and any match the viewer did not play in (`viewerSide` null), have no rating line. So does the match page for such a viewer.
6. The Demonstration label rules don't change: a section shows it only when a row shown, or the match, carries a change the backend marks as a demonstration.
7. After Confirm, Vouch, Withdraw or Dispute on the match page, whose answers (`MatchOut`) carry no change, a confirmed match gets its line without a reload. The backend rates a match in the background after the confirm, so the line can say "Rating change not available" until the match is read again.
8. A screen reader hears the rating line of a row on Matches too (the row's name is `rowLabel`).
9. At 320px with 200% text, Home, Matches and a match page don't scroll sideways, and the longer texts wrap instead of being cut or squeezing the Event's name.
10. `app/AGENTS.md` says the above, and names what waits for backend#787 without claiming it exists.

## Files that change (under `app/`)

- `src/lib/features/matches/format.ts`: `ratingChangeLabel(delta)` gives the three texts for a number. A new `ratingLine(match): { text: string; delta: number | null } | null` holds the whole table and criteria 3 and 5. `rowLabel` ends with the line's text when there is one ("... Confirmed. Rating +0.04.").
- `src/lib/features/matches/components/match-extras.svelte`: takes the line (`rating`) in place of `delta`. Colored with `deltaClass(delta)`. Layout below.
- `match-row.svelte`: passes `ratingLine(match)`.
- `player-match-row.svelte`: passes `ratingLine(match)` only with `ratingChange`, else null. The prop keeps its meaning, so other profiles and the organizer's list don't change.
- `match-rating-change.svelte`: draws the section whenever `ratingLine(match)` is not null.
- `match-view.svelte`: criterion 7 (below).
- `cache.svelte.ts`: `markCorrected` keeps a voided copy of the old match with its old `ratingChange`. A voided match has no change, so set it to null there, or the row would say "Rating +0.04" beside "Voided".
- `cache.svelte.ts`, found in review: `rememberHolds` stores each match with a null `ratingChange`. The holds list doesn't send the field, so its copy turned a known null into "not known" and a held match lost its line.
- Comments that say otherwise: `index.ts`, `src/lib/domain/models.ts` (`ratingChange`).
- Tests beside each file, `e2e/matches.spec.ts`, `e2e/large-text.spec.ts`.
- `app/AGENTS.md`: the bullets on the Demonstration label ("nothing at all when the change is null or not sent"), on colors by sign, and wherever rows are described.

### Layout

A number stays as it is: on the right, on the line of the Event or app name. The words are longer. With an Event or app name next to them they go on a line of their own when they don't fit beside it (let the flex row wrap), so the name keeps its room. A long app name still ends in an ellipsis on one line. In a narrow container (`@max-3xs`) the text itself wraps. Tailwind defaults only.

### The match page after an action

`act()` adopts the action's answer, which has no `rating_change`. When that answer is confirmed, the player played in it and the change is `undefined`, read the match with `getMatch(code, { remember: false })` without waiting for it, and adopt only its `ratingChange` onto the answer when the read is still confirmed. Drop the read when a newer read or action started (`run`), when the page left the match, or when the account changed. A failed read leaves the section out: the change is unknown. It moves no focus and shows no toast.

The read starts after everything else the action does. A vouch reads the holds list first, and that read replaces the cached copy, with null for the change, so an earlier read could be undone. The change goes onto the copy the page shows then, which is the answer or a newer copy of it. A `gone` flag stops the read when the player left the page while the holds list was out (found in review).

In `match-view.svelte.test.ts` three stand-ins for `getMatch` wrote to the cache by themselves, which the service doesn't do with `remember: false`. With one more read they brought an old copy back, so that write is gone. No assertion changed.

## Order of work

1. `format.ts` with its tests, then the two rows and `match-extras`, then `match-rating-change`.
2. `cache.svelte.ts` (a defect: freeze its test).
3. `match-view.svelte` and its tests.
4. e2e, then comments and `app/AGENTS.md`.

## Risks

- Saying "not available" where the app only lacks the field: criterion 3, tested with `undefined`.
- The quiet read landing late, on another match or account: dropped, tested.
- Existing tests count `getMatch` calls or assert that a row has no rating line. Change only those the criteria contradict.
- Not chosen: a preview of step 2 behind a flag, new fixtures for `GET players/{code}/matches`, and a line in the Simple score check (`SimpleMatchView`), which only shows matches still waiting for an answer.

## Proof

- `format.test.ts`: a rise, a fall, 0, -0, 0.004 and -0.004, null in each of the four statuses, `undefined` in each status, and `viewerSide` null. `rowLabel` with and without a line.
- Component tests: both rows, `MatchRatingChange` (criteria 1 to 6), and rows with a long Event name, a long app name and each text at 320px.
- `match-view`: the change shows after an action; a failed or late read, and another account.
- `cache`: a corrected match's old copy has no change.
- e2e: Home, Matches and the match page with their lines; another player's profile without (exists, `e2e/players.spec.ts`); 200% text at 320px and 390px.
- Live drive: Home, Matches, match pages of each status, another profile and `?preview=1` pages, at 320px and desktop, in both themes, with 0 and 0.004 set through `window.__openMock.edit`.

Measured on the default branch (e906e28f), for "stays as today" (criteria 4 and 5): `pnpm test`, 10,391 passed. That includes `player-match-row.svelte.test.ts` ("Someone else's profile never shows it", with a match that carries a change) and `player-matches.svelte.test.ts` ("shows none on a list that is not the own list"). Both checks stay. Their made-up match had no `viewerSide` though it carried a change, which the backend never sends and criterion 5 leaves without a line, so the own-list cases now use a match the viewer played in.

## Steps

- [x] Your own matches and the match page (this PR)
- [ ] Other players' profiles and the preview, after backend#787

## Decisions

- 2026-12-23, maintainer (#921): every match shows its change, with the texts above.
- The line follows the backend's `rating_change` and the match's status only. A held match is confirmed or pending, so its text follows from that.
- 2026-12-23: a null from the read after an action reads "Rating change not available", as the issue's table asks, because null can mean "not rated yet". The page doesn't ask again by itself.
