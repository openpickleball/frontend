# Tests that don't depend on the font or the timing

Status: done

Issues: frontend#632, with frontend#605 folded in. Branch `issue-632-rankings-test-font`.

Risk: low. Only tests change. No app code, no copy and no API.

Domain skills: none apply. No Django, Expo, email or design work, and only library calls the tests already use.

## Goal

The rankings and profile tests pass or fail on what the app does, not on the width of a machine's font or on how fast a save answers.

## Acceptance criteria

1. "says the figures are demonstration ones, and never calls them OPEN rankings" passes with a font wide enough to wrap the Filter button under the section title (#632).
2. No test in `rankings-page.svelte.test.ts` clicks something outside the Filter popover while the popover is open (#632).
3. "changes the gender and age group with the keyboard" passes with each save delayed by 400 ms (#605).
4. Every other profile and privacy test that reloads after a switch change waits for that save first, and passes with the same delay (#605).
5. No assertion is removed or weakened, no timeout is raised, and no fixed wait is added.

## Files that change

- `app/src/lib/features/rankings/rankings-page.svelte.test.ts`: `filter: false` where a test clicks outside the popover and needs no picker.
- `app/e2e/`: one small helper, shared by the two specs, that does an action and waits for the `PATCH /api/v1/me/player` it sends to answer 200.
- `app/e2e/profile.spec.ts` and `app/e2e/profile-picture.spec.ts`: use the helper for each switch change that comes before a reload. The city test has the same wait written out, so it uses the helper too.

## Order of work

1. #632: pass `filter: false` in the demonstration test, in "shows a player repeated across two pages twice, as sent" and in "keeps the rows when Show more fails". The last two click Show more, which is also outside the popover. Commit.
2. #605: add the helper and use it. Start waiting before the action, so a fast answer is not missed. Wait for each save in turn when a test changes a switch more than once, so one answer can't stand in for another. Commit.

## Risks

- A helper that waits for any request would hide a missing save. It matches the method and the path, and checks the status.
- A change of a switch at the end of a test, with no reload or page change after it, needs no wait.

## Proof

Measured on `main` (3ef38f9f):

- Criterion 1: `pnpm exec vitest run src/lib/features/rankings/rankings-page.svelte.test.ts` on a machine whose default font is Noto Sans: 1 failed, 34 passed. The click on the Demonstration badge times out because the popover "subtree intercepts pointer events".
- Criteria 3 and 4: with an init script in `e2e/fixtures.ts` that holds each `PATCH /api/v1/me/player` back for 400 ms before sending it (not committed), `pnpm e2e e2e/profile.spec.ts e2e/profile-picture.spec.ts` has 8 failures and 29 passes. The failures are the tests at lines 255, 284, 311, 334, 353, 378 and 522 of `profile.spec.ts` and line 211 of `profile-picture.spec.ts`.

After the change, the same two runs must pass. The rankings file must also pass with extra letter spacing forced on every element (not committed), as a stand-in for a wider font.

Measured after the change, on the same machine. The letter spacing and the delay were temporary edits, not committed:

- Criteria 1 and 2: the rankings file has 35 passed. With `* { letter-spacing: 0.08em !important }` added to the page it also has 35 passed, so no other test in the file failed at that width.
- Criteria 3 and 4: with each `PATCH /api/v1/me/player` held for 400 ms, the two specs have 37 passed. "changes the gender and age group with the keyboard" passes 10 times out of 10 with `--repeat-each=10`.

## Decisions

- #629 (unit tests that fail under load) is not part of this. Its three tests passed in 8 runs with 60 busy loops on 24 cores, so there is no cause to fix yet.
- The 400 ms delay stays out of the committed tests. It would slow every run, and the wait makes the tests correct at any speed.
