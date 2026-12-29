# Plan: Fix the share picture test that times out on a slow machine (issue #1006)

**Status:** done

Risk tier: Low. One test file changes and no app code. The automated checks cover it in full, so there is no live drive.

Domain skills: test-driven development applies (the test must be seen failing on a slow encoder, and without the app's fix). Design, impeccable, React, Expo, Django, FastAPI and email skills don't apply: no markup, copy, API or backend change.

## Cause

`share-stale-picture.svelte.test.ts` replaces `canvas.toBlob` so it can hold a picture back, but it still calls the browser's own `toBlob`, which encodes a real 1080 x 1350 PNG. Chromium does that in idle time, so it can take seconds. After `held![0]()`, the wait for the button is Vitest's usual 1 second, and it runs out.

## Acceptance criteria

- [x] The test no longer depends on how fast a picture is encoded: it never calls the browser's own `toBlob`.
- [x] It still fails without the fix from 30c13626's pull request (4dfa879a), which is `blob = null` before each new picture in `share-card-dialog.svelte`.
- [x] No wait gets longer, and there is no retry or skip.

## Files that change

- `app/src/lib/features/players/share-stale-picture.svelte.test.ts`
- `plans/share-cards-close-games-streaks/plan.md`: its decision about the 10 second wait says that #1006 replaced it.

## Order of work

1. In the test, let the `toBlob` stand-in answer with a ready blob: `done(new Blob(['picture'], { type }))`, then count it in `encoded`. The answer is given at once, or when the test calls the held one. Holding works as before. Remove `encode`, the saved browser function.
2. Remove `WAIT` and its comment. It was approved only because encoding is slow, and nothing is encoded now, so each wait uses Vitest's default. Say in a comment why the blob is ready: Chromium encodes in idle time, which can take seconds.
3. Change nothing in what the test does or expects: the same steps, the same presses and the same assertions, for Share and for Save picture.
4. Update the decision in `plan.md`, and tick the criteria here.

## Risks

- A stand-in could make the test pass for the wrong reason. The second criterion guards that: with `blob = null` taken out of the drawing effect, both cases must fail.
- The steps left before each picture (loading fonts, drawing) are short, but the default wait is 1 second. Repeated runs under load show whether that is enough. If one fails on a wait, stop and report it. Don't bring a longer wait back.

## Not in scope

- `player-card-dialog.svelte.test.ts` has the same stand-in with the real encoder, and waits 10 seconds for it. It isn't what failed, and some of its tests read the picture. A follow-up can look at it.
- App code.

## Proof

Measured on `main`, 2026-12-28:

| Run of this file alone                                                   | Result                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Unchanged                                                                | 2 of 2 pass                                                                        |
| The browser's answer made 3 seconds later (a `setTimeout` around `done`) | fails at the wait after `held![0]()`: `aria-disabled` is `"true"`, as in the issue |

Measured after the change, 2026-12-28:

| Run of this file alone                                                                 | Result                                                                                                   |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| As committed                                                                           | 2 of 2 pass                                                                                              |
| The browser's own `toBlob` replaced by one that never answers, right after the imports | 2 of 2 pass                                                                                              |
| The same line in the test from `main`, for contrast                                    | 2 of 2 fail at the first wait for a picture, after 10 seconds each                                       |
| `blob = null` removed from the drawing effect, then put back                           | 2 of 2 fail: the press shared, or saved, the picture from before (`expect(used).not.toHaveBeenCalled()`) |
| 20 runs in a row with 48 busy loops on 24 cores                                        | 20 of 20 pass, each in 2.65 to 5.59 seconds                                                              |

The full checks in `app/` run on the last commit, so their result is in the pull request.
