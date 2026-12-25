# Two flaky tests: a toast's shape and Back after a reload (issue #960)

**Status:** done

Risk tier: High. Small, but it changes existing behavior, depends on timing at app start, and touches history on every page.

Brad asked for an autonomous run and hasn't reviewed this plan.

Domain skills: systematic-debugging and test-driven-development, invoke. frontend-design, impeccable, Django, API, auth, payments and email skills, not applicable: no new design, copy or endpoint.

## Goal

Both tests fail because of a real fault in the app, not a slow machine. When this is done the app is right in both cases, and both tests pass 60 times in a row on a busy machine without a change to either test.

## Causes, proven on `main` at 94beca49

**The toast.** Sonner measures a toast when it mounts, and again when its toasts expand (a pointer is over them) or collapse. While they are expanded it fixes the height to that number (`height: var(--initial-height)`). If our font arrives after that, the text takes more lines and leaves the shape. The test never moves a pointer, but Vitest runs many files in one browser page, so the pointer stays where the file before left it. A pointer low on the screen is over the toast as it slides in, so it expands with the fallback font.

**Back after a reload.** After a reload, Back to an entry the app made is a `popstate` in the same document. SvelteKit 3.5.3 (and 3.7.0) adds its `popstate` listener only after its first navigation is done. A Back before that is not heard, and the first navigation then calls `history.replaceState` with the page it started on. So the player stays on the page, and the entry they went back to is overwritten. Waiting doesn't help.

## Acceptance criteria

- [x] The cause of each is known, and fixed in the app where the app is at fault. (What set off the toast in the CI run can't be shown, see Proof.)
- [x] No timeout is raised and no retry is added.
- [x] `toaster-thanks.svelte.test.ts` and "a reload reads the first page again" are unchanged and pass 60 times in a row on a busy machine. The PR gives the counts and the load.
- [x] The front toast keeps its text inside its shape when the text takes more lines while a pointer is over it.
- [x] One press of Back or Forward while a reloaded page still starts opens the page of that entry, and the entry the player left is still there for Forward or Back. (Brad accepted the limit for a second press on 2026-12-24, see Not done. A page that changes its own address is not covered, also under Not done.)
- [x] A page start with no early Back or Forward changes nothing: no extra navigation, read or history entry.

## Files that change

- `app/src/lib/ui/sonner/sonner.svelte`: the front toast has `height: auto` while expanded, with a comment that says why. Only the front one: it has no height animation between collapsed and expanded today (`auto` to a length doesn't animate), and the toasts behind it keep theirs.
- `app/src/lib/early-back.ts` (new, in no layer, like `pilot.ts`): two functions and two variables (the press that was kept, and how to stop listening). `watchEarlyBack()` listens for `popstate` with a state and keeps the last one with its address. A return to the entry the page started on clears what was kept: replaying it after a guard redirect would put the guarded address over the page that shows. `replayEarlyBack(type)` runs once, at the first finished navigation. In a `setTimeout(0)` it stops listening (not before, so no press falls between it and SvelteKit's listener), and if that navigation is `enter` and something was kept, it puts the entry back (`history.replaceState(state, '', address)`) and dispatches a `popstate` event with that state, so SvelteKit's own handler does the navigation, scroll and snapshots included.
- `app/src/hooks.client.ts`: `init` calls `watchEarlyBack()` as its last step, on every path out of it. SvelteKit reads which entry it is on right after `init`, so a Back before then already works and must not be kept.
- `app/src/routes/+layout.svelte`: `afterNavigate(({ type }) => replayEarlyBack(type))`.
- `app/src/lib/ui/sonner/toast-grows.svelte.test.ts` (new), `app/e2e/early-back.spec.ts` (new), and a unit test `app/src/lib/early-back.test.ts` (new).
- `app/src/routes/root-layout*.svelte.test.ts`: their mock of `$app/navigation` gets an `afterNavigate`, because the layout now imports it. No assertion changes.
- `app/AGENTS.md`: a short note for each.

## Order of work

1. Red test for the toast, then the class.
2. Red e2e test for the early Back, then `early-back.ts` and its two callers.
3. Rerun the evidence below against the fix, then the 60 runs of each.
4. Docs, gate.

## Risks

- `setTimeout(0)` must land after SvelteKit adds its listener. In 3.5.3 only microtasks lie between `afterNavigate` and `_start_router`. The e2e test fails if an upgrade changes that.
- SvelteKit ignores a `popstate` for the entry it is on, so a replay can't loop.
- A guard redirect during the start (a signed-out player) replaces the wrong entry too. The replay puts it back, and the guard runs again for the right address.
- Root layout code counts toward the first download budget (`pnpm check:size`). The module is a few lines.

## Not done

- Toasts behind the front one keep Sonner's measured height, as they must to animate. The same late font while several toasts are expanded can still cut one of them, until the pointer leaves.
- A front toast that grows while the toasts are expanded can cover part of the one behind it, because Sonner keeps the offsets it measured.
- A second press while the reloaded page first draws: after SvelteKit's first navigation wrote its page, and before our timer runs. The player still gets the page they asked for, but the entry of the first press stays overwritten and shows the page they reloaded. Fixing it would need extra jumps through the history. Brad accepted this limit on 2026-12-24.
- If the app itself opens another page as it starts, so the first navigation that finishes isn't an `enter`, the early press is dropped and the page the app opened stays.
- A page that changes its own address in an effect, with `goto` and `replaceState`, once it has read what it needs. Check your chance does so when it turns out to be another player's page. While a Back is still opening the page before, that `goto` wins and writes over its entry. It is a fault of its own, and not only for an early press: see Proof. A player is on such an address only until that read is done, so it should be rare. Only Check your chance was measured. Brad hasn't been asked about it. Fixed since in frontend#965 (`plans/back-while-address-changes/`).
- No change to the two flaky tests, and no wait for the font or for the router in them: that would hide both faults.
- No patch to SvelteKit or Sonner.

## Proof

Measured on `main` before any change, with scratch files that are not committed:

- Toast: a scratch test file that clicks at y = 520 of a 320 x 568 page, then the unmodified `toaster-thanks.svelte.test.ts` in the same browser page: "Match submitted" failed 5 of 5 times, with the text of the CI failure ("text leaves the shape" twice), 3 of them with no added delay. Alone it passed 2 of 2. In a sweep of 56 pairs of font delay and resting pointer, the 14 with the pointer at y = 500 or 540 and a delay of 40ms or more all failed, with `data-expanded="true"`, a 226px toast and 240px of text, and the other 42 passed.
- Which file ran before it in the CI run isn't known, so the CI run itself can't be shown to be this. It has the same text, the same test (only the first in the file loads the font), and no other state gave that text.
- Rankings: `--repeat-each=60` failed 10 of 60, each with the player's profile still showing after 5 seconds. With the session read held for 1.5 seconds, the order was: `popstate` at `/players`, the first navigation's `replaceState` to the profile, then the router's listener. Back pressed after the listener was there opened Players.

New tests: a hovered toast whose text grows (criterion 4), an early Back and then Forward with the session read held (criterion 5), and the unit test (criterion 6). A live drive must show an early Back on a mock build in a browser, from a player and from a match, and a normal reload with one read of each kind.

**A correction to the early Back test.** The committed test failed 2 of 40 runs at a load of about 61 to 65: `openPlayer` sometimes read the loading title, "Player", as the player's name, though the app had opened the right page. The test was frozen, so the question went to Brad. On 2026-12-24 they allowed this one change (passed on by the session that launched the run): the helper finds the title by its id, `h1#player-title`, so the title of the page before can't match, and waits until it is no longer "Player". The checks are the same, with no longer timeout and no retry. The test is frozen again from here.

The corrected test still catches the defect. In a worktree at the merge base, 94beca49, with only this spec added, `npx playwright test e2e/early-back.spec.ts --project="Pixel 7"` failed both tests: after the early Back the rankings had 0 rows, not 25, and after the early Forward the title was "Players", not "Wren Hollis".

**The limit for a second press**, driven on a mock build with entries Home, Players and a player, and a reload on the player. A script made the second press right after SvelteKit's first `replaceState` and blocked the page for 200ms. The log showed it arrive before our timer ran, in 2 of 2 runs of each case.

- Back, then Back: Home shows, at `/`. Forward then shows the player where Players was, and Forward again the player.
- Back, then Forward: the player shows, at their own address. Back then shows the player where Players was, and Back again Home.

**A page that changes its own address**, found by the verifier. The entry was given the address of another player's Check your chance, then reloaded. One early Back lost the Players entry on `main` and with the fix. So does a Back that SvelteKit's router hears: 100ms after it listened, the entry was lost 29 of 32 times on `main` and 27 of 32 with the fix, and 150ms after it 17 and 13 of 32, with the two builds taking turns at a load of about 63.

**Repeat runs with the fix**, none with a failure. The load is the 1-minute average before and after.

- "a reload reads the first page again", `--repeat-each=60`: 60 of 60, load 57 to 65.
- `toaster-thanks.svelte.test.ts`: 60 of 60 separate runs, load 61 to 54.
- `toast-grows.svelte.test.ts`: 20 of 20 separate runs, load 54 to 48.
- `early-back.spec.ts` as corrected, `--repeat-each=60`: 120 of 120, load 51 to 57.
- Again on the final code, rebased onto 4af6a193, at a load of about 20: 60 of 60, 60 of 60, and 40 of 40 for `early-back.spec.ts`. Before the rebase, the first two also passed 60 of 60 at a load of 64 to 84.
- The scratch files for the toast: 5 of 5 with no font delay and 5 of 5 with 100ms.

**Live drive.** From a player and from a match, an early Back and an early Forward opened the right page and the way back still worked. A normal reload of Players, a player and a match sent the same reads as `main`, each once, with the same `history.length` and the same history state. `pnpm check:size` went from 201.6 to 202.0 KB for Sign in and from 227.0 to 227.3 KB for Home.
