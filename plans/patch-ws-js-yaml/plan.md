# Plan: Update ws and js-yaml so the audit check passes again (issue #1033)

**Status:** active

Risk tier: Low. Only the lock file changes, both packages are development tools, and the checks of `app/` run the tools that use them.

Domain skills: none apply. No UI, API, data or authentication code changes.

## Goal

The required `audit` check passes again, so pull requests can merge. New advisories for two indirect dependencies of `app/` made it fail on December 31, 2026, with no change in this repository.

## Acceptance criteria

1. `app/pnpm-lock.yaml` has `ws` 8.23.4 or later in 8.x, and `js-yaml` 4.3.3 or later in 4.x, set through pnpm.
2. `node app/scripts/audit-dependencies.mjs` passes, with no new entry in `.github/audit-exceptions.json`.
3. The pull request says whether either package is in what the app ships.
4. The checks of `app/` pass, and `pnpm api:gen` writes the same types as before.

## Files that change

- `app/pnpm-lock.yaml`, written by pnpm.
- This plan.

## Order of work

- [ ] In `app/`, on Node 26 with pnpm 12.18.0, run `pnpm update ws js-yaml @redocly/openapi-core --depth Infinity --lockfile-only --ignore-scripts`. Only those three packages may move in the diff, and `package.json` and `pnpm-workspace.yaml` must not change.
- [ ] Run `pnpm install --frozen-lockfile`, the audit, and the checks of `app/`.
- [ ] Set this plan's status to `done` and tick the steps, in the same commit as the lock file.

## Decisions

- **Move `@redocly/openapi-core` from 1.34.24 to 1.34.25 as well.** It pins `js-yaml` to one exact version, so pnpm cannot move `js-yaml` alone. 1.34.25 pins 4.3.3, and `openapi-typescript` 7.13.0 accepts it (`^1.34.6`). This needs no override in `pnpm-workspace.yaml`.
- **Leave `minimatch` alone.** Its advisories are moderate and low, which the audit allows, and Dependabot's #1034 updates it.
- **No audit exception.** Patched versions exist.

## Risks

- `openapi-typescript` reads the API schemas through `@redocly/openapi-core` and `js-yaml`. A change in either could change the generated types. `pnpm api:gen` followed by `git diff --exit-code src/lib/api/generated` shows it.
- `@vitest/browser` uses `ws` to talk to the browser. The component tests in `pnpm test:coverage` use that connection.

## Proof

- Criterion 1: `pnpm why ws js-yaml`.
- Criterion 2: the audit's output. On `main` at eca78ab6 it reports five high findings, four for `ws` 8.23.0 and one for `js-yaml` 4.3.2.
- Criterion 3: `pnpm why --prod ws js-yaml` lists nothing.
- Criterion 4: the output of each check. No new test: the audit is the failing check that this change makes pass. No live drive: the app's own code does not change, and the e2e tests in CI drive the build.
