# Plan: Stop showing reliability from an external rating (issue #820)

**Status:** done

Risk tier: Medium. A changed API schema raises it from Low; the app's own code does not change, only the schema snapshot, the generated types, the mocks and the tests.

Domain skills: none applicable. The app is SvelteKit, and no listed skill covers Svelte, the schema pull or msw mocks.

## Goal

PR #821 stopped the app from reading or showing `imported_reliability` and removed "Organizer tools to confirm starting ratings" from openpb.org. What is left is the issue's third task: pull the backend's API schema so the field leaves the generated types, and make the mocks and tests follow it.

The issue says to wait for the backend release. This PR does not wait (Brad's review, 2026-12-21): the app on `main` reads `imported_reliability` nowhere outside the mocks and tests, so the app shows the same thing whether production still sends it or not.

## Acceptance criteria

1. `app/src/lib/api/schema/open.json` equals the backend's `openapi/openapi.json` at backend `origin/main` (0ebd1b8b, which holds backend 233cd5a6, "Remove external ratings from the API, rules, and docs"), formatted by `pnpm api:pull`, and `app/src/lib/api/generated/open.d.ts` is what `pnpm api:gen` makes from it.
2. Nothing under `app/` names `imported_reliability` or `importedReliability` outside the generated folder and the schema snapshot, and neither of those names it either.
3. The mock data export sends `format_version: '6'` (backend format 6 removed `imported_reliability` from `ratings` and `rating_history`), and its unit test and `e2e/data-export.spec.ts` expect `'6'`.
4. The app shows the same thing whether the backend sends `imported_reliability` as null or leaves it out (the issue's criterion): no app code reads it, so the mocks leaving it out is the "left out" case and production's null is the other.
5. The app reads no field or operation that this pull adds and production does not serve yet. The pull adds only `GET insights/predictions` and `GET me/insights/activity` (and their schemas), which nothing in the app calls.
6. The full gate passes: `pnpm api:gen` with no diff, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build` then `pnpm check:build`, `pnpm e2e`, `pnpm e2e:pwa`.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts`: the pull and the generation.
- `app/src/lib/mocks/data-export.ts`, `app/src/lib/mocks/data-export.test.ts`, `app/e2e/data-export.spec.ts`: format version `'5'` to `'6'`.
- `app/src/lib/mocks/fixtures.ts` (two places), `app/src/lib/mocks/rankings.ts`: drop `imported_reliability: null`.
- `app/src/lib/mocks/fixtures.ts` (the `RANKING_PLAYERS` doc comment), `app/src/lib/mocks/rankings.test.ts`: their comments no longer mention an imported reliability.
- Tests: `app/src/lib/features/players/format-groups.test.ts`, `app/src/lib/features/players/ratings.test.ts` (two places), `app/src/lib/features/players/rating-history-series-unknown-rows.test.ts`, `app/src/lib/features/rankings/rankings.test.ts`: drop `imported_reliability: null`.
- `app/src/lib/features/simple-view/testing/simple-player.ts`, `app/src/lib/features/simple-view/simple-home.svelte.test.ts`: drop `importedReliability: null` from their made-up ratings (the domain rating type has no such field since #821).
- This plan.

## Order of work

1. Write the backend schema to a scratch directory: `git -C <backend checkout> show origin/main:openapi/openapi.json > <scratch>/backend/openapi/openapi.json` (backend `origin/main` at 0ebd1b8b). Then in `app/`: `BACKEND_DIR=<scratch>/backend pnpm api:pull` and `pnpm api:gen`. Node 26 (`.nvmrc`) must be first on PATH.
2. `pnpm check` now fails in exactly two places (measured, see Proof). Fix them: the mock export's `format_version` to `'6'`, and drop `imported_reliability` from `rankings.test.ts`.
3. Drop every other `imported_reliability` and `importedReliability` line in the files listed above, and update `data-export.test.ts` and `e2e/data-export.spec.ts` to `'6'`.
4. Run `git grep -n -E 'imported_reliability|importedReliability' -- app` and confirm it prints nothing.
5. Commit as one change ("Take the backend's schema without the external rating reliability"), then run the full gate.

No new test is needed: this removes a field. `pnpm check` (the excess property error in `rankings.test.ts`, and the `format_version` const) is what proves the snapshot and the mocks agree, and `schema-drift.test.ts` keeps the copied enums and limits equal.

## Risks

- The pull also brings in backend changes other than the field. Measured: from the current snapshot it adds only the prediction results and activity operations and their schemas, and the data export's format 6. Nothing in the app calls them.
- The production backend (v0.2.0) still sends `imported_reliability: null` and export format `"5"` until the next backend release. The app reads neither the field nor `format_version` (it saves the export file as the backend sends it), so this is safe before the release.
- Not done here: the snapshot on `main` already named operations and fields that production does not serve yet (for example `another_match`, the email settings, the match prediction). They came with earlier pulls of backend `main`, and the frontend and backend release together. This PR adds none.

## Proof

- Criterion 1: `git diff` of `schema/open.json` against a fresh `api:pull`, and CI's "generated types match" step.
- Criterion 2: the `git grep` in step 4 prints nothing.
- Criterion 3: `src/lib/mocks/data-export.test.ts` and `e2e/data-export.spec.ts` expect `'6'`; `pnpm check` fails on `'5'` against the new const.
- Criterion 4: `git grep` on `main` before this change (2026-12-21, at 7bd6eca0): `imported_reliability` and `importedReliability` appear only in `src/lib/mocks/` (fixtures, rankings), test files, the test helper `simple-view/testing/simple-player.ts`, and the generated types and schema. No component, service or mapper reads it.
- Criterion 5: comparing the production schema (`https://api.openpb.org/api/v1/openapi.json`, 2026-12-21) with the new snapshot. The pull's own delta (current snapshot to backend `origin/main`) is: new operations `GET /api/v1/insights/predictions` and `GET /api/v1/me/insights/activity`, new schemas `ActivityDayOut`, `ActivityOut`, `ActivityQuery`, `PredictionGroupOut`, `PredictionResultsOut`, `imported_reliability` removed from seven schemas, and the `DataExportOut.format_version` const from `'5'` to `'6'` (criterion 3). It also changes text only: a new `insights` tag, and the descriptions of `GET /api/v1/players/{code}/ratings` and `LookupRatingOut.percentile`, which now give no percentile below 20 players instead of 5. No app code copies that number, and the mocks always send `percentile: null`. `git grep` for `insights/predictions`, `insights/activity`, `ActivityOut` and `PredictionResultsOut` outside the generated folder, schema and mocks prints nothing.
- Measured on the default branch (7bd6eca0) with the new schema pulled and generated, then reverted: `pnpm check --output machine` gave exactly two errors, `src/lib/mocks/data-export.ts` 61:3 (`'5'` not assignable to `'6'`) and `src/lib/features/rankings/rankings.test.ts` 24:2 (`imported_reliability` does not exist). `vitest run --project node src/lib/mocks`: 59 files, 1042 tests passed.
- Live drive: not needed beyond the gate. No component or copy changes; the e2e suites drive the ratings, rankings and data export pages against the mocks.
