# Plan: Say why a match changed your rating, on the match page (issue #769)

**Status:** done. Approved by the maintainer on 2026-12-26. The pull request waits for two releases (see Hold).

Risk tier: High. No forced trigger applies. It starts at Low and goes up for a changed API contract, for altering what the match page says, for touching the read after an action (async), and for more than a few files. The code itself is small.

Domain skills: none apply (Svelte UI text; no Django, API, auth, payments or email work). Follow `app/AGENTS.md`.

## Goal

A player who opens a match reads why it changed their rating, in the backend's own words, beside the change. The backend part is openpickleball/backend#856 (ADR 0166).

## Acceptance criteria

1. The match page's "Your rating" shows `rating_change_explanation` exactly as sent, as its own paragraph under the change. The app never builds, shortens, joins or checks a sentence.
2. The states, for the signed-in player's own match:

   | Change | Text | The section shows |
   | --- | --- | --- |
   | Sent | Sent | The change as today ("Rating +0.04"), then the text |
   | Sent | "We can't explain this change." | Both, the same way |
   | Null | "We don't have a rating change to show for this match." | The text only, without "Rating change not available" |
   | Null | Null | No change and no text. Today's status line stays: "Not rated" (pending, disputed, voided), "Rating change not available" (confirmed, on hold). Decision 1 |

3. An answer without the field (a list's copy in the cache, an action's answer, a backend from before #856) looks as it does today.
   A list's copy that lands after the page's own read keeps the page's text, but only with the same status and the same change. Otherwise the copy shows as it is, without a text (criterion 4).
4. After Confirm, a vouch, a withdrawn dispute or a dispute that changed nothing, the one read that brings the change brings the text of the same answer. The two are never from different answers.
5. A match that is voided by a correction loses its text together with its change in the cache.
6. The Pilot rating label's rule doesn't change: only with a change that the backend marks as a demonstration. The text alone brings no label.
7. Rows (Home, Matches, profiles), an organizer's view and a viewer who did not play stay as they are. No row shows or names the text.
8. Nothing scrolls sideways at 320px with 200% text, in both themes.
9. The API types match backend `main` at 1d83a1f0. `pnpm check:size` passes with the limits unchanged.

## Files that change (under `app/`)

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: from the backend's `openapi/openapi.json` with `pnpm api:pull` and `pnpm api:gen`. `BACKEND_DIR` points at a copy of `origin/main` in a scratch directory. The snapshot also brings the types of the match map and the rating simulation (#920, #806), which nothing uses yet.
- `src/lib/domain/mappers.ts`: `MyMatchPageDto` (`MyMatchPageOut`). `toMatch` maps `rating_change_explanation` to `ratingExplanation` only when the field is in the answer, as it does for `rating_change`.
- `src/lib/domain/models.ts`: `ratingExplanation?: string | null` on `Match`, and the comment on `ratingChange` (the own change comes from the newest calculation and can differ from the rating history).
- `src/lib/features/matches/components/match-rating-change.svelte`: draws the text. The line is left out when the change is null and there is a text. The paragraph is `max-w-md`, in the normal text color, with no color for a rise or a fall.
- `src/lib/features/matches/components/match-view.svelte`: `readRatingChange` keeps both fields of the answer. `withOwnText` keeps the page's own text when a list caches its copy of the match later.
- `src/lib/features/matches/cache.svelte.ts`: `markCorrected` sets both to null.
- `src/lib/mocks/`: a `myMatchPageOut` for `GET matches/{code}` only. `rating_change_explanation` follows the rules of the backend's `explanations.py`: null when the match does not count now, the "don't have" text with no change, the "can't explain" text while another player is inactive, and otherwise the sentences from the fixture's `expectedShare`, the score and the change. A small copy of those rules, in a file of its own, keeps the text in step when a test edits the change.
- Tests beside each file, `e2e/matches.spec.ts`, `e2e/large-text.spec.ts`.
- `app/AGENTS.md`: the bullet "What a match did to a rating", and the label bullet's words on the match page. PR #979 edited the label bullet too. This branch was rebased on it and keeps both edits.

`ratingLine` and `rowLabel` don't change.

## Order of work

1. Schema and generated types, then the mock (`pnpm check` is red between the two).
2. Mapper, model and cache.
3. The section, then the read after an action.
4. e2e, `AGENTS.md`, the full gate, `pnpm check:size`, the live drive.

## Risks

- **First download.** Home is at 227.6 of 228 KB and Sign in at 202.2 of 203 KB on `main` (measured, below). The mapper is part of Home. If it goes over, find the bytes elsewhere in this change. Don't raise the limit.
- **A page that opens from a row** has the list's copy first, with no text, and gets the text when its own read lands. The Details below move down by a few lines then. This is as for any field only the page has.
- **Right after Confirm** the backend may not have rated the match yet, so the text can be "We don't have a rating change to show for this match." until the match is read again. Today it is "Rating change not available" there. The page still asks once only.
- **Two numbers for one match.** The match and the rating history can differ after a recalculation (ADR 0166). The app adds no words about it.
- **Existing tests that change:** where the match page says "Rating change not available" for a match that counts and has no change (`e2e/matches.spec.ts`, one of the three cases of "says ... on Home, Matches and the match page", and the same text in `e2e/large-text.spec.ts` if used there). They then expect the backend's text on the page. The rows keep their words.

## Not done here

- The text on rows: the lists don't carry it.
- The match map (#920) and the score simulation (#806).

## Hold

The pull request waits for the backend release that has `rating_change_explanation` on `GET /api/v1/matches/{code}` (after v0.2.0), and for the app release that the order in #954 ends with (step 7 there).

## Proof

- Criteria 1, 2, 3, 6, 7: `match-rating-change.svelte.test.ts` (each state, the text word for word, no label with the text alone, nothing for a viewer who did not play), `mappers.test.ts`.
- Criterion 4: `match-view-rating-after-action.svelte.test.ts`, with the late-answer cases for the text too.
- Criteria 3 and 4, a list that answers after the page's own read: `match-view-late-list.svelte.test.ts`.
- Criterion 5: `cache.test.ts`.
- The mock: every state in the table under criterion 2, and the ADR's example sentences for a gain, a loss, a win that lowers and a loss that raises a rating.
- Criteria 1, 2, 4, 7, 8: e2e in the two specs.
- Live drive (High): a gain, a loss, no change, an inactive player, pending, disputed, voided and held, Confirm and Withdraw, a failed read, an answer without the field, at 320, 375 and 1280, in both themes.

Measured on `origin/main` (09fc1c4f), 2026-12-26:

- `PUBLIC_API_MOCK=off pnpm build`, then `pnpm check:size`: /account/login 202.2 of 203 KB, / 227.6 of 228 KB.
- With only the new snapshot and types: `pnpm check` has 1 error, in `src/lib/mocks/handlers/open.ts`, line 193, because the mock's answer has no `rating_change_explanation`.

Measured on this branch, 2026-12-26: `pnpm check:size` has /account/login at 202.2 of 203 KB and / at 227.5 of 228 KB. The live drive showed every state in the table with no sideways scroll.

## Decisions

- 2026-12-26, maintainer: the plan is approved.
- 2026-12-26, maintainer (1): a match that doesn't count now keeps today's status line, which #921 added on purpose, with no explanation. The section is not left out.
- 2026-12-26, implementation: a made-up match with a change but no `expectedShare` gets the "can't explain" text in the mock. A guess at the share could contradict the change.
