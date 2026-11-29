# Plan: Add property-based tests with fast-check (issue #361)

**Status:** done

Risk tier: Low. Mostly tests: a pinned dev dependency, new test files on pure functions and a contributing note. The one production change is the CSV last-record fix in `csv-rows.ts` (see Decisions). It stays Low because it only changes how the upload's client-side row count reads a file whose last record is one quoted empty cell, that record is blank so the count is the same, and the backend checks every file again. No API contract and no UI change, and the existing Vitest gate runs everything.

Domain skills:

- superpowers:test-driven-development: invoke. A property that fails on the current code is a defect: freeze the property test red, then fix the code.
- frontend-design, impeccable, chrome-devtools-mcp: not applicable because nothing visible changes.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is not touched.

One pull request, so this plan only records the run.

## Goal

The OpenSSF Scorecard Fuzzing check finds property-based tests in this repository. The check (`checks/raw/fuzzing.go` in `ossf/scorecard`) lists the repository's prominent languages from GitHub (TypeScript is the largest here), then reads every `*.ts` and `*.tsx` file line by line for the regex `from\s+['"](fast-check|@fast-check/(ava|jest|vitest))['"]` (or the `require(...)` form). One matching line in any `.ts` file is enough for 10. So each property test file imports with a single-line `import fc from 'fast-check';`.

## Acceptance criteria

1. `fast-check` is a dev dependency of `app/`, at an exact version (`4.11.0`) in `package.json` and pinned in `pnpm-lock.yaml`, added with pnpm.
2. Property tests run in the node Vitest project with `pnpm test` (and so in CI's `pnpm test:coverage`), next to the existing tests, in `*.property.test.ts` files that import `fast-check` on one line, as Scorecard reads it:
   - `src/lib/domain/csv-rows.property.test.ts`: `csvRecords` and `countMatchRows` never throw for any string; any list of records, written as CSV with every cell quoted, LF or CRLF line endings and an optional byte order mark, reads back as the same records; `countMatchRows` is the number of non-blank records after the first.
   - `src/lib/domain/results-file.property.test.ts`: `toResultsFile` maps any `ResultsFileOut` with a known status and known row results without throwing, keeping every field and the rows in order; any unknown status or row result throws `MappingError` and nothing else.
   - `src/lib/domain/codes.property.test.ts`: `normalizeCode` never throws for any value (`fc.anything()`, any string); its output, when ok, normalizes to itself (idempotent); `buildCode` then `normalizeCode` gives the built code back, in any case and with any spaces or hyphens added; changing one character of a valid code to another alphabet character fails with `bad_check` (Luhn mod 32 catches every single-character change, as the backend's rules say).
3. Runs are bounded and reproducible: each `fc.assert` keeps fast-check's default of 100 runs, and none sets `numRuns` above 100. A failing property throws with the seed, the path and the shrunk counterexample, which fast-check prints by default. A test in `src/lib/domain/property-report.property.test.ts` proves it: it runs a property that must fail with `fc.check`, and asserts that `fc.defaultReportMessage` holds `seed`, `path` and `Counterexample`.
4. `CONTRIBUTING.md` (Tests) notes the pattern: where property tests go and what they suit, the one-line import Scorecard reads, the bound on runs, and how to replay a failure with `{ seed, path }`.
5. No rating is computed, and no file PR #377 changes is edited (its fixtures, mocks and the API schema).

## Files that change

- `app/package.json`, `app/pnpm-lock.yaml`: `fast-check` 4.11.0 in `devDependencies`.
- `app/src/lib/domain/csv-rows.property.test.ts`: new.
- `app/src/lib/domain/results-file.property.test.ts`: new.
- `app/src/lib/domain/codes.property.test.ts`: new.
- `app/src/lib/domain/property-report.property.test.ts`: new.
- `CONTRIBUTING.md`: a paragraph in Tests.
- `app/src/lib/domain/csv-rows.ts`: a property found a defect (see Decisions), fixed after the property was frozen red.

## Order of work

1. [x] `pnpm add -D --save-exact fast-check@4.11.0` in `app/`.
2. [x] The report test (criterion 3).
3. [x] CSV properties. They found a defect, fixed in `csv-rows.ts` (see Decisions).
4. [x] Results file properties.
5. [x] Code properties.
6. [x] `CONTRIBUTING.md`.
7. [x] The gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, then `PUBLIC_API_MOCK=off pnpm build && pnpm check:build` in `app/`.

## Risks

- A property finds a real difference from the backend (for example how `csvRecords` reads a blank line). Then the property is wrong only if the backend's reading agrees with the frontend: check `docs/csv-format.md` and the backend's `parse_results_csv` before deciding, and report a defect rather than weakening the property.
- Flaky properties: a generator that sometimes builds a valid code by chance in a "must fail" property. Build failing inputs so they cannot be valid (for example change one character to a different alphabet character).
- Slow CI: string generators at default size and 100 runs stay well under a second per file.
- The boundaries lint rule may not know the `fast-check` package. Test files are their own category, so it should allow it; fix the config only if lint says so.

## Decisions

- Separate `*.property.test.ts` files, next to the module's existing tests, so the property tests are easy to find and the existing files (none in PR #377) stay as they are.
- A logged seed, not a fixed one: each run explores new inputs, and a failure prints the seed and path to replay it. Pinning a seed would make the same 100 inputs run forever.
- No global setup file: fast-check's defaults already bound the runs and print the seed.
- `countMatchRows` counts the records that are not blank after the first one that is not blank (the header), as the backend's `parse_results_csv` skips blank records before the header too.
- Defect found by the CSV round-trip property: `csvRecords('""')` returned no records, while `csvRecords('""\n')` returned one record with one empty cell. The backend (`apps/matches/csv_format.py`, `_records`) reads both with `csv.reader(..., strict=True)` as `[['']]`, so the frontend was wrong. `csvRecords` now ends a last record that holds only a quoted empty cell. The counterexample stays in the property as an `examples` entry so every run checks it. The row count did not change, because that record is blank.

## Proof

- Criterion 1: `package.json` diff and `pnpm install --frozen-lockfile` passing in CI.
- Criterion 2: each property file passes in `pnpm test`; the test names appear in the run.
- Criterion 3: the report test.
- Criterion 4: the `CONTRIBUTING.md` diff.
- Scorecard: `grep -rnE "from\s+['\"]fast-check['\"]" app/src --include=*.ts` lists the property files, the same regex Scorecard uses. The 10 itself shows only on the next Scorecard run after merge.
- Live drive: skipped. Nothing visible changes, the one production change (the last `""` record in `csvRecords`) leaves every row count the same because that record is blank, and the backend checks every file again. The unit, property and e2e tests cover it.
