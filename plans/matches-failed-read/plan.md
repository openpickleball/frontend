# Matches when the player's read fails (issue #968)

**Status:** done

Risk tier: High. The change is small, but it alters what `/matches` does and depends on the order of two reads and a sign out.

Brad asked for an autonomous run and hasn't reviewed this plan. He did approve the change to the test (see Decisions).

Domain skills: test-driven-development, invoke. Design, Django, API, email, payments and Expo skills, not applicable: no new design, copy, endpoint or library call.

## Goal

`/matches` stays on "Opening your matches…" for good when the read of the player fails. It must say what went wrong and offer Try again, as other pages do.

## Cause

The page waits for `myCode`, but nothing on it calls `myCode.load()`. The root layout only calls `peek()`, which leaves the status `idle` after a failure or with no player. The page shows its loading state while the status is `idle`, so the list's own gate (`OwnCodeGate`, in `HistoryView`), which would call `load()`, never mounts.

## Acceptance criteria

- [x] After a failed read of the player, `/matches` shows the failure and Try again.
- [x] An account with no player gets the details form there.
- [x] Nothing is read while a sign out is pending.
- [x] A player whose read works still goes to `/players/{code}/matches`, with `?show=` and `?format=` kept, and the player is read once.

## Files that change

- `app/src/routes/matches/+page.svelte`: the effect that `players/[code]/matches/+page.svelte` already has. It calls `myCode.load()`, untracked, while the status is `idle` and `session.signOutPending` is false. The exact diff is in the first comment on #968.
- `app/src/routes/matches/page-failed-read.svelte.test.ts` (new): the test, from commit e0c44ff3.
- This plan.

## Steps

- [x] Cherry-pick e0c44ff3, the test alone.
- [x] Change line 54 of it from `toHaveTextContent(advice)` to `toMatchTextContent(advice)`, and nothing else, in a commit of its own. Run it without the fix: all four cases must fail because the page keeps loading or never reads. Record the output under Proof. The test is frozen from here.
- [x] Apply the page fix. All four cases must pass. The checks after line 54 have never run, so a failure there is new information: stop and report it, and don't change the test.
- [x] The full gate, then the live drive.

## Risks

- **A second read of the player.** `load()` from `idle` joins the read that `peek()` has out (`readOwnPlayer`). `own-player-read.test.ts` covers that join. No automated test counts the reads when `/matches` goes on to the player's list, so the live drive does.
- **A read during a sign out.** The effect returns while `signOutPending` is true, and runs again when it ends.
- **A loop after a failure.** The status is then `error`, not `idle`, so the effect doesn't run again. Only Try again reads.

Not done: no shared helper for the effect, which `OwnCodeGate` and the player's Matches page also have. This change stays the fix alone.

## Proof

The four cases of `page-failed-read.svelte.test.ts` cover the first three criteria. `e2e/back-while-sent-on.spec.ts` and `e2e/breadcrumbs.spec.ts` cover the redirect, the second with `?show=` kept. `list-address.test.ts` covers that the address keeps `?format=`. No automated test opens `/matches` with it, or counts the reads of the player there when the read works, so the live drive does both. The live drive, on a mock build at phone size, must show: a 500 and no connection, each with Try again, which then works; no player, with the form; a sign out from the page; and the redirect with its query kept and one read of the player.

Red run, without the fix (2026-12-25). The first two cases fail together, on the same line:

```
FAIL  when the backend fails / there is no connection, says so and asks again on Try again
  toBeVisible  getByRole('alert')  14899ms  page-failed-read.svelte.test.ts:53
FAIL  asks an account with no player for the details
  Cannot find element with locator: getByRole('heading', { name: 'Finish your player profile' })
  - heading "Matches" [level=1]
  - status: paragraph: Opening your matches…
FAIL  reads nothing while a sign out is pending, and reads once the player stays
  expected +0 to be 1 (reads.length, page-failed-read.svelte.test.ts:82)
Tests  4 failed (4)
```

Live drive (2026-12-25, mock build, Pixel 7 size). A 500 and no connection each show their own advice and Try again, which works once the read answers. An account with no player gets the details form. No read goes out while a sign out is pending, nor after one that the backend didn't confirm. `/matches?show=needs-you&format=doubles` goes to the player's list with both kept, after one read, and Back skips `/matches`.

After a confirmed sign out, `/matches` sends one more read before Sign in shows, and gets a 401 with nothing on screen. Home and the player's own list already do the same, so this change leaves it.

## Decisions

- **The test's one-line change.** `toHaveTextContent` compares the whole text in Vitest 5, and the check is of a part of it. Brad approved `toMatchTextContent(advice)` on line 54, with nothing else in the test changed, on 2026-12-25 (comment on #968).
- **No doc changes.** `app/AGENTS.md` already says that a player with no profile stays on `/matches`, where the list's own gate says what to do. This makes it true.
