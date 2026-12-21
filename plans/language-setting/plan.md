# Language setting, English only (issue #279)

**Status:** active

Risk tier: Low. One static row on the Settings page, built from the parts the App version row already uses. No API call, no storage, no new route, and a server render test covers all of it.

Domain skills: frontend-design and impeccable not applicable because the row reuses the existing `Item` parts with no new styling. vercel-react-best-practices not applicable because the app is SvelteKit. No API, data, auth or email skill applies: nothing is sent or stored.

## Goal

Settings > Help and about has a Language row that shows English. The owner asked for a stub with English as the only option (comment on #279): Spanish comes later. With one language there is nothing to pick, so the row shows the language and opens nothing, like App version. When a second language is ready, the row becomes a picker that defaults to the browser's language, and the backend side (openpickleball/backend#324) decides whether the choice is stored with the account.

## Acceptance criteria

1. A signed-in player sees a "Language" row in Help and about on `/settings`, with "English" as its value.
2. The row sits just before App version, after Status.
3. The row is not a link or a button, and the page offers no other language anywhere.
4. Nothing new is stored in the browser and nothing is sent to the backend (so the Privacy Policy cookies section does not change).
5. `app/AGENTS.md` describes the row, so a later picker knows where it goes.
6. The full app gate passes.

## Files that change

- `app/src/routes/settings/+page.svelte`: the Language row, before App version, the same markup as App version (title, value in `ItemActions` with `text-base`), with `data-testid="app-language"`.
- `app/src/routes/settings/settings-page.test.ts`: a test for criteria 1 to 3.
- `app/AGENTS.md`: one bullet for the Language row.
- `plans/language-setting/plan.md`: this plan, set to done at the end.

## Steps

- [ ] Write the failing test: the rendered page's Help and about text has "Language English" right before "App version", the value element `app-language` holds "English", and the row is in no `<a>` or `<button>`.
- [ ] Add the row.
- [ ] Add the AGENTS.md bullet.
- [ ] Run the gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build` in `app/`.

## Risks

- Promising a language that does not exist breaks hard rule 3 (say only what is true today). The row has no description, so it names no future language.
- A later picker might expect a stored choice. Nothing is stored now, so there is nothing to migrate.

## Proof

- Criteria 1 to 3: the new test in `settings-page.test.ts`.
- Criterion 4: the diff adds no storage call and no fetch (review).
- Live drive: skipped for Low, because the server render test fully covers a static row with no interaction.

## Decisions

- Static row, not a one-item picker: a picker with one choice does nothing, and the issue says to add the choice when a second language is ready.
- No description under the row: any hint about more languages would say something that is not true today.
