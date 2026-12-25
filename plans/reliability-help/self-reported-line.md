# Say what self-reported matches can't do, in the reliability help

**Status:** active

Issue: frontend#576 (wording only). Branch `issue-576-self-reported-line`. The PR says "Refs #576", not "Closes": the next step from openpickleball/backend#567 stays in the issue. The first part of the help is in `plan.md` beside this file.

Risk tier: Low. One sentence replaced by another in one constant, which unit and component tests pin. No behavior, API or layout change.

Domain skills: superpowers:test-driven-development, invoke. Frontend design, impeccable and Svelte docs, not applicable because no markup, style or component changes. Backend, Django, data, payments and email skills, not applicable because only `app/` copy changes.

## Goal

The "About these ratings" popover stops saying that the rules for players with only self-reported matches "will tighten later", which is untrue once the backend runs engine 1.1.0 (openpickleball/backend#843) and ratings are recomputed (openpickleball/backend#418). It says the rule instead.

## Acceptance criteria

1. **What raises reliability** reads: "It goes up with play. Matches from a tournament, a league or verified recreational play count more than self-reported matches. Playing with and against different people also helps. Self-reported matches alone never bring a rating to Reliable."
2. **What lowers reliability** reads: "It goes down slowly during a break from play."
3. The other terms, their order, the link and every other text a player sees do not change.
4. "tighten later" is in no file under `app/src` except the generated API types and the schema snapshot (`src/lib/api/`), which are not player-facing and change with the next schema update.
5. The new text has no number or threshold and none of the words the wording check bans.

## Files that change

- `app/src/lib/features/players/ratings.ts`: `RATING_TERMS.raises.text` and `RATING_TERMS.lowers.text`.
- `app/src/lib/features/players/ratings.test.ts`: the two exact texts.
- `plans/reliability-help/plan.md`: a line under Decisions that points here. Its acceptance criteria stay as the record of the first PR.

## Order of work

1. Change the two expected texts in `ratings.test.ts`. Run it and see it fail on the old text.
2. Change the two texts in `ratings.ts`. Run it and see it pass.
3. Add the line to `plan.md`.
4. The full gate.

The changed expectation and the copy go in one commit: this is a planned change of wording, not a defect, so there is no test to freeze.

## Risks

- **Live too early.** The PR is held until a backend release with engine 1.1.0 is live and ratings have been recomputed. A backend deploy and an app release tag both publish frontend `main`, so an early merge can put the wording live before the recompute.
- **Not approved.** The sentence comes from a suggestion on the issue. Brad has not approved it, and the PR says so.

## Decisions

- **The sentence is true of the backend's level.** `reliability_level` (`apps/ratings/reliability.py`) says `reliable` only for an established rating, and the engine needs 3 matches from a tournament, a league or verified recreational play for that. That was already so on engine 1.0.0. The new cap in 1.1.0 changes only the 0 to 100 number, which the app does not show. But 1.1.0 also makes the same two teams share one limit on repeated self-reported matches across the doubles formats, so the recompute can move ratings, and a level could drop. So merging early would not make the new sentence false: it would take away the warning that reliability may drop before the recompute.
- **It moves to "What raises reliability".** The old sentence was about a drop, so it sat under "What lowers reliability". The new one is about how far reliability can rise.
- **No "3 matches".** The rules in #576 allow no threshold in the copy.

## Proof

- Criteria 1, 2: `ratings.test.ts` pins both texts. `ratings-card.svelte.test.ts` and `ratings-card-tile.svelte.test.ts` read them from the constant in the open popover.
- Criterion 3: `ratings.test.ts`, `rating-terms.test.ts` and `e2e/home-ratings.spec.ts`, unchanged apart from the two texts.
- Criterion 4: `grep -rn "tighten later" app/src`. On `origin/main` (b1282f30) it finds `ratings.ts`, `ratings.test.ts` and files under `src/lib/api/`, and nothing else.
- Criterion 5: `ratings.test.ts` ("has no number or threshold of our own") and `reliability-copy.test.ts`.
- No live drive by the implementer, because the tests cover the change. The verifier opens the popover.
