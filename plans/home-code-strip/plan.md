# Tighten the code strip on Home (issue #561)

**Status:** active

Risk tier: Low. One presentational component (`CodeStrip`) changes its spacing, caption and button. The copy action and its confirmations stay as they are. No API, auth, data or routing change, and a browser component test can measure the height and drive the copy.

Domain skills: superpowers:test-driven-development: invoke. frontend-design and impeccable: not applicable because the change follows existing patterns (the theme toggle's ghost icon button, the `label` caption, the spacing steps in `app/AGENTS.md`) and adds no new visual language. context7: not applicable because only APIs already in the code are used. Backend, Expo, React, email and payments skills: not applicable, no such code.

## Goal

On Home the OPEN code strip takes less height and sits close to the profile header: the code and one Copy control, with a short confirmation, and no helper text a player doesn't need.

## Acceptance criteria

1. In a 280px wide container (a 320px phone less the 20px gutter on each side), the strip is one row: the code and the Copy button share a line, and the strip's height is at most 44px (the button's height).
2. The strip has no line above it and sits `mt-4` under the profile header, one of the spacing steps in `app/AGENTS.md`, instead of `mt-8`, a line and `pt-4`. Its whole footprint (margin plus height) is at most 60px; on `main` it is about 96px at full width and about 150px at 280px.
3. The text is a caption "OPEN code" and the code. There is no "Your OPEN code" helper text. The one control is a ghost icon button with the Copy icon, named "Copy code" (`aria-label` and `title`), 44px square (`size-11`), like the theme toggle.
4. One press writes the code to the clipboard and shows the toast "Code copied". A failed copy still shows "Couldn't copy. Select the code and copy it by hand." There is still no Share button.
5. Component tests cover 1, 3 and 4. The existing e2e tests that find the button by the name "Copy code" pass unchanged.
6. Checked in the app at 320px and from `lg` (1280px), in the black and ivory themes.

## Files that change

- `app/src/lib/features/players/code-strip.svelte`: the layout, caption and button above. Default `class` becomes `mt-4`. Update its comment.
- `app/src/lib/features/players/code-strip.svelte.test.ts`: tests for criteria 1, 3 and 4.
- `plans/home-code-strip/plan.md`: this plan.

## Order of work

1. Add the failing tests (height and one row at 280px, the "OPEN code" caption and no "Your OPEN code", the icon-only button named "Copy code" with no visible text). Commit them.
2. Change the component until they pass. Commit.
3. Run the full app gate. Drive Home in the app at 320px and 1280px in both themes.

## Risks

- The code and button wrapping at 320px. The row keeps the button from shrinking and lets only the caption and code wrap, and the height test runs at 280px.
- An icon-only button is less obvious than text. The Copy icon is the common sign for copy, it sits right after the code, and its name and tooltip say "Copy code".
- Nothing else uses `CodeStrip`'s default class: Home renders it with no `class`.

## Proof

- Criterion 1, 2: a browser component test that imports `src/routes/layout.css`, renders into a 280px container and checks the height, the top margin, no top border, and that the button's top is within the code's row.
- Criterion 3: component tests on the caption text, the missing phrase and the button's name and visible text.
- Criterion 4: the existing copy and failure tests, kept.
- Criterion 5: `pnpm test` and `pnpm e2e`.
- Criterion 6: screenshots from the live drive.
- Measured on `main` (`3a78a3e1`). A throwaway browser test meant to render into a 280px container passed `{ container }` as `render`'s third argument, which vitest-browser-svelte ignores, so it measured the strip at the runner's full width: height 64.39px, `margin-top` 32px, `border-top-width` 1px, about 96px in all. The red run of the frozen height test, which renders into the 280px container with `{ target }`, measured 118.39px plus the 32px margin on `main`: there the button wraps under the code.

## Decisions

- Keep the toast as the confirmation. It is already short ("Code copied") and the failure message needs the same place.
- Caption "OPEN code", the same words the profile shows for another player's code, so "Your" is the only helper text cut.
