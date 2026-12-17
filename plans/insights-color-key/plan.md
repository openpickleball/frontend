# Insights color key (issue #567)

**Status:** done

Risk tier: Medium. It changes how the rating chart looks (stateful SVG a unit test cannot fully judge) and a switcher shared by four pages, so it needs browser tests and a live check, but it touches no auth, data or API.

Domain skills: chrome-devtools-mcp:a11y-debugging, invoke for the live drive (hidden legend still names the group, the key is hidden from screen readers, contrast of the colored points). frontend-design and impeccable: not applicable, because the change reuses the app's existing tokens and patterns and adds no new visual direction (impeccable's record covers `site/` only). context7: not applicable, because the change uses only the Svelte and Tailwind APIs already in these files.

## Goal

Insights carries less text and one key explains its colors (frontend#567). Much of the text the issue was written about is already gone (#504, #555, #620). The maintainer's decisions on the issue, 2026-12-16:

1. Color each chart point by its change and add one key under the chart (option A).
2. Keep one Demonstration badge per section (option A, the #533 rule). No change.
3. Hide the "Format" label above the Doubles | Singles switcher from view, and keep it as the switcher's name for screen readers (option A). This also changes Rating history, Partners and Compare, which share the switcher.
4. Keep the long Stats labels (option B). No change.

## Acceptance criteria

1. Each point on the rating history chart is filled by the sign of the change the backend sent for it: `fill-success` (green) for a rise, `fill-danger` (red) for a fall, and the line's own color (`fill-secondary`) for zero, a change that rounds to 0.00, or no change (`delta` null, as in a recount). It reads the sign only, with the same zero rule as `deltaClass`, and works out no rating (hard rule 2).
2. The line, the ring around the active point, the tooltip and each point's accessible name are unchanged.
3. Under the chart, while it is drawn, one key shows a swatch and a word for each color: a green swatch with "Rise", then a red swatch with "Fall". Each swatch is paired with its word, so color is never the only cue. The key is built from one exported list of entries (`CHART_KEY` in `rating-history-chart.ts`), so a later issue can add an entry with no new layout.
4. The key is hidden from screen readers (`aria-hidden="true"`), because the colors add nothing a screen reader does not already get from the linked points' names, the chart's caption and the change list. Points have names only when linked (your own view), so the reason is not the points alone. It does not show for the loading, error or empty states, or before the plot is drawn (the SVG waits for a measured width).
5. The "Format" label above the switcher is no longer visible on Insights, Rating history, Partners and Compare. The switcher is still a group named "Format" for a screen reader, its radios are unchanged, it still fits one line at 320px, and Singles is still turned off on Partners.
6. Every other use of `Segmented` (Matches filter, Rankings filter, the record form, the upload form, Members) still shows its label.
7. The Demonstration badges and the Stats labels are unchanged.
8. Both themes: the green and red points are told apart from the line and from each other in black and ivory.

## Files that change

- `app/src/lib/features/players/rating-history-chart.ts`: add `pointClass(delta)` (`fill-success`, `fill-danger` or `fill-secondary`, sharing `deltaClass`'s zero rule) and `CHART_KEY`, a readonly list of `{ label: string; swatch: string }` (`{ label: 'Rise', swatch: 'bg-success' }`, `{ label: 'Fall', swatch: 'bg-danger' }`). Keep the module's comment true.
- `app/src/lib/features/players/rating-history-chart.svelte`: the point's inner circle takes `pointClass(point.row.delta)` in place of `fill-secondary` (keep `stroke-primary` and the 2px ring). After the `<figure>` and before the "Showing the latest 500 changes." line, inside the ready branch, render the key: a `ul` with `aria-hidden="true"` and `data-testid="chart-key"`, a wrapping flex row (`flex flex-wrap gap-x-4 gap-y-1`), each `li` a `size-2.5 rounded-full` swatch then the word in `text-sm text-muted`. Tailwind defaults only (no square brackets).
- `app/src/lib/ui/segmented/segmented.svelte`: add an optional `hideLabel?: boolean` prop. When true, the `FieldLegend` gets `sr-only`. Default false, so other callers do not change.
- `app/src/lib/features/players/format-picker.svelte`: pass `hideLabel`. Update its comment.
- Tests (below), plus `rating-history-chart-key-drawn.svelte.test.ts` from review (see Decisions).
- `app/AGENTS.md`: the hidden switcher label, in the paragraph on narrowing a page, and the point colors and key, in the `deltaClass` paragraph.

## Order of work

1. Red: `rating-history-chart.test.ts` cases for `pointClass` (rise, fall, 0, 0.004 rounding to zero, -0.004, null, undefined) and `CHART_KEY` (labels Rise then Fall, each with a swatch class). Then green.
2. Red: a component test, `rating-history-chart-colors.svelte.test.ts`, rendering the chart with made-up changes (a rise, a fall, a zero, a recount with null delta): each `chart-point` inner circle has the expected fill class; `chart-key` is present, `aria-hidden`, lists "Rise" then "Fall" each with its swatch; the key is absent in the loading, error and empty states. Then green.
3. Red: `segmented.svelte.test.ts`: with `hideLabel`, the group is still named by the label and the legend text is not visible; without it, the label is visible. Then green.
4. Change `format-picker.svelte.test.ts` line 21 from visible to not visible (intended behavior change from decision 3), keeping the group name check. Add the same not-visible check in `e2e/insights.spec.ts` (Insights) and assert the radiogroup named "Format" is still there. Then pass `hideLabel` in `FormatPicker`. (See Decisions for how the tests check a hidden label.)
5. `e2e/insights.spec.ts`: on the Insights chart, the key shows "Rise" and "Fall" and points carry the color classes the mock data implies.
6. Full gate, then the live drive.

## Risks

- Dark green (`#3b5c12`) on ivory sits close to the near-black line. The 2px page-color ring around each point separates it from the line; the live drive must check both themes. If green points cannot be told from the line in ivory, stop and report (BLOCKED) rather than invent a new token.
- `Segmented` has several other call sites. The prop defaults off, so only `FormatPicker` changes; criterion 6 guards the rest.
- Hiding the legend could shift the switcher's spacing (the legend's `mb-2`). `sr-only` takes the legend out of flow, so check the 8 above the switcher still reads as before.
- Not done on purpose: no change to the Demonstration badges, the Stats labels, the tooltip or the change list on Rating history; no neutral entry in the key (a neutral point is the line's own color).

## Proof

- Criterion 1: `rating-history-chart.test.ts` (`pointClass`) and the component color test.
- Criterion 2: the existing chart tests (tooltip, roving, names) stay green unchanged.
- Criteria 3 and 4: the component color test and `e2e/insights.spec.ts`.
- Criterion 5: `format-picker.svelte.test.ts` (not visible, group named Format, 320px), `e2e/insights.spec.ts`, and the existing Partners fixed-format tests.
- Criterion 6: `segmented.svelte.test.ts` default case and the existing `e2e/matches.spec.ts` and `e2e/rankings.spec.ts`.
- Criterion 7: existing tests unchanged.
- Criterion 8 and the live drive: `pnpm dev` with mocks, own Insights page, Doubles and Singles, black and ivory, at 320px and 1280px: screenshots of the chart with green, red and neutral points and the key; the switcher with no visible "Format" on Insights, Rating history, Partners and Compare; the accessibility tree shows the group "Format" and no key.

Measured on `main` (be36e600), for the "phrase absent" test (criterion 5): `format-picker.svelte.test.ts` line 21, `expect.element(page.getByText('Format', { exact: true })).toBeVisible()`, passes in the baseline `pnpm test` run (668 files, 6723 tests passed), so "Format" is visible today and the new not-visible assertion will fail before the change.

## Steps

- [x] Point colors and key (criteria 1 to 4)
- [x] Hidden Format label (criteria 5 and 6)
- [x] e2e and live drive (criterion 8)
- [x] Docs

## Decisions

- The four decisions above, from the maintainer on the issue thread, 2026-12-16.
- The key is hidden from screen readers: the colors add nothing a screen reader does not already get from the linked points' names, the chart's caption and the change list.
- The key follows the plot's own condition (`width > 0 && axis`), so it never shows without a chart (review finding F2). Its test hides the column with `display: none` rather than giving it a 0px width, because the key's own words give the grid a minimum width of about 45px, so a 0px column never measures 0 and the plot stays drawn.
- The key always lists Rise and Fall while the chart shows, even when one kind has no point, so it does not change between formats.
- "Not visible" is measured, not left to `toBeVisible`. Both Vitest's and Playwright's `toBeVisible` count the `sr-only` legend as visible, because it keeps a 1px clipped box. So the Segmented, FormatPicker and e2e checks assert the `sr-only` class and a box no more than 1px high, and that the group is still named "Format".
