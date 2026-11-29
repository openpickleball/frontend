# Plan: Move the scoreboard's table to the shadcn Table (issue #129)

**Status:** done

Risk tier: Low. A markup swap inside one component: the screen reader table in `scoreboard.svelte` moves from a native `<table>` to the restyled shadcn-svelte `Table` from #353. It stays hidden with `sr-only`, so nothing changes for the eye, and the accessible table (caption, column headers, row headers, cells) stays the same. Two files, and the browser component tests cover the accessible tree.

Domain skills:

- superpowers:test-driven-development: invoke. Write the new test first and see it fail on the native table.
- frontend-design, impeccable: not applicable because nothing visible changes.
- chrome-devtools-mcp:a11y-debugging: not applicable because the Vitest browser tests read the accessible roles and names in Chromium.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is not touched.

One pull request, so this plan only records the run. It covers the Table part of #129. Card (`code-card.svelte`, `status-panel.svelte`, `ratings-card.svelte`) and Item (`match-row.svelte`) stay open there, so the PR says `Refs #129`.

## Goal

The scoreboard's screen reader table uses `#lib/ui/table/`, so the app has one table pattern. Players see and hear the same scoreboard as before.

## Acceptance criteria

1. `app/src/lib/features/matches/components/scoreboard.svelte` renders its screen reader table with `Table`, `TableCaption`, `TableHeader`, `TableBody`, `TableRow`, `TableHead` and `TableCell` from `#lib/ui/table/index.js`, and has no native `<table>`, `<thead>`, `<tbody>`, `<tr>`, `<th>`, `<td>` or `<caption>` of its own.
2. The accessible table is unchanged: named "Score by game" by its caption, one column header "Team" and one per game ("Game N"), one row per team whose row header is the team's names plus ", winners" for the winner, and one cell per game with that team's points. Column headers keep `scope="col"` and row headers `scope="row"`.
3. The table stays inside the `sr-only` wrapper, so the page looks the same. It is not given `region`, so the hidden scroll box is no keyboard stop: Tab never lands on something invisible.
4. The visible grid (`aria-hidden`) and the result sentence (`scoreboard-result`) are unchanged.
5. No file PR #377 changes is edited (`gh pr diff 377 --name-only`).

## Files that change

- `app/src/lib/features/matches/components/scoreboard.svelte`: the swap.
- `app/src/lib/features/matches/components/scoreboard.svelte.test.ts`: tests for criteria 1 to 3.
- `plans/scoreboard-table/plan.md`: this plan.

## Order of work

1. Add tests to `scoreboard.svelte.test.ts`, run them, and see the `data-slot` one fail on main:
   - the table is the shared one (`[data-slot="table"]`, inside `[data-slot="table-container"]`);
   - the container has no `tabindex` and no `role="region"`, and the table sits inside an `.sr-only` element;
   - the container does not scroll (`overflow-x` is `visible` with the app styles loaded);
   - every team row has one cell per game with its points (for `sampleMatch()`, the cells of each row read the team's scores in game order), and the row headers and column headers keep their scope.
2. Swap the markup in `scoreboard.svelte`. Keep the comment above it.
3. Run the full gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, plus `pnpm e2e` because `e2e/matches.spec.ts` reads the scoreboard.

## Risks

- The `Table` root wraps the table in a `div` with `overflow-x-auto`. Inside `sr-only` (1px, clipped) that does nothing visible, but a `region` would make it focusable, so criterion 3 tests for it. In the run this proved worse: the table overflows the 1px box, so the wrapper became a real scroll box and axe failed `scrollable-region-focusable` on the match page in `e2e/matches.spec.ts`. See Decisions.
- The shared classes (`whitespace-nowrap`, padding) only apply inside the hidden box and do not change what is announced.

## Proof

- Criteria 1 and 3: the new `data-slot` and no-tab-stop tests in `scoreboard.svelte.test.ts`.
- Criterion 2: the existing roles test plus the new cells and scope test.
- Criterion 4: the existing result sentence, names-only and winner tag tests, and `e2e/matches.spec.ts`.
- Criterion 5: `gh pr diff 377 --name-only` shares no path with this branch's diff.
- Live drive: none needed. Nothing visible changes, and the browser tests read the accessible tree in real Chromium.
- Measured on main for the "no tab stop" test: the scoreboard has no table container at all, so the check is about the new wrapper only.

## Decisions

- The visible grid stays a grid. #129 asks only to move the screen reader table, and says the swap has no visible effect. Making the visible scoreboard a real table would be a design change.
- The `sr-only` wrapper sets `*:data-[slot=table-container]:overflow-visible`, so the hidden table's box never scrolls. That keeps it out of the tab order without `region` and passes axe's scrollable region check. It is done in `scoreboard.svelte`, not by a new `Table` prop, so the shared component stays as it is. A browser test loads the app styles and checks the box's `overflow-x` is `visible`.
