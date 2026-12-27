# Plan: Remove Simple view from the Account menu (issue #988)

Risk tier: Medium. It takes away an existing way in, but it is mostly deletion, and component and end-to-end tests cover both menus. The issue names the change, the files and the tests, and it is the maintainer's approval of this plan.

Domain skills: test-driven-development, invoke. Frontend design and accessibility skills, not applicable: nothing new is drawn, and `e2e/account-menu.spec.ts` already checks the menus with axe. Django, API, auth, email and payments skills, not applicable: only `app/` and plans change.

## Acceptance criteria

1. Neither Account menu (the phone's sheet and the side nav's menu from 1024px) has a "Simple view" item. Both read: Settings, Send feedback, a separator, Sign out. The arrow keys move through the items that are left.
2. The Settings switch and the note on Home still turn Simple view on. Neither changes.
3. No unused code for the item is left: the item, its icon import, `AccountInfo.simpleView`, the value the root layout passes and its `simpleViewOffered` import, and the "Simple view" name in the e2e `accountRow` type.
4. `app/AGENTS.md` and `plans/simple-view/plan.md` say that players find Simple view in two places: Settings and the note on Home.

## Files that change

All paths are under `app/` unless they start with `plans/`.

- `src/lib/ui/app-shell/account-tab.svelte` and `account-menu.svelte`: remove the item and the `ALargeSmallIcon` import. In `account-menu.svelte`, the comment that lists the items too.
- `src/lib/ui/app-shell/nav.ts`: remove `simpleView` from `AccountInfo`.
- `src/routes/+layout.svelte`: remove the value and the `simpleViewOffered` import. Keep `simpleView`, which the Simple layout reads. `simpleViewOffered` stays exported, because `simple-view-setting.svelte` and `simple-view.svelte.ts` use it.
- Delete `src/lib/ui/app-shell/account-tab-simple-view.svelte.test.ts`, `account-menu-simple-view.svelte.test.ts` and `src/routes/root-layout-simple-view-menu.svelte.test.ts`.
- `src/lib/ui/app-shell/account-tab.svelte.test.ts` and `account-menu.svelte.test.ts`: the tests of the item order also check that the separator is between Send feedback and Sign out. Only the deleted files checked that.
- `e2e/simple-view-release.spec.ts`: delete the two Account menu tests, the imports only they used, and the header comment's words about the menu. Keep the tests of the note.
- `e2e/account-menu.spec.ts`: the `ITEMS` list, the header comment, the arrow key order, and the count of targets at 320px (4, with the close button) and its comment. The sheet's order test now uses `toHaveText` with the close button last, because `toContainText` with a list also passes when there are more items, so it passed with the old item there.
- `e2e/helpers.ts`: `accountRow` no longer takes "Simple view".
- `AGENTS.md`: the app shell item (the sheet's items, and `simpleView` in what the layout passes) and the Simple view item (two places, not three, and what `simple-view-release.spec.ts` checks).
- `plans/simple-view/plan.md`: change the decisions "Players find Simple view in three places" and "The Account menu item is ..." to say what replaced them, with the date and #988, and add a step for #988. `plans/simple-view/764-accessibility.md` is the record of #764, so it gets only one line at the top that points here.

## Order of work

1. Red: change `e2e/account-menu.spec.ts` and `e2e/helpers.ts` first, and see the item order (both menus), arrow key and count tests fail on the old menus. The two component order tests pass before and after, because their account has no `simpleView`.
2. Remove the item, the prop, the layout's value and the tests of the item.
3. Docs.
4. The full gate, then the live drive.

This is no defect, so no test is frozen.

## Risks

- `noUnusedLocals`, ESLint or `svelte-check` finds an import left behind: `pnpm lint` and `pnpm check` cover it.
- A test elsewhere opens Simple view through the menu: a search found only the two tests in `e2e/simple-view-release.spec.ts`.
- Not done on purpose: the Settings switch, the Home note, `simpleView.turnOn()` and the Simple layout stay as they are. The Privacy Policy names no menu item, so it needs no new wording.

## Proof

- Criterion 1: `e2e/account-menu.spec.ts` (order in both menus, arrow keys, 4 targets at 320px) and the two component order tests.
- Criterion 2: `e2e/simple-view-release.spec.ts` (the note), `e2e/simple-view.spec.ts` and `e2e/simple-view-tasks.spec.ts` (the switch), all unchanged for these paths.
- Criterion 3: `grep -rnE "ALargeSmall|a-large-small|account\.simpleView|accountRow\(page, 'Simple view'\)" app/src app/e2e` finds nothing, and `pnpm lint` and `pnpm check` pass.
- Criterion 4: read the docs.
- Live drive: open both menus (390px and 1280px) and read their items, move through the desktop menu with the arrow keys, then turn Simple view on from the Settings switch and from the Home note.
- Measured on `origin/main` (cc34e4fa), for the absent item: `grep -rnE "Simple view" app/src/lib/ui/app-shell/account-tab.svelte app/src/lib/ui/app-shell/account-menu.svelte` finds the item in both files, and `e2e/account-menu.spec.ts` there expects it in both menus.
