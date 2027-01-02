# Plan: Give app-e2e room to finish (issue #857)

**Status:** done

Risk tier: Medium. No app code changes, but `app-e2e` is a required check: a mistake in its gate could block every pull request, or let one through with failed tests. No unit test covers a workflow.

This was an autonomous run. Brad has not reviewed this plan.

Domain skills: none apply. No app code, UI, copy, API, email or backend change.

## Goal

A normal run of the required check `app-e2e` ends well inside its limit, a slow runner or package mirror no longer cancels it, and every e2e and PWA test still runs.

## What makes the job slow

Measured on 2026-12-22 from about 60 CI runs of 2026-12-21 and 2026-12-22, and on `f6015c1a`.

1. **A slow Ubuntu package mirror.** `playwright install --with-deps chromium` runs `apt-get` on every run. `main` run 51100663168 took 14 minutes 13 seconds to fetch 22 MB, so the tests had 322 seconds left. Run 51066198640 lost 211 seconds in the same step. Both were cancelled at 20 minutes. The step normally takes 8 to 33 seconds. The runner image already has every library Chromium needs ("already the newest version"). `apt-get` only adds spare fonts (Japanese, Chinese, Thai, Cyrillic, FreeFont and Unifont), and a small update of Pango. The app brings its own fonts, and no test uses text in those scripts.
2. **The whole suite runs on one runner.** 932 tests with 2 workers take 644 to 1,149 seconds in the runs that finished, depending on the runner. The suite had about 500 tests on 2026-12-13. No test stands out: the slowest takes 14 seconds, and the 15 slowest are 6% of the total. The specs hold about 9 seconds of fixed waits in all. The cost is spread over real work, so more tests always mean a longer job.

Other causes checked, on 4 cores of one machine, with the first 233 tests:

| Setup                                       | Seconds |
| ------------------------------------------- | ------- |
| 2 workers, traces kept on failure (as now)  | 184     |
| 2 workers, a trace only on a retry          | 165     |
| 4 workers, traces kept on failure           | 164     |
| 4 workers, a trace only on a retry          | 125     |

The two setups with 2 workers and the last one ran side by side against a shared server. The 4 worker run with traces comes from an earlier set, whose own 2 worker run took 193 seconds.

## Acceptance criteria

1. The CI jobs no longer run `apt-get`, so a slow mirror can't use up the time limit.
2. The e2e tests run on three runners at once, and together the three parts hold every test `pnpm e2e` runs, each exactly once. `pnpm e2e:pwa` still runs in full.
3. A job named exactly `app-e2e` reports on every pull request. It passes only when every part passed, and fails when any part failed, was cancelled, timed out or was skipped.
4. No time limit goes up, and no test, retry count, worker count or trace setting changes.
5. On the pull request, every part ends well inside 20 minutes, and the pull request gives the times before and after.
6. The ruleset does not change.
7. `CONTRIBUTING.md`, `app/AGENTS.md` and the comments in the workflow say how the job works now.

## Files that change

- `.github/workflows/ci-app.yml`
- `CONTRIBUTING.md` (the `app-e2e` line) and `app/AGENTS.md` (the paragraph that starts "CI runs a check", nothing else)
- `plans/e2e-time-limit/plan.md`

## Steps

- [x] In `ci-app.yml`, in both jobs, replace `playwright install --with-deps chromium` with `playwright install chromium`. One comment says why: the runner image has the libraries, and `apt-get` once took 14 minutes. If an image ever lacks one, Chromium says which when it starts.
- [x] Rename the job `app-e2e` to `e2e`, with `strategy.fail-fast: false` and `matrix.shard: [1, 2, 3]`. Keep `timeout-minutes: 20`.
   - The tests: `pnpm e2e --shard=${{ matrix.shard }}/${{ strategy.job-total }}`. The total comes from the matrix, so adding a shard to the list can't leave out tests.
   - `pnpm e2e:pwa` runs in the first part only, after its e2e tests: `if: strategy.job-index == 0`. That condition keeps the implied `success()`, as the step has today.
   - The report's name gets the shard, because names must be unique in a run: `playwright-report-${{ matrix.shard }}-${{ github.run_attempt }}`.
- [x] Add the job `app-e2e`: `needs: e2e`, `if: always()`, `timeout-minutes: 5`, no checkout. One step takes `needs.e2e.result` through `env` and exits 1 unless it is `success`. A comment says why `always()` is needed: without it the job is skipped when a part fails, and GitHub counts a skipped required check as passed.
- [x] Update the comment above `jobs:` (`app-e2e` is the gate for the `e2e` parts) and the two docs.

## Risks

- **The gate passes when it should not.** `needs.<job>.result` for a matrix is `success` only when every part succeeded. The step tests for `success`, not for `failure`, so any other or new value fails.
- **A missing library or font.** Chromium would not start, or a text would measure differently. The pull request's own run shows both.
- **More runners.** Each run uses three runners where it used one, and starts one short job more. Runners are free for a public repository, but the organization can only run so many at once. Three parts bring the tests below the time of `app-checks` (11 minutes), so a fourth would not make a pull request faster.
- **The suite keeps growing.** Add a shard to the list when a part regularly passes 10 minutes.

## Decisions

Chosen not to do:

- Raise the limit. The next hundreds of tests, or the next slow mirror, would use it up.
- Use 4 workers. The tests get slower one by one on a full machine, which is how timing faults start (`plans/tests-under-load/`).
- Record a trace only on a retry. It saves about 10%, but the trace of the failure itself would be lost when the retry passes.

## Proof

The pull request holds the results of its own run.

- Criterion 1: the diff, and the pull request's install step has no `apt-get` output.
- Criterion 2: `playwright test --list` for the whole suite against the three parts together. On `f6015c1a`: 932 tests, parts of 311, 311 and 310, and no difference after sorting. By the times in run 51106020510, the parts hold 287, 303 and 307 seconds of tests with 2 workers. On the pull request, the three "passed" counts add up to the whole list, and the PWA tests ran once.
- Criterion 3: the step's script run with `success`, `failure`, `cancelled`, `skipped` and an empty value. On the pull request: one run cancelled on purpose ends with `app-e2e` failed, and the finished run ends with it passed.
- Criterion 4 and 6: the diff, and the ruleset read back.
- Criterion 5: the pull request's run.
- `actionlint` on the workflow, and the app gate.

## Eight parts (issue #1078, 2027-01-01)

The suite grew from 932 tests to 1,897, and this replaces the three parts above with eight. Nothing else in the gate changes: no time limit, test, retry or worker count.

Measured on 48 passing runs of three parts:

- The tests of one part took 634 to 1,162 seconds, with a median of about 880. The same tests take about 1.6 times as long on a slow runner as on a fast one.
- The rest of a job takes about 25 seconds, and at most 47. `pnpm e2e:pwa`, in the first part, takes 19 to 29 seconds more.

The number of parts comes from the times of single tests in the log of run 53169927961, cut into parts in test order and scaled to a slow runner. The slowest part then takes about 10.5 minutes with six parts, 9.5 with seven and 8.5 with eight. Eight keeps room for the suite to grow under the 10 minutes in the workflow's comment.

The cost is more jobs at once. The organization's plan runs 20 jobs at a time, so when several pull requests run together, some parts wait. Waiting does not count against a job's time limit.
