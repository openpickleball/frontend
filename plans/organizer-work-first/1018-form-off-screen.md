# Plan: Measure a place only after a real frame (issue #1018)

**Status:** done

Risk tier: Low. Only e2e tests, a helper of theirs and a line in `app/AGENTS.md` change. No code of the app changes.

Domain skills: none apply. No interface, API, data, sign-in or email code changes. `test-driven-development`: the defect is in a test, so its proof is the measurement below, before and after, not a new test.

## The cause

The test measured the form before the browser had drawn a frame. The app was right.

- `keepPlace` moves the page from a `ResizeObserver`. The browser runs that in each frame, after layout and before paint. So the state before it is never on the screen, and no organizer can see it.
- `topOf` in `app/e2e/organizer-upload-jump.spec.ts` waits until the position is the same for 3 frames, which it counts with `requestAnimationFrame`.
- `page.clock.setFixedTime` replaces `requestAnimationFrame` with a timer. On a busy machine the timer can fire 3 times with no frame drawn. `getBoundingClientRect` works out the new layout by itself, so the test then reads the place with the matches in the page and without the scroll.
- The numbers agree. The jump put the page at 811, the form is at 4680 on the page once the matches are there, and 4680 - 811 is the 3869 in the report. If something had scrolled the page to the top, it would have been 4680.

`app/e2e/results-tooltip-clear.spec.ts` has the same fault, and the maintainer asked for it in the same pull request (2026-12-30). It counts 2 frames with `requestAnimationFrame` while the clock is on, then reads the tooltip's place. The tooltip is placed by its own width (`bind:offsetWidth` in `chart-tooltip.svelte`), and a new width comes from a `ResizeObserver` too.

## Acceptance criteria

1. The cause is known, and shown by a run that gives the number in the issue.
2. `topOf` can't settle before the browser has drawn a frame, with Playwright's clock on or off.
3. No timeout is longer, no retry is added, no check is weaker, and no code of the app changes.
4. The wait in `results-tooltip-clear.spec.ts` can't end before the browser has drawn a frame either, and its checks stay the same.
5. Both specs wait with one shared helper, `nextFrame` in `app/e2e/helpers.ts`.
6. "Tests on a busy machine" in `app/AGENTS.md` says that a frame can't be counted with `requestAnimationFrame` while Playwright's clock is on, and what to use.

## Files that change

- `app/e2e/organizer-upload-jump.spec.ts`: `topOf`, and its comment.
- `app/e2e/helpers.ts`: `nextFrame`.
- `app/e2e/results-tooltip-clear.spec.ts`: the wait before the tooltip is read.
- `app/AGENTS.md`: one item in "Tests on a busy machine".
- This plan.

## Order of work

1. In `topOf`, wait for each frame with a new `IntersectionObserver` on the root element, and disconnect it at its first call. The browser makes that first call only after it has worked out a frame, after the `ResizeObserver` calls of the same frame, and Playwright's clock doesn't replace it. Keep the 3 equal readings: the page can change between a frame and that call, so one reading alone can still be too early. Say why in a comment.
2. Add the item to `app/AGENTS.md`.
3. Move the wait to `nextFrame(page)` in `app/e2e/helpers.ts`, with the comment on why. `topOf` reads the place, then calls `nextFrame` and reads again until 3 readings in a row equal the one before. In `results-tooltip-clear.spec.ts`, call `nextFrame` twice before the `evaluate` that reads the places, in place of the 2 `requestAnimationFrame` calls. Point the item in `app/AGENTS.md` to `nextFrame`.

## Risks

- A page that draws no frame at all makes `topOf` wait until the test's own timeout. That is right: there is nothing to measure.
- WebKit has to make the first call too. Run the spec there.

## Not done

- `keepPlace` and the Event page stay as they are.

## Proof

Measured on `main` at `84d30294`, on a mock build, in Chromium (Pixel 7), with the 20 matches held back. Once the form had focus, Chromium's GPU process was stopped (`kill -STOP`), so no frame was drawn while timers and scripts ran. Then the matches were let in and the place read as `topOf` does.

| Clock | How a frame is waited for | While no frame is drawn | After `kill -CONT` |
| --- | --- | --- | --- |
| on | `requestAnimationFrame` (not native) | 3868.78125, after 44 ms | 71.78125 |
| off | `requestAnimationFrame` (native) | waits | 71.78125 |
| on | `IntersectionObserver` | waits | 71.78125 |
| off | `IntersectionObserver` | waits | 71.78125 |

The first row is the number in the issue, to the last digit.

480 runs of the same steps under load, with the scrolls logged, never failed, so repeating alone doesn't show it.

The spec's own `topOf` gives the same with the clock on: 3868.78125 with no frame drawn before the change. After it, also with `nextFrame`, it waits, and reads 71.78125 once frames are drawn again.

The tooltip spec was measured the same way, with the clock on and the GPU process stopped before each dot got focus: Doubles and Singles at 320px and 1280px, and at 320px with 200% text, 45 dots in all.

- The old wait ended for every dot with no frame drawn, after 17 to 32 ms. `nextFrame` twice waited for every dot, and ended after `kill -CONT`.
- The old wait read a wrong place for 10 of the 45 dots, all at 320px. For 6 of them the spec would have failed with "the tooltip leaves the chart". After `nextFrame` none would.
- The largest error was 15px, about the change in the tooltip's width: with 200% text, Doubles, dot 3, the box was at -15.36 from the chart's left edge, and at -0.36 once a frame was drawn. With 100% text it was up to 2px, past the 0.5px the spec allows: Singles, dot 4, was at -2, then 0.
- No reading had the tooltip over a dot, before or after.

With frames drawn as usual, both specs pass with `nextFrame`: 240 of 240 with `--repeat-each=10` in Chromium, and 24 of 24 in WebKit.
