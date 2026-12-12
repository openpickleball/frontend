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

## Files that change

- `app/src/lib/features/auth/components/location-field.svelte`: drop `avoidCollisions={false}`, so Bits UI's default applies. Update the comment on `note`. Render a new list for each set of results with `{#key places.items}` (criterion 5).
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
- Criterion 5: the component test with 70px free below, one result then five, fails before the remount (the second option is 45% visible) and passes after. A second test covers the keyboard, focus and ARIA attributes after the change. A live drive on a Pixel 7 screen recorded every frame at 16, 70, 120 and 180px free below: each change was one step, with no missing list.

## Decisions

- 2026-12-12: three assertions in the frozen test `location-field.svelte.test.ts` were rewritten, with the maintainer's approval. `toBeEmptyDOMElement()` became a check that the live region's `textContent` is empty. The matcher counts every child node except comments, so the empty text node Svelte leaves failed it although the region said nothing. Nothing else in a frozen test changed.
- 2026-12-12: review found that the list stayed squashed below the field when the results grew from one to five. The height cap cut the open list before Bits UI could see that it no longer fit, so it never moved. Criterion 5 and the remount were added for this. `player-slot.svelte` does not change.
