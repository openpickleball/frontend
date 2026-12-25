# Back while a page changes its own address (issue #965)

**Status:** done

Risk tier: High. It changes existing behavior on six pages, depends on timing, and is about history, which a unit test can't fully exercise.

Brad asked for an autonomous run and hasn't reviewed this plan.

Domain skills: test-driven-development and systematic-debugging, invoke. frontend-design, impeccable, Django, API, auth, payments and email skills, not applicable: no new design, copy or endpoint.

## Goal

Six pages send the player on to another address once they have read whose page it is. A Back or Forward pressed while they do so must win.

## Cause

Each page calls `goto(..., { replaceState: true })` in an effect. When Back is pressed, the browser is on the other entry at once, and SvelteKit (3.5.3, `client.js`, the `popstate` listener) moves its own index there before it loads that page. If the page still on screen calls `goto` with a replace meanwhile, that navigation takes over and writes its address over the entry the player went to.

The other order is already right: a Back during the page's own `goto` cancels that `goto` before it writes.

## Acceptance criteria

- [x] Back or Forward pressed while one of these pages is changing its address opens the page the player asked for, and no history entry is lost.
- [x] With no such press, each page still replaces its own entry, so Back never lands on it again.
- [x] The pages share one way to do this, and a test that fails today covers it: Back on each of the six pages, and Forward on one.
- [x] `pnpm check:size` passes with no limit raised.

## Files that change

- `app/src/routes/send-on.svelte.ts` (new, beside `leave-on-loss.svelte.ts`): `sendOn(target: () => string | null)`, called while the page initializes. One `$effect`: read `target()`, and `navigating.to` from `$app/state`. With no target, or while any navigation is under way, do nothing. Otherwise `goto(target, { replaceState: true })`, untracked. Both reads are tracked, so the effect runs again when the navigation ends: if the page is still there and still has a target (the navigation was cancelled, or it went to another address of the same page), it goes then.
- `app/src/routes/players/[code]/insights/chance/+page.svelte`
- `app/src/routes/players/[code]/insights/chance/teams/+page.svelte`
- `app/src/routes/players/[code]/insights/recap/own-recap-page.svelte` (season, month and event recaps)
- `app/src/routes/players/[code]/matches/+page.svelte`
- `app/src/routes/players/[code]/compare/+page.svelte`: the read of your code sets a state, your code once the address is known to hold it and null again when the address changes, and `sendOn` gets the address from it (in its usual form, as before).
- `app/src/routes/matches/+page.svelte`
- `app/src/routes/send-on.svelte.test.ts` (new) and `app/e2e/back-while-sent-on.spec.ts` (new).
- `app/AGENTS.md`: a short note beside the one on an early Back.
- `plans/toast-height-and-early-back/plan.md`: one line under Not done, that this is fixed here.

Each page keeps its comment on why it sends the player on. No text a player sees changes.

## Order of work

1. The e2e spec, red on every one of the six pages, committed alone. Frozen from there.
2. The component test of `sendOn`, then `sendOn`, then the six pages.
3. The docs, then the gate and the live drive.

## Risks

- **A loop.** The page's own `goto` sets `navigating`, which runs the effect again. It must do nothing then, which is why any navigation makes it wait, not only a Back or Forward. When the page's own `goto` is done, the page is gone before `navigating` is empty.
- **Arriving by a link.** The page mounts while the navigation that brought it is still finishing, so `sendOn` waits for its end. `navigating` always becomes empty: at the end of a navigation, or after a Back that only changes the state.
- **A link pressed while the page waits.** Today the `goto` cancels the player's link. With this change the link wins, as `addressPick` already does on the Insights pages. The page's own entry then stays in the history, and sends the player on again if they come back to it.
- **`navigating` is set a few microtasks after the press.** No reroute hook exists, so nothing waits in between, and `popstate` is a task of its own. The app can't run an effect in the gap.
- `addressPick` on Check your chance and Compare also replaces the address. It already waits for a navigation to another path.

## Not done

- Other places that replace the address (sign in, sign out, provider return, invites, leaving an organizer or club, the picks on a recap, Players' search). They aren't in the issue, and weren't tested for this fault. Most follow a press or an account change. The provider return also goes on by itself, once it has read the session.
- No change to `early-back.ts`, and no patch to SvelteKit.
- A page that has its answer before the first navigation after a reload ends: still the limit already listed for `early-back.ts` (`plans/toast-height-and-early-back/`).
- A double Back whose first press goes to a step of another page (a shallow entry, such as a Simple match step) can still lose the entry of the second press. SvelteKit then takes that press for a change of state only and leaves the page on screen. Found by reading, not reproduced.
- `/matches` stays on "Opening your matches…" after a failed read of the player. It is a fault of its own, on `main` too, and has its own issue, frontend#968.

## Proof

- `e2e/back-while-sent-on.spec.ts`, forced and not timed. The player goes from Players to a player's page, whose entry then gets the address, and reloads, so Players' code isn't loaded. (Going to the address in the app would send the player on at once, because the app knows their code by then.) The read of the player (`/me/player`) is held by the spec's own wrapper around `fetch`. Every file under `/_app/immutable/` is held with `page.context().route`. Back is pressed, and the test waits until the app asks for a file. Then the read is let go, the test waits until the page has had its answer and acted on it, and only then the files are let go. It then checks: Players shows, at its own address; Forward opens the address again, which goes on to its target; Back from there shows Players. Forward has one test the same way. Each page also has a check with no press: it goes to its target, and Back opens Players.
- On `main`, each Back test must fail because the target shows, not Players.
- `send-on.svelte.test.ts`: no target, a target, a target while a navigation is under way, that navigation ending with the page still there, and its own `goto` under way (called once).
- Live drive on a mock build in Chromium, beside `main`: the example in the issue, a Back 100ms and 150ms after the router listens, and a plain visit to each page with the history length.

**Red, on the code before the fix.** `E2E_PORT=4265 pnpm e2e e2e/back-while-sent-on.spec.ts --repeat-each=3 --workers=4`: 21 failed, 18 passed. The 21 are the six Back tests and the Forward test, 3 of 3 each. The 18 are the checks with no press. Each failure is the same check, that Players shows at its own address, and names the page's target instead:

```
Expected: { "address": "/players", "rankings": 25 }
Received, rankings 0 each time:
  /players/P-9HJD-3XKB/insights  Check your chance, Find even teams, Season recap, and Forward (3 each)
  /players/P-9HJD-3XKB           another player's matches (3)
  /players/P-4RWN-8TQ3/insights  Compare with yourself (3)
  /players/P-4RWN-8TQ3/matches   Matches at its old address (3)
```

With a `sendOn` that only called `goto`, the three component tests about a navigation under way failed.

**Green.** `e2e/back-while-sent-on.spec.ts --repeat-each=10 --workers=4`: 130 of 130, at a load of 18 to 37. `pnpm e2e`: 1437 passed. `pnpm e2e:pwa`: 16. `pnpm test:coverage`: 11344. `pnpm check:size`: Sign in 201.6 KB of 203, Home 226.9 KB of 228.

**Live drive** (mock builds in Chromium, Pixel 7 size):

- Check your chance reloaded, then one Back after the router listened, 32 tries each, the two builds taking turns at a load of 31 to 79. The Players entry was lost, 100ms after: 11 on `main`, 0 with the fix. 150ms after: 2 on `main`, 0 with the fix. The page had often left before the press, when nothing can be lost: 4 and 2 of the 32 at 100ms, 19 and 26 at 150ms (`main`, then the fix). So the 150ms numbers say little.
- A plain visit to each of the six pages, by a reload and by a link in the app: it goes to its target, `history.length` is 5 before and after the reload, and Back opens Players. Compare with your code in small letters and `?format=singles` still goes to the usual form of the code and keeps the format.
- A Back after the page's own `goto` began, a double Back over whole pages (to Home), and a link pressed while the page waits: the page the player asked for shows, and no entry is lost.
- A failed read: each page stays at its address, and all but `/matches` show an error. `/matches` stays on "Opening your matches…", and does so on `main` too. That isn't changed here.
