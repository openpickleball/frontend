# Show what would bring a rating to Reliable

**Status:** active

Issue: frontend#576 (the last part). Branch `issue-576-reliability-next-step`. The PR says "Closes #576". The first part of the help is in `plan.md` beside this file. The new line on self-reported matches is a PR of its own (#972).

Risk tier: Medium. A new optional read of an API field with several null states, a full schema update that brings other changes with it, and copy that must not promise anything. Raised from Low for the changed API contract and the number of files.

Domain skills: superpowers:test-driven-development, invoke. context7 (Svelte 5), only if the implementer needs an API the repo does not already show. frontend-design, impeccable and dataviz, not applicable because the change adds text to an existing popover and no visual design. Django, email, payments and authentication skills, not applicable because only `app/` changes.

## Goal

On their own Home, a player whose Doubles or Singles rating is not yet Reliable reads in "About these ratings" about how many more matches would get it there, as the backend estimates it (openpickleball/backend#567, `reliability_path`).

## Acceptance criteria

1. On the player's own Home, the popover has one term for each Doubles or Singles rating with a next step, right after that format's own term (or in its place, when the format has none). The term is "Next step for Doubles" or "Next step for Singles".
2. Its text, with both counts and verified matches needed: "About 8 more matches with new partners and opponents to reach Reliable, or about 15 with the same people. Of those, at least 3 must be from a tournament, a league or verified recreational play. This is an estimate for league matches, best of 3 games to 11. Other matches can count for more or less."
   - Singles says "with new opponents" and not "new partners and opponents".
   - A count of 1 says "About 1 more match".
   - With only the new contacts count: "About 8 more matches with new partners and opponents to reach Reliable."
   - With only the same contacts count: "About 15 more matches with the same people to reach Reliable."
   - With `verified_matches_needed` 0, the "Of those" sentence is left out.
   - The last two sentences are always there when a count is. The kind of match, `best_of` and `game_target` in them come from `assumed_match`.
3. There is no next step when: `reliability_path` is null or missing (a rating not updated since the backend release, or an older backend), the level is `reliable`, `connectivity_capped` is true, or both match counts are null with no verified matches needed. With both counts null, not capped, and verified matches needed, the text is only "At least 3 more matches from a tournament, a league or verified recreational play to reach Reliable." A match count of 0 on a rating that is not Reliable is treated as null.
4. Another player's profile and the preview of your own never show a next step, whatever the backend sends.
5. Every number is shown as sent. Nothing is added, subtracted or compared with a threshold, and `target` is not kept in the app's own types (hard rule 2).
6. The text has none of the words the wording check bans, and that check covers the new text.
7. The API snapshot and generated types match backend `main` at `e78894ea`, and `pnpm api:gen` gives no diff.
8. The tiles, the meter, the four reliability terms, the link and Simple Home do not change.

## Files that change

- `app/src/lib/api/schema/open.json` and `app/src/lib/api/generated/open.d.ts`: `pnpm api:pull` with `BACKEND_DIR` set to a directory outside the repo that holds the backend's `openapi/openapi.json` at `e78894ea`, then `pnpm api:gen`. It also brings the new `stats/performance` route and new descriptions, which the app does not use.
- `app/src/lib/features/players/types.ts`: `ReliabilityPath` and `Rating.reliabilityPath?: ReliabilityPath | null`. Optional, so the many made-up ratings in tests need no edit.
- `app/src/lib/features/players/ratings.ts`: `toRating` keeps the fields the text uses, a pure `nextStepText(rating): string | null`, and `ratingTerms` takes whether the ratings are the player's own.
- `app/src/lib/features/players/ratings-card.svelte`: passes `yours`.
- `app/src/lib/mocks/fixtures.ts`: `demo()` sends a path, all counts 0 for an established rating and made-up counts otherwise. Any other mock that builds a `RatingOut` or `LookupRatingOut` gets the field the types now require.
- Tests: `ratings.test.ts`, `rating-terms.test.ts`, `ratings-card.svelte.test.ts`, `reliability-copy.test.ts`, `e2e/home-ratings.spec.ts`. `reliability-path-testing.ts` holds the made-up rating that three of them share, and `format-groups.test.ts` gets the field its type now requires. `services.test.ts` expects the new part of a mapped rating.
- `app/AGENTS.md`: the popover's description on Home.
- `plans/reliability-help/plan.md`: a line under Decisions that points here.

## Order of work

1. The schema update, the generated types and the mock fields the types then require, in one commit. `pnpm check` passes.
2. Red tests for `nextStepText` (each state in criteria 2 and 3), `toRating`, `ratingTerms` with and without own ratings, and the card with and without `yours`.
3. The types, `ratings.ts` and the card.
4. The wording check covers `nextStepText` in every state.
5. e2e: Tamsin's Doubles in the mocks is Reliable, so the current list of terms stays as it is. A new test sets her Doubles to `building` with a path through `window.__openMock.edit`, loads the page again and reads the new term.
6. `app/AGENTS.md` and `plan.md`.
7. The full gate, then the live drive.

## Risks

- **Reads as a promise.** The text says "about" and "estimate", and says which matches it assumes.
- **An older backend.** The live backend does not send the field yet, so `undefined` must behave as null. Then the app looks as it does today, and the merge does not have to wait for the backend release.
- **The schema update is wider than this change.** `pnpm check` and the mock tests show whether anything else depended on it.
- **Two PRs touch `ratings.ts`.** #972 changes two texts in `RATING_TERMS`. This one leaves those lines alone.
- Not done here: a next step in Simple view, on Insights, on a tile or for another player, and a link version taken from the path. The link keeps the version from `status/ratings`.

## Proof

- Criteria 1 to 5: `ratings.test.ts` and `rating-terms.test.ts` for each state, `ratings-card.svelte.test.ts` for own and other, and the new e2e test.
- Criterion 6: `reliability-copy.test.ts`.
- Criterion 7: `pnpm api:gen`, then no diff.
- Criterion 8: the current tests of the tiles, the terms and Simple Home, unchanged.
- Live drive with the mocks, at 320x568 and 1280x800 in both themes: Home with a Building Doubles rating shows the term, and the popover scrolls to its end. The same player's preview and another player's profile show none.

## Decisions

- **"Of those" is correct.** The engine never gives a match count below the verified matches needed (its `docs/behavior.md`, "Reliability path"), so the verified matches are part of the count.
- **Only your own.** The backend sends the counts for other players' Doubles and Singles too, but the next step is advice to the player.
- **The policy.** The wording for `reliability_path` is already noted on frontend#778, for the weekly batch.
- **Approved.** Brad approved the placement (the popover on the player's own Home) and the wording in criterion 2 on 2026-12-25.
- **Other assumed matches.** The engine assumes a league match today. If that changes, the text says "tournament matches", "verified recreational matches" or "self-reported matches", and "best of 1 game" for one game. Only the league wording was approved, so check the others before the engine changes its assumption.
