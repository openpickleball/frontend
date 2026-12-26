# Show how each match changed your rating (issue #921)

**Status:** done. Step 2 waits for a release (see its Decisions). `plans/match-rating-explanation/` changes what the match page says for a match that counts and has no change.

Risk tier: High. It alters what every match row and the match page say, adds a small read after an action (async), and touches more than a few files. The code itself is small.

Domain skills: none apply (Svelte UI text; no Django, API, auth, payments or email work). Follow `app/AGENTS.md`.

## Goal

A player sees on each of their own matches how it changed their rating, also when it did not. Step 1 is your own matches and the match page (#929). Step 2, other players' profiles and the preview, has its own part below.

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

- [x] Your own matches and the match page (#929)
- [x] Other players' profiles and the preview, after backend#787 (step 2 below)

## Decisions

- 2026-12-23, maintainer (#921): every match shows its change, with the texts above.
- The line follows the backend's `rating_change` and the match's status only. A held match is confirmed or pending, so its text follows from that.
- 2026-12-23: a null from the read after an action reads "Rating change not available", as the issue's table asks, because null can mean "not rated yet". The page doesn't ask again by itself.

---

# Step 2: another player's profile and the preview of your own

Risk tier: High. The API contract changes, existing rows say something new about other players, and more than a few files change (most of them mocks and types). No security check is in the app: the backend decides who gets a change (backend ADR 0156).

Domain skills: none apply (Svelte UI text, TypeScript mocks). Follow `app/AGENTS.md`.

backend#787 is merged to backend `main` (backend PR #793, 3ae5e638), and is in no backend release yet. Each item of `GET players/{code}/matches` is now a `PlayerMatchOut`: a `MatchOut` plus `rating_change`, the listed player's change, never the viewer's. How this step goes live is under Decisions.

## Acceptance criteria (step 2)

1. On another player's profile (`/players/{code}`), and on the preview of your own, each row of "Matches" has the rating line of `ratingLine`, with the listed player's change as sent, in the same texts and colors as step 1. The viewer's own part in the match changes nothing: the line shows when they did not play, and it is the listed player's change when they did.
2. Null on a confirmed match reads "Rating change not available", never "No rating change". The app never says why, also when the player themselves would see a change.
3. An answer without the field (`undefined`, today's production) shows no line and no label on those rows.
4. The "Matches" section there has one Demonstration label after its title, only when a row shown carries a change the backend marks as a demonstration. It is the shared `DemonstrationBadge` without `yours`, so with the pilot setting on it says what the label means for any player. "Recent matches" on Home keeps `yours`. The label also comes when only a page read with Show more has such a change.
5. Organizer's lists, the match page and your own lists stay as step 1 left them.
6. The API snapshot is the backend's `openapi/openapi.json` at 3ae5e638 (at 99343606 after the merge of `main`, which has frontend#895's newer one), by the procedure in `app/src/lib/api/README.md`, with the generated types. The mocks answer `GET players/{code}/matches` as ADR 0156 says: the listed player's change; null for a match that does not count now; null for anyone but the player when another player in the match has an inactive account, where the viewer's own player counts as shown; and `view_as=signed_in` as another signed-in player gets it.
7. What else the snapshot brings is limited to what the types need, with nothing new on any screen (list below).
8. At 320px with 200% text the profile doesn't scroll sideways, and at 320px the title, the label and the count of "Matches" don't overlap.
9. `app/AGENTS.md` says the above and no longer says that those rows have no line. #778 gets the wording note. The policy pages don't change.

## Files that change (step 2, under `app/`)

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: already pulled in this worktree, uncommitted.
- `src/lib/features/matches/format.ts`: `ratingLine(match, side = match.viewerSide)`: the side of the player whose line it is. Null when `side` is null. The rest of the table is the same.
- `player-match-row.svelte`: draws `ratingLine(match, side)` for the row's `player` (`side` is there already, from `sideOf`), never in an organizer's row. The `ratingChange` prop goes: with no exception left it says nothing. Update its callers and comments.
- `player-matches.svelte`: the label no longer depends on `linkRows`, only `yours` does.
- `src/lib/domain/mappers.ts` (a DTO type for `PlayerMatchOut` and its page), comments in `models.ts` (`ratingChange` is the listed player's in a player's list), `services.ts`, `match-extras.svelte`, `features/matches/index.ts`.
- Mocks: one function gives the change a match made to one player, by their code, and both `myMatchOut` and a new `playerMatchOut` use it. `ratingDelta` stays Tamsin's, because the e2e tests set it. Other players' changes go in a new optional field by player. Today `myMatchOut` sends Tamsin's change to any viewer, which is wrong: fix it here. Give Oren's matches at least a rise, a fall, a 0 and a null among the 7 a visitor sees. Where `RATING_HISTORY` names a match, don't contradict it more than today.
- Mocks and tests the snapshot's other changes touch: `public_card` is gone from the privacy settings, the data export's `format_version` is "7", and community groups have `count` that can be null and new fields (`note`, `size`, `median`, `middle_low`, `middle_high`), all null in the charts the app shows.
- `features/community/match-charts.ts`: `toRoundedCount` takes null and throws, as for any other broken count. The charts the app shows always have a count, and the app never shows `ratings_by_age` or `ratings_by_division` (frontend#801).
- Tests beside each file, `pilot-rating.svelte.test.ts`, `e2e/players.spec.ts`, `e2e/profile-preview.spec.ts`, `e2e/large-text.spec.ts`, and `app/AGENTS.md`.

## Order of work (step 2)

1. The snapshot, the types, and what they need in the mocks, tests and `match-charts.ts`, so `pnpm check` is clean. One commit.
2. The mocks for `GET players/{code}/matches`, with tests.
3. `format.ts`, the row, the section, with tests. Then e2e.
4. Comments and `app/AGENTS.md`.

## Risks (step 2)

- Showing the viewer's change on another player's row, or the other way round: the row reads the listed player's side, and the mocks give each player their own number, so an e2e test on a match both played in tells them apart.
- "your" in the label's explanation beside another player's ratings: tested with the pilot setting on.
- Existing tests that say these rows have no line or label contradict criterion 1 and 4, and change. No other assertion does.
- Not chosen: words that explain a missing change, a link to the match, a line in Simple view's player page (it lists no matches), and the change in Compare.

## Proof (step 2)

- `format.test.ts`: `ratingLine` with a side the viewer is not on, with `viewerSide` null, and with a null side.
- Component tests: a row on another profile with each text of step 1, `undefined`, and a viewer who did not play; the organizer's row with none; the section's label on a profile, with none for null, `undefined` and a change that is no demonstration, and after Show more; the pilot words; the 320px layouts.
- Mock tests: each rule in criterion 6, over the API client.
- e2e: Oren's profile (a rise, a fall, 0, null, one label) and a match both played in; your preview; 200% text at 320px and 390px in both themes.
- Live drive: another profile, your public profile, Home, Matches, a match page and an organizer's Event at 320px and desktop, both themes; the same with `rating_change` taken out of the answers.

Measured on the default branch (63f34259): with the snapshot alone, `pnpm check` has 17 errors in 10 files, all in mocks, tests, `match-charts.ts` and `rating-spread.ts`, listed above by cause.

Run on 2026-12-23: the full gate passed, and the live drive covered the pages above with and without `rating_change`, and a failed read of the matches. Two tests changed beyond the ones in Risks. The test of the 8px above a row's tags uses an organizer's row now, because a disputed row on a profile has a "Not rated" line between the two. The test in `e2e/players.spec.ts` that counts Oren's Demonstration labels expects two, one per section.

The defect in the mock's `myMatchOut`, with the corrected test on the mock before the fix: both sign-ins answer 200, then the check on Oren's read fails, because he gets Tamsin's change.

```
× is Tamsin's for Tamsin, and never Tamsin's for her partner
AssertionError: expected [ 0.05, 0.05 ] to not include 0.05
❯ src/lib/mocks/my-rating-change.test.ts:46:23
  46|   expect(partner).not.toContain(0.05);
```

## Decisions (step 2)

- 2026-12-23, maintainer: other players' profiles show the change for singles and doubles, also with what a doubles change can reveal about gender division (backend ADR 0156). The note for the Privacy Policy goes to #778.
- 2026-12-23, maintainer: the pull request is held until the backend release is live.
- 2026-12-24, maintainer: the hold on the pull request is lifted. A merge to `main` doesn't deploy the app. The backend release goes to production before the app release on 2026-12-26. A backend deploy also builds the app from `main` (`app/README.md`, "Releases"), so this step can go live with the backend release itself. An answer without the field shows no line (criterion 3).
- 2026-12-23, maintainer: the frozen test `app/src/lib/mocks/my-rating-change.test.ts` may be corrected, only in its `signedIn` helper. It signed Oren in while Tamsin was signed in, which the mock refuses with a 409, so it read Tamsin's data twice and no fix could make it pass. The helper now signs out first and checks for a 200. The assertions are the same.
- 2026-12-23, maintainer: the Gender switch on Profile visibility keeps its text. That a hidden gender division can sometimes be worked out goes only into the note on #778.
