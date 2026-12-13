# Name the player behind a typed code (issue #570)

**Status:** done

Risk tier: Medium. It adds an async lookup to the app's most used form, with late answers and account changes to get right. It changes no API call that writes, and nothing that counts.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the chip already has this look for a player picked by name).

## Goal

On Record a match, a player entered by OPEN code shows as the code alone, and nobody recognizes a code. Every filled slot should lead with the name, where the backend gives one.

## What is true today

- `PlayerSlot` shows the name first and the code small and muted when `name` is set. `form.commit` sets `name` to `''` for a typed code, and `form.restore` keeps whatever name was kept.
- `lookupPlayer(code)` in `features/find-players` finds a player by their whole code through `GET players/{code}`. It answers one player, none on a 404 or a blank name, or a failure (`offline`, `throttled`, `signed-out`, `other`). It never throws, except for a cancelled lookup.
- The backend answers 404 alike for an unknown code and an inactive account. Every active player has a name the viewer may see.

## Acceptance criteria

1. A typed code shows as a chip at once, as today. Its name is then looked up, and the chip leads with it, as for a player picked by name. The remove button's name follows.
2. The same happens for each slot that has a code and no name when the form opens: a kept draft, and a queued match the player opens to fix. A slot that already has a name is not looked up.
3. It covers every slot a player can fill: partner, opponents, and all four on the organizer's add and correct forms. The player's own slot and the fixed players of a correction or a settle stay as they are.
4. When no active player has the code, the code stays and a note under it says: "We couldn't find a player with this code. Check it with them." The note is not an error: it doesn't block sending, isn't in the error summary, and the backend still decides.
5. When the lookup fails for any other reason, the code stays alone, with no note and no error. Nothing is retried on a timer. Once the device is back online, slots still without an answer are looked up once more.
6. Nothing waits for the lookup: the form can be filled in, sent or queued before it answers.
7. A late answer changes nothing when the slot has been cleared or has another code, the form has gone, or another account is signed in.
8. A found name is kept in the draft with its code, as a picked name is. The note is not kept.
9. A screen reader hears the name when it arrives, or the note, once, and focus doesn't move.
10. The same code is looked up once at a time, and not again in the same form after an answer.
11. Works at 320px with a long name, in both themes, with no WCAG 2.1 AA violation.

## Design

- The lookup lives with the form's state (`code-names.ts`, next to `form.svelte.ts`), not in `PlayerSlot`, so a name reaches the draft and the queue like any other. Each `Slot` gains a flag for "not found".
- `RecordMatchForm` takes the lookup as a prop with `lookupPlayer` as the default, as it does for `search`, so tests pass a stand-in. find-players imports players, which imports record-match, so it may be read only when called, never as the module loads. `load-order.test.ts` checks that.
- The note uses the slot's description, so it is tied to the remove button as an error is. An error and a note never show together: the error wins.
- The notice `aria-live` region of `PlayerSlot` says the name or the note.

## Order of work

1. The form's state and its lookups, tests first.
2. The chip, the note and what a screen reader hears, tests first.
3. One e2e test: a typed code, an unknown code, and a reload that keeps both. Docs in `app/AGENTS.md` only if a line there becomes wrong.

## Risks

- **A slow lookup must not write into the wrong slot.** Each answer is matched to the slot and the code it was asked for.
- **The e2e and component tests that type codes** may now see a name in front of the code. `data-testid="chip"` still holds only the code.

## Not in this change

- The player's own slot, and looking up names on any other page.
- Telling a mistyped code from a closed account. The backend doesn't say which.

## Decisions

- 2026-12-12: the project owner chose the code with a note over the code alone when no active player has the code, with the note's words, and approved this plan.
- 2026-12-12: a screen reader hears "P-XXXX-XXXX is Oren Quill." when a name arrives. Several can arrive at once, as when a draft opens, so each one says its code. A name or note the slot already had when it showed is not said.
- 2026-12-12: the lookups stop once the match is recorded or queued. A name that came after that would have written the finished draft again.
- 2026-12-12: the lookups stop when the account leaves (`session.onLeaveSignedIn`), as the organizer pages already do with their forms.
- 2026-12-12: a lookup that was open when the device came back online, and then fails, is asked once more. It may have been sent before the connection returned.
- 2026-12-12: four e2e specs waited for a remove button named after the code. They now look for the chip that holds the code.

## Proof

- Tests: `form-names.test.ts` and `code-names.test.ts` (the form's state), `player-slot-names.svelte.test.ts` and `record-form-names.svelte.test.ts` (the chip, the note, what is said, and the form's wiring), and `e2e/typed-code-names.spec.ts` (320px, a reload, axe in both themes). Each failed before its code was written, except a guard that a name already there is not said. The e2e test was run against a build with the lookup switched off to see it fail.
- The full gate passed: format, lint, types, 5,532 unit and component tests, both builds, the build check and 498 e2e tests. Two earlier unit runs failed on time limits while other work loaded the machine, and the next full run passed.
- Live drive on a mock build, in Chromium at Pixel 7, 320px and 1280x720, in both themes, by touch on the phones and by keyboard on the desktop: 42 of 42 runs passed. It covered lower case with no hyphens, an unknown code, a long name, slow answers with the slot cleared, refilled or hidden by singles, sending first, offline then online, a 500, a draft with no name, a queued match opened to fix, the organizer's add and correct forms, and a player's correction and a settle, which asked for nobody. The change of account is covered by a component test only.
- After a rebase onto `main` on 2026-12-13: 5,538 of 5,539 unit and component tests and all 506 e2e tests passed. "says the figures are demonstration ones" in `rankings-page.svelte.test.ts` fails the same way on `main` on that machine and passes in CI: with its font, the open Filter popover covers the badge the test clicks.
- Two reviewers and a separate check of the running app (112 checks) found no defect.
