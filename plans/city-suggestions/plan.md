# Plan: Show the city suggestions when the field is low on the screen (issue #542)

**Status:** done

Risk tier: Medium. A small change, but to existing sign-up behavior that depends on layout.

Domain skills: frontend-design, impeccable: not applicable because no new styling. a11y-debugging: not applicable beyond the existing axe tests, because roles and names don't change. humanizer: invoke for the one new message.

## Cause

Photon answers and the content security policy allows it. On production (v1.1.2) with the backend stubbed, "Austin" returned 200 and five options were in the page. On a Pixel 7 screen the list was 11px tall: the input's bottom edge was at 822 of 839px.

- `combobox-content.svelte` caps the list at the space Bits UI measures (`--bits-combobox-content-available-height`).
- `location-field.svelte` passes `avoidCollisions={false}`, so the list never opens above the field, however little space is below it.
- Separately, a search that finds nothing shows no message, so the field looks broken. A failed search already has one.

## Acceptance criteria

1. On the Pixel 7 project, typing a city at sign-up with the field at the bottom of the screen shows a list whose options are fully inside the viewport and can be tapped.
2. With room below, the list still opens below the field.
3. A search that finds nothing says "No cities found. Check the spelling, or clear the field." under the field and in the polite live region. A field error takes its place, as for the failure message. It goes away on the next search, when the field is cleared, and when the field is locked.
4. Keyboard use, the failure message and Profile details work as before.
5. When the number of results grows while the list is open, the list moves to the side where its options fit, as it would if opened fresh. The keyboard, the highlight and focus keep working after the change, and the list doesn't blink.
6. A highlighted city that is still in the new results stays highlighted, so Enter picks it. If it is gone, the first option is highlighted.

## Files that change

- `app/src/lib/features/auth/components/location-field.svelte`: drop `avoidCollisions={false}`, so Bits UI's default applies. Update the comment on `note`. After each set of results, pick the side where the whole list fits and pass it to Bits UI as `side` (criterion 5). The options stay in the page, and get new nodes only when the highlighted one is gone (criterion 6).
- `app/src/lib/ui/combobox/combobox-content.svelte`: the comment only. The list is no longer always under the input.
- `app/src/lib/features/places/place-search.svelte.ts`: an empty result settles with the message above. Update the comment on `message`.
- Tests: `app/src/lib/features/places/place-search.svelte.test.ts`, `app/src/lib/features/auth/components/location-field.svelte.test.ts`, `app/e2e/auth.spec.ts`.

## Order of work

1. Red tests, committed alone: the e2e test for criterion 1, component tests for criteria 1 to 3, a `PlaceSearch` test for the empty message.
2. The fix. Then the full gate and a live drive.

## Risks

- The list could cover the field or jump between above and below as results change. The live drive checks both. It never covers the field. It can change sides when the number of results changes, which criterion 5 asks for.
- `player-slot.svelte` also passes `avoidCollisions={false}`, but scrolls its list into view when it opens. It stays as it is.

## Proof

- Criterion 1: the e2e test fails on `main` because the list is about 11px tall, and passes after.
- Criteria 2 and 3: component tests in Chromium. Criterion 4: the existing suites.
- The rewritten component tests (see Decisions) still catch the defect. On the merge base with `main` (`8f257790`), with only `location-field.svelte.test.ts` from this branch, `pnpm exec vitest run src/lib/features/auth/components/location-field.svelte.test.ts` gives 4 failed, 9 passed. The list with no room below is off the screen (visible ratio 0), and the three tests for the empty message find no message.
- Criterion 5: the component test with 70px free below, one result then five, fails before its fix (the second option is 45% visible) and passes after. A second test covers the keyboard, focus and ARIA attributes after the change. A live drive recorded the list after every paint, on a Pixel 7 screen at 16, 70, 120 and 180px free below, at 1280x720, and on a 320x330 screen where five options fit on neither side: each change was one step, 6px from the field, with no missing list.
- Criterion 6: two component tests press ArrowDown while the next search is out, then Enter. With the remount, both pick the first city. They pass now, and a third covers a highlighted city that is gone when the answer adds others. Four more cover an answer that only drops cities, the highlighted one among them: one left, two left, one reached with the arrow keys, and one that was scrolled to. Before the fix nothing is highlighted in any of the four. A live drive at sign-up and Profile details, on a Pixel 7 screen and at 1280x720, found one highlighted option after every paint.

## Decisions

- 2026-12-12: three assertions in the frozen test `location-field.svelte.test.ts` were rewritten, with the maintainer's approval. `toBeEmptyDOMElement()` became a check that the live region's `textContent` is empty. The matcher counts every child node except comments, so the empty text node Svelte leaves failed it although the region said nothing. Nothing else in a frozen test changed.
- 2026-12-12: review found that the list stayed squashed below the field when the results grew from one to five. The height cap cut the open list before Bits UI could see that it no longer fit, so it never moved. Criterion 5 was added for this, first with a remount of the list for each set of results (`{#key places.items}`). `player-slot.svelte` does not change.
- 2026-12-12: review found that the remount lost the player's highlight on every answer, so Enter could pick the wrong city. The location field now measures the whole list, including what the height cap hides, and sets Bits UI's public `side` prop. The options keep their nodes, so Bits UI keeps the highlight itself. Lifting the height cap while Bits UI measures was not used, because a list that fits on neither side would show too tall for a frame on every answer. Carrying the highlighted label across a remount was not used, because Bits UI has no public way to set the highlight.
- 2026-12-12: review found that when an answer drops the highlighted city and only keeps cities that were already listed, nothing is highlighted, and the arrow keys and Enter do nothing. It happens on `main` too. The project owner chose to fix it here. Bits UI highlights the first option only when an option is added, so the field adds the options again when `aria-activedescendant` names one that is gone. In every other case they keep their nodes.
