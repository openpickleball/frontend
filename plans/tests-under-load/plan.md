# Keep the tests passing on a busy machine (frontend#629)

**Status:** done

Risk tier: Medium. No app code changes, only tests, test setup and the mocks, but it touches many test files and the faults are about timing.

Skills: systematic debugging and test-driven development apply. Design, React, Expo and backend skills don't apply: no markup, copy or API changes.

## Goal

`pnpm test`, `pnpm test:coverage` and `e2e/void-disputes.spec.ts` pass on a machine that is busy with other work. Each failure is fixed at its cause: no higher timeouts, no retries, no skipped tests.

## Measured on main (6e18a163)

24 cores, with 72 busy loops beside the run. An idle run passes in 39 seconds (7,551 tests).

Four full runs under load failed 4 of 4, with 17, 18, 21 and 24 failed files:

| Failure                                                                                      | Runs   | Cause |
| -------------------------------------------------------------------------------------------- | ------ | ----- |
| 13 route test files, "Hook timed out in 30000ms"                                             | 4 of 4 | 1     |
| `zod-import.test.ts`, 5 second timeout                                                       | 2 of 4 | 2     |
| `history-view.svelte.test.ts`, the three "keeps every pill's size" tests                     | 4 of 4 | 3, 4  |
| `signup-age-lock`, "drops a city search still waiting", search called once                   | 2 of 4 | 5     |
| `rating-history-chart-enter` and others, "Frame was detached" or "Cannot find vitest-iframe" | 4 of 4 | 6     |
| `recovery-codes-copied`, `signup-form` and others, one action stuck up to 15 seconds         | 4 of 4 | 4     |

## Causes and fixes

1. **The first import runs inside a hook.** The route tests load their page in `beforeAll(..., 30_000)`, so transforming the page's whole module graph counts against a timer. Import at the top of the file instead. Loading a test file has no timer, and the tests that follow reuse the transformed modules. `clubs-unread.test.ts` also imported the clubs services for the first time inside a test.
2. **The first lint runs inside a test.** It loads the ESLint config, the parser and every plugin. Do a first lint at the top of each file that lints.
3. **The pill tests make 24 real clicks each.** Each click is several round trips to the browser. Only the 6 that turn one pill on need a real pointer, which leaves it hovered. The rest press the pill in the page.
4. **Too many browser pages at once.** Vitest opens up to 12 pages beside the node workers, and each page asks for the whole module graph again for each test file. Every page then stops answering for 5 to 20 seconds at a time, at the start and the end of a run. Cap the pages at 4 and run the browser project after the node one.
5. **The fake clock runs during a browser command.** While a click is under way, Vitest moves a fake clock forward in real time, so a click slower than 300 ms ran the search. Give that test's search a delay longer than any test may take (60 seconds) and move the clock past it once the fields are locked again.
6. **Vitest looks up the test's frame by name** (vitest-dev/vitest#11876 and #11928, both open). Every test file's frame has the same name, so a file's first click or key press can get the last file's frame, or none. `src/browser-provider.ts` picks the frame whose address names the test file, and asks the iframe in the page, as those issues suggest, when Playwright does not know that frame yet. Asking every time cost two more round trips for each click, up to 7 seconds each. Drop it once Vitest does this itself.
7. **e2e specs edit the mock state in `sessionStorage`.** The mocks save their own copy on every answer, so a late answer undoes the edit. Add `window.__openMock.edit(change)`, which changes the live state and saves it, and use it in every spec that edits that state. The waits that were there only to avoid this go.
8. **One mock test asks for over 200 answers, one after another.** Found while proving the rest: `rankings.test.ts` took 6.3 seconds in one loaded run, past the 5 second limit. It now asks for them together.

## Measured for the cap (full runs, same load, no other fix)

| Browser pages                 | Idle    | Under load       | Failed under load                                 |
| ----------------------------- | ------- | ---------------- | ------------------------------------------------- |
| 12, together with node (main) | 39 s    | 242 to 253 s     | 17 to 24 files                                    |
| 12, after node                | not run | 185 s, cut short | a test page never loaded, plus causes 2 and 5     |
| 8, after node                 | 47 s    | 248 s            | 3 tests (causes 2 and 6)                          |
| 6, after node                 | 59 s    | 266 s            | 1 test (cause 6), and no test took over 8 seconds |

The plan first chose 6. With the other causes fixed, 4 of 6 full runs with 6 pages still lost one test, to a step of one click that was stuck for 12 to 27 seconds. It was always in the last 30 seconds, when the smallest files run and each page loads a new one several times a second. Chromium's browser process is then at its limit, and a click's answer waits behind thousands of module requests. The browser project alone, under the same load, with the slowest steps logged:

| Browser pages | Runs | Duration     | Slowest step of a click, per run |
| ------------- | ---- | ------------ | -------------------------------- |
| 6             | 2    | 170 to 195 s | 7.3 s and 12.0 s                 |
| 4             | 3    | 189 to 201 s | 3.2 s, 3.2 s and 3.2 s           |
| 3             | 1    | 215 s        | 2.7 s                            |

So 4 costs little under load. On an idle machine a full run takes 77 seconds with 4 pages, 59 with 6, and 39 on main.

## Acceptance criteria

- [x] Each test the issue names, and each in the first table, is fixed at its cause, or the pull request says it was not reproduced.
- [x] 5 full runs of `pnpm test` in a row and 2 of `pnpm test:coverage` pass with 72 busy loops.
- [x] 3 full runs at the same time pass, as when several agents work at once.
- [x] `void-disputes.spec.ts` passes 20 repeats under load, and an answer that comes after an edit no longer undoes it.
- [x] No `testTimeout`, `hookTimeout` or per-test timeout goes up, and no retry or skip is added.
- [x] Each changed test still fails when the thing it guards is broken.

## Files that change

- `app/vite.config.ts`: the page cap (never more than Vitest's own default for `vitest run`, which matters on a small machine; watch mode's default is half the cores), the project order and the provider.
- `app/src/browser-provider.ts`, `browser-provider.test.ts` and `browser-provider-known-frame.test.ts`: new.
- The 13 files under `app/src/routes/` with a `beforeAll(..., 30_000)` import.
- `app/src/lib/mocks/rankings.test.ts` (cause 8).
- `app/src/zod-import.test.ts`, `zod-import-dynamic.test.ts`, `boundaries.test.ts`, `lint/no-arbitrary-tailwind-values.test.ts`.
- `app/src/lib/features/matches/components/history-view.svelte.test.ts`.
- `app/src/lib/features/auth/components/signup-age-lock.svelte.test.ts`, and any other browser test that expects a fake timer not to have fired after a browser command.
- `app/src/lib/mocks/browser.ts`, and the specs in `app/e2e/` that write the mock state: `void-disputes`, `record`, `organizer-held-matches`, `players-search`, `matches`. `profile-preview` cleared the saved state, with the same race, so it resets the live one. `mock-state-edit.spec.ts` is new.
- `app/AGENTS.md`: the new rules for tests, in short.

## Order of work

1. Provider: unit test of the frame lookup first (red), then the class and the config.
2. Cap and project order.
3. Route imports, lint warm-up.
4. Age lock, then the other browser tests with fake timers.
5. Pill tests.
6. `__openMock.edit`: an e2e test where an answer comes after the edit first (red with the old way), then the specs.
7. Docs, then the full gate and the runs under load.

## Risks

- The cap, with the browser project after the node one, makes a full run on an idle 24-core machine about 38 seconds longer than on main (77, not 39). It saves the reruns, and CI has too few cores to reach it.
- The provider extends a Vitest class, so an upgrade can break it. Its types and its test show that.
- Editing the live mock state could skip something a reload did. Each spec still loads the page again after its edit.

## Proof

All runs under load had 72 busy loops on 24 cores, unless it says otherwise.

| Run                                                                   | Result                                  |
| --------------------------------------------------------------------- | --------------------------------------- |
| `pnpm test`, 5 in a row                                               | 5 of 5 pass (7,559 tests, 230 to 269 s) |
| `pnpm test:coverage`, 2 in a row                                      | 2 of 2 pass (339 and 348 s)             |
| `pnpm test`, 3 at the same time, no busy loops                        | 3 of 3 pass, twice (98 to 107 s)        |
| `void-disputes.spec.ts`, 20 repeats, 48 busy loops, and again with 72 | 120 of 120 pass, both times             |
| The six other specs that changed or are new, once, 48 busy loops      | 153 of 153 pass                         |

Before and after, each made to happen every time:

- **Causes 1 and 2.** The first lint test took 0.5 seconds on an idle machine, and takes 0.02 seconds now. The club form test took 0.34 seconds, and takes 0.04 seconds now. No route test has a timed import.
- **Cause 3.** 6 real clicks for each width, not 24. The tests fail when the plus stays beside the check, and when a hovered pill grows.
- **Cause 5.** With every click made 1 second slower, the old test fails and the new one passes. It fails when the field no longer drops its search. The other 18 browser test files with a fake clock were read: none depends on a short timer not firing during a command.
- **Cause 6.** With Playwright's frame events 1 second late and 2 pages, the auth component tests failed 209 of 426. They all pass with the provider.
- **Cause 7.** Editing the saved copy while an answer is on its way lost the edit 5 of 5 times. `mock-state-edit.spec.ts` covers the new way, and fails when `edit` does not save. The specs fail when `edit` changes nothing.

Not fixed here: Chromium drops its open requests when a network interface changes (`ERR_NETWORK_CHANGED`). Starting or stopping a Docker network on the same machine does that, and a test file then fails with "Failed to fetch dynamically imported module". Chromium has no setting for it, and a retry is ruled out. The runs above had their own network namespace, so another program's containers could not disturb them.
