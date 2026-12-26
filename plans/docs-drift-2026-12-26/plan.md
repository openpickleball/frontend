# Docs drift review of 2026-12-26 (issue #978)

**Status:** done

Risk tier: Low. Docs, plus a local development script that never runs in CI or production. The script is the one part the gate can't cover, so it gets a live check.

Domain skills: humanizer, optional for the new sentences. superpowers:test-driven-development, not applicable because no app code changes and the script has no tests. Django, allauth, design, chart, payment and email skills: not applicable, nothing they cover changes.

## Goal

The five items of the review are fixed, each checked against frontend `main` at 09fc1c4f and backend `origin/main` on 2026-12-26. All five are right.

## Acceptance criteria

1. `app/README.md` says that `seed_dev_data` gives every player it adds a verified login address and the password `open-dev-password`, and prints the first five logins (email and OPEN Code). The workaround for backend#195 and its snippet are gone. The live happy path uses `open-dev-password`, and says to pick two players from what `seed_dev_data` prints. "Run the whole stack" no longer says that `--seed` verifies accounts.
2. `app/scripts/dev-stack.sh --seed N` only runs `seed_dev_data`, whose own output has the logins. The verify step is gone, and the help text says what `--seed` does now. `made-up-test-password` and the verify snippet are nowhere outside `plans/`.
3. `app/AGENTS.md`, Profile pictures: unset, the backend's `PROFILE_PICTURES_ENABLED` is on with `DJANGO_DEBUG` on and off otherwise, and production sets it to true.
4. `app/AGENTS.md`, Insights: describes Highlights (own page only, between Results against your rating and How you play). The Demonstration label list has "Highlights", with a match compared.
5. `app/AGENTS.md`, Charts, and `plans/chart-summary-table/plan.md` name the API's field `progress.so_far.at_least`.
6. `CONTRIBUTING.md` (`app-checks`) and the Tests table in `app/README.md` have `pnpm check:size`, right after `pnpm check:build`.
7. Nothing under `app/src`, `app/e2e` or `site/` changes. The app's gate passes.

## Files that change

- `app/README.md`: criteria 1 and 6.
- `app/scripts/dev-stack.sh`: criterion 2.
- `app/AGENTS.md`: criteria 3 to 5.
- `plans/chart-summary-table/plan.md`: criterion 5.
- `CONTRIBUTING.md`: criterion 6.
- This plan.

## Order of work

1. The seed logins: README and script, one commit.
   - Script: remove the `say "Verifying ..."` line and the `manage.py shell` call after it. Help: `--seed N   add N made-up players (at least 4) and print the first five logins.`
   - README, "Verified accounts and logins": say that sign-in needs a verified email, that the seed command makes ready logins, show its output with a made-up line in its real shape, and give the password and that it is for local development only. Keep what is still true: an account you sign up for yourself keeps your password and is verified by its email link, any other way of verifying it skips the confirm step, and the warning about real data.
2. `app/AGENTS.md` and the chart plan, one commit.
   - Highlights, right after the Results against your rating sentences and before How you play: `Highlights`, `highlights.ts`, frontend#799, `plans/upsets-best-wins/`; `GET me/insights/highlights` always answers for the signed-in player; three groups from one read per format (Upsets, Best wins, Results by opponent strength); numbers as sent, only rounded for display; an upset the player lost is "for the other team" and never a loss; matches left out are counted, never explained; the opponent's reliability number is not shown; a group has a bar only when the API calls it ready and it has a winner; a 404 leaves the section out; the label only with a match compared. Then "How you play comes after it" stays true. The `OwnFormatView` sentence names all three views.
3. `check:size` in `CONTRIBUTING.md` and `app/README.md`, one commit.
4. The gate, then the check of the script.

## Risks

- A sentence about Highlights that the code doesn't back. Read `highlights.svelte`, `highlights.ts` and the view before writing it.
- Accounts seeded before backend#195 (2026-12-05) keep the old password and may be unverified. `--seed` no longer verifies them. A fresh seed run adds working logins, so nothing more is needed.

## Proof

- Criteria 1 to 6: read the diff, and `git grep -n -E "made-up-test-password|progress_at_least|issues/195" -- ':!plans'` finds nothing.
- Criterion 2: `bash -n` and `--help`. Then the seed step against a copy of backend `main` with a database of its own: it prints five logins, every seeded address is verified, and one signs in with `open-dev-password`.
- Criterion 7: `git diff --stat origin/main -- app/src app/e2e site` is empty. `pnpm format:check`, `lint`, `check`, `test`, `build`, `check:build` and `check:size` in `app/`.
