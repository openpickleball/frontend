# Plan: Add the Simple view switch, layout and large parts (issue #758)

Risk tier: High. Stateful UI that a unit test can't fully exercise (a stored choice read before the first render, a layout swap, focus after a switch), it changes the root layout that every page uses, and it touches well over a few files. No auth, payments or data changes.

Approval: the maintainer asked for this run to go ahead without a pause, which stands in for the plan approval.

Domain skills:
- `context7-plugin:docs` (Svelte 5, SvelteKit, Tailwind 4, Vitest browser mode, Playwright): invoke for any API not already used in this repo.
- `chrome-devtools-mcp:a11y-debugging`: invoke in the live drive (focus, switch name and state, tap targets at 200% text).
- `frontend-design:frontend-design`, `impeccable:impeccable`: not applicable, the design is fixed by the chosen prototype (Option A) and the app's tokens.
- `vercel-react-best-practices`, `vercel-react-native-skills`, the expo skills: not applicable, this is SvelteKit.
- `humanizer`: not applicable as a skill run; player text follows `app/AGENTS.md` and the issue's exact wording.
- Django, allauth, Celery, ninja, FastAPI, Brevo, Sentry, DigitalOcean: not applicable, no backend, email or hosting change.

Read before you start: `AGENTS.md`, `app/AGENTS.md` (all of it: "Reuse before you build", "Layout", "Tests on a busy machine"), `CONTRIBUTING.md`, `CLAUDE.md` (Attribution, Git exception), `plans/simple-view/plan.md`, and issues #757 to #764. The backend's `CLAUDE.md` does not govern this repository.

## Acceptance criteria

1. `design/simple-view.html` is the Simple view prototype (three options, A chosen), and `plans/simple-view/plan.md` says Option A was chosen and that B and C are not being built.
2. One release flag, `SIMPLE_VIEW_RELEASED` in `app/src/lib/features/simple-view/flag.ts`, is `false`, and a test fails if it changes. `simpleViewOffered` is true only when the flag is true or the build has the API mocks on. In an `off` build with the flag off, players see no switch, no Simple layout and no "Simple view is on" page, whatever the storage holds.
3. Where offered, Settings has a "Display" section with a "Simple view" switch described as "Bigger text and buttons, fewer choices on each screen." The switch works with a keyboard (Tab, then Space) and by touch, and shows its state to a screen reader.
4. Turning it on stores the choice and opens the "Simple view is on" page (`/simple-view`), which says what changed and how to go back. Its h1 takes focus.
5. Turning it off removes the choice and returns to Settings with "Simple view is off. You can turn it on again here." as a status, and focus on the switch. `simpleView.turnOff()` does the same from any page.
6. While Simple view is on, every page except the account, link and invite pages uses the Simple layout: the OPEN mark at the top, one column, and no tab bar, side nav or bell. Every page except Home (`/`) starts with a large "Back to Home" button that goes to `/`. A page with no Simple version renders as the standard page inside it. The site footer with the source code link stays.
7. Shared large parts in `app/src/lib/ui/simple/`: page wrapper (body text 1.375rem), large button (at least 64px high at the default text size, always a visible label, filled or outline), choice (radio options with a legend), text field (label, hint, error wired with `aria-describedby` and `aria-invalid`), error, notice, and "done" page. All sizes in rem, so they follow the browser's text size.
8. The choice survives a reload, and the stored view is the first one drawn: the standard shell never renders before the Simple one, or the other way round.
9. The choice is kept in `localStorage` as `simple-view` = `on` (removed when off). Blocked storage still applies the choice for the visit. The wording for the Privacy Policy's "Cookies and browser storage" section is posted on frontend#778, and the policy pages are not edited.
10. Tests cover all of the above: unit and component tests, and an end-to-end test that turns Simple view on with the keyboard, reloads, and turns it off by touch.

## Files that change

New:
- `design/simple-view.html`: the prototype.
- `plans/simple-view/plan.md`, `plans/simple-view/758-switch-and-layout.md`: these plans (already written).
- `app/src/lib/features/simple-view/flag.ts`, `flag.test.ts`.
- `app/src/lib/features/simple-view/simple-view.svelte.ts`, `simple-view.test.ts`: the stored choice.
- `app/src/lib/features/simple-view/simple-view-setting.svelte`, `simple-view-setting.svelte.test.ts`: the Display section.
- `app/src/lib/features/simple-view/index.ts`.
- `app/src/routes/simple-view/+page.svelte`, `+page.ts`, and a test: the "Simple view is on" page.
- `app/src/lib/ui/app-shell/simple-shell.svelte`, `simple-shell.svelte.test.ts`, and possibly `skip-link.svelte` (below).
- `app/src/lib/ui/simple/`: `simple-page.svelte`, `simple-button.svelte`, `simple-choices.svelte`, `simple-text-field.svelte`, `simple-error.svelte`, `simple-notice.svelte`, `simple-done.svelte`, `index.ts`, and component tests.
- `app/src/routes/root-layout-simple-view.svelte.test.ts`.
- `app/e2e/simple-view.spec.ts`.

Changed:
- `app/src/routes/+layout.svelte`: picks the shell.
- `app/src/routes/settings/+page.svelte`: adds the Display section.
- `app/src/lib/ui/app-shell/app-shell.svelte` and `index.ts`: export `SimpleShell`, share the skip link.
- `app/src/lib/ui/button/button.svelte`: a `large` size, if the large button is built on it (below).
- `app/src/routes/layout.css`: one token, `--text-simple: 1.375rem` (with a line height), since Tailwind has no 1.375rem step.
- `app/src/lib/domain/` routes: `simpleViewOn: '/simple-view'`.
- `app/src/routes/routes.test.ts`: the new page's title.
- `app/AGENTS.md`: one short "Layout" bullet on the Simple layout and flag, pointing at `plans/simple-view/plan.md`. #764 writes the full section.

Not changed: `site/public/privacy/`, `site/public/terms/` (batched, see `plans/simple-view/plan.md` Decisions), `static/theme.js` (see step 3).

## Order of work

Use TDD: a failing test first for each step, then the code.

1. **Prototype.** The source is `/tmp/claude-1000/s/989738964909/scratchpad/proto/simple-view.src.html`. Write `design/simple-view.html` from it: replace `url(data:font/woff2;base64,@@IS@@)` with `url(../app/src/lib/assets/fonts/instrument-sans-latin-var.woff2)` and `url(data:font/woff2;base64,@@KO@@)` with `url(../app/src/lib/assets/fonts/krona-one-latin.woff2)`, so the file stays small and readable, and `@@MARK@@` with the inner markup of `app/src/lib/assets/mark.svg` (everything between its `<svg ...>` and `</svg>`). Remove the `<meta name="claude:search" ...>` line. Leave the rest as it is. Check it opens through the `design` launch entry (port 4174, `/design/simple-view.html`), with the fonts loading and Option A clickable. It holds only made-up players.
2. **Flag.** `flag.ts`:
   ```ts
   /** Simple view stays hidden from players until frontend#764 sets this to true. */
   export const SIMPLE_VIEW_RELEASED = false;
   /** Offered to players once released. Before that, only builds with the API mocks on (dev and e2e, never shipped) offer it. */
   export const simpleViewOffered: boolean = SIMPLE_VIEW_RELEASED || (__API_MOCKS__ && PUBLIC_API_MOCK !== 'off');
   ```
   Use the same mock test as `src/hooks.client.ts` (`__API_MOCKS__` and `PUBLIC_API_MOCK` from `$app/env/public`), so an `off` build folds it to `false`. If importing `$app/env/public` there is a problem for the boundaries rules or for node tests, put the pure rule in a function `offered(released, mocks)` that the constant calls, and test the function. `flag.test.ts` pins `SIMPLE_VIEW_RELEASED === false` (its message says #764 changes it) and tests the rule.
3. **Stored choice.** `simple-view.svelte.ts` exports `SIMPLE_VIEW_STORAGE_KEY = 'simple-view'` and `simpleView`, with:
   - `chosen` (`$state`), read from `localStorage` synchronously when the module loads (`'on'` is on, anything else off; no storage or an error is off). Reading at module load, before the root layout's first render, is what gives "no flash": the app is a single-page app with no server render, so nothing is drawn before this runs. `static/theme.js` stays as it is: it exists for the page colors, which show before the app starts.
   - `active` (getter): `simpleViewOffered && chosen`. Simple pages read only this.
   - `offNote` (`$state`, memory only): set by `turnOff()`, read and cleared by the Display section.
   - `turnOn()`: writes `on`, sets `chosen`, then `goto(resolve(ROUTES.simpleViewOn))`.
   - `turnOff()`: removes the name, clears `chosen`, sets `offNote`, then goes to Settings if not there already.
   - Storage writes in `try`, as `applyTheme` does: blocked storage still changes the view for the visit.
   - The choice survives a sign out and an account switch (a device setting, like the theme). Other tabs are not kept in step: the theme isn't either.
   Tests: on, off, reload (a fresh module load reads it), blocked storage, `active` false when not offered even with `on` stored.
4. **Large parts** in `app/src/lib/ui/simple/`, following "Reuse before you build" (native elements, Tailwind defaults, the tokens, the existing `Button`). Sizes in rem: Tailwind's spacing and type steps are rem already. Borders may stay in px. The prototype's `.sv` styles show the look.
   - `SimplePage`: the wrapper for a Simple page. Body text `text-simple` (1.375rem), an h1 from a `title` prop (`text-3xl font-semibold`, `tabindex="-1"`), which takes focus when the page mounts unless focus is already inside the page (so a client navigation, such as turning the switch on, lands on it). Then its children.
   - `SimpleButton`: a link (`href`) or a button, `variant` `filled` (one per page) or `outline` (default), an optional Lucide `icon` before the label, and the label as children, which is required: an icon never stands alone. At least `min-h-16` (4rem, 64px at the default size), full width, label left-aligned and wrapping, `text-simple font-semibold`, a 3px border, `rounded-2xl`. Prefer a `large` size on `buttonVariants` with a compound variant over a second button.
   - `SimpleChoices`: a `fieldset` with a `legend` and one `label` per option around a native `input type="radio"` (size about 1.75rem, `accent-color` the text color), each option at least `min-h-16`, the picked one with a stronger border. Props: `legend`, `name`, `options` (`value`, `label`, optional `hint`), `bind:value`, optional `error` (shown with `SimpleError` above the options and wired to the inputs).
   - `SimpleTextField`: a `label`, an optional hint, `SimpleError` when there is an error, and a native `input` at least `min-h-16`, with `aria-invalid` and `aria-describedby` naming the hint and the error. Passes other input attributes through (`inputmode`, `autocomplete`, `type`). `bind:value`, and a bindable `ref` so a form can move focus to the first error.
   - `SimpleError`: a Lucide alert icon and the text, a thick left edge in `danger`, the `danger-wash` background, body-colored semibold text (never red text). Takes an `id`. No live role by default; a caller passes `role="alert"` when it needs one.
   - `SimpleNotice`: a block with a thick left rule in the text color, optional title, then children. Not a button, no full outline (in the prototype only tappable things have one).
   - `SimpleDone`: a large check icon in `confirmed`, the h1 (through `SimplePage`), the text, then an `actions` snippet. The layout's "Back to Home" is already at the top, so `actions` is for the next step only.
   Component tests for each: the button is at least 64px high and its accessible name is its visible label, in both variants, as a link and as a button; choices are a radio group named by the legend, arrow keys move between them, and the value binds; the text field's error is in its description and sets `aria-invalid`; the done page's h1 takes focus.
5. **Simple layout.** `SimpleShell` in `app/src/lib/ui/app-shell/`: the skip link (extract the one in `app-shell.svelte` into `skip-link.svelte` and use it in both, rather than copying its focus code), a header with the OPEN mark and wordmark (reuse `wordmark.svelte`) as a link to Home and a line under it, then `main#main` in the same one column as `AppShell` (`max-w-2xl` plus the gutter), then, on every page but Home, a `SimpleButton` "Back to Home" with the house icon to `/`, then the page, then `SiteFooter` with `bare`. No tab bar, side nav, bell, account menu or theme toggle. Props: `pathname`, `children`. Test: no `nav` with the tab bar or side nav and no bell, the mark links to Home, "Back to Home" on `/settings` and `/simple-view` and not on `/`, the footer's source link is there.
6. **Root layout.** In `+layout.svelte`, draw `SimpleShell` when `simpleView.active && !isBarePath(page.url.pathname)`, otherwise `AppShell` as now. Put the shell's children (the agreements notice, the queue notice and the keyed page) in one snippet so both shells get the same content. Everything else in the layout stays. Test (`root-layout-simple-view.svelte.test.ts`, with the flag module mocked to offered): with `simple-view` = `on` in storage before the module loads, the first render has the Simple shell and never the tab bar; a bare page (sign in) keeps the bare standard shell; not offered, the stored `on` changes nothing. Follow the other `root-layout-*.svelte.test.ts` files for the setup.
7. **Display section.** `SimpleViewSetting` in `features/simple-view/`: nothing when `simpleViewOffered` is false. Otherwise a `Section` "Display" with one row: title "Simple view", description "Bigger text and buttons, fewer choices on each screen.", and the `Switch` from `src/lib/ui/switch/` named by the title and described by the description (follow the push switch row in `features/notifications` for the row's markup). On: `turnOn()`. Off: `turnOff()`. With `offNote`, a status line above the row (`role="status"`, a check icon, "Simple view is off. You can turn it on again here."), and on mount focus moves to the switch. The note clears when the section unmounts. Put it first in Settings, before Account, so the note shows at the top. Tests: hidden when not offered; Space on the focused switch turns it on and goes to `/simple-view`; off shows the note and keeps focus on the switch.
8. **"Simple view is on" page.** `src/routes/simple-view/`: `+page.ts` redirects to Settings when `simpleView.active` is false (with the flag off, the page never shows). `+page.svelte` is a `SimplePage` titled "Simple view is on" (tab title "Simple view is on · OPEN Pickleball") with: "Text and buttons are bigger, and there are fewer choices on each screen." and "To go back, choose Use the standard view at the bottom of Home. Nothing you saved changes." (the prototype's text; #759 adds that button to Home). Add `simpleViewOn` to the routes and the title to `routes.test.ts`. Make sure the guard sends a signed-out visitor to Sign in as it does for other app pages.
9. **End to end.** `e2e/simple-view.spec.ts` (import `test` and `expect` from `./fixtures`, sign in with the helpers the other specs use): open Settings, Tab to the switch and press Space, land on "Simple view is on" with the h1 focused, no tab bar and no bell, and "Back to Home" there; reload and still see the Simple layout; open `/settings` (the switch shows on), tap the switch, see the note and the standard tab bar again; reload and stay standard. Follow "Tests on a busy machine": no raised timeouts, no retries.
10. **Docs.** The `app/AGENTS.md` bullet. Tick the #758 step in `plans/simple-view/plan.md`. Record any departure from this plan here in the same commit.
11. **Gate.** In `app/`: `pnpm api:gen` with no diff in `src/lib/api/generated`, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build` then `pnpm check:build` (an `off` build), `pnpm e2e` (`E2E_PORT` set to a free port), `pnpm e2e:pwa` (`E2E_PWA_PORT` set to a free port, not at the same time as `pnpm e2e`). Node 26 first on PATH: `/home/bradstricherz/.nvm/versions/node/v26.13.1/bin`.
12. **Live drive** (High): `pnpm dev` with `PUBLIC_API_MOCK=all` on a free port. Drive: on with the keyboard, reload, a standard page (Insights) in the Simple layout with "Back to Home", Back to Home, off by tap, both themes, 320px and desktop width, and 200% text (Chrome's font size setting, or `html { font-size: 200% }`), checking nothing is cut off or scrolls sideways. Failure and edge paths: storage blocked (the view still changes for the visit), a stored `on` in an `off` build (`pnpm build` then preview: no Simple layout, no Display section, `/simple-view` goes to Settings), and a bare page (Sign in) with Simple view on. Screenshots with made-up data only. Stop only the processes you started.

## Risks

- **The root layout swap** is the riskiest step: every page passes through it. A mistake can drop the agreements notice, the queue notice or the page key for one shell. Keep one snippet for the content and the existing root layout tests green.
- **Mock builds now show the Display section** in Settings. Existing e2e and component tests of Settings may count sections or rows. Fix such tests only where they assert something about Settings the change rightly alters, and say which in the commit.
- **Focus.** The h1 focus on mount must not fight the agreements notice's focus (`focusOnHold`) or the skip link. Focus only when nothing in the page has focus.
- **The flag expression** must fold to `false` in an `off` build, or a player could reach Simple view by setting the storage name by hand. Check the built bundle in the live drive.
- **The button `large` size** must not change the existing sizes. Existing button tests stay green.
- What this does not do: the Simple Home and the other Simple pages (#759 to #763), the "Use the standard view" button on Home (#759), the Account menu item, the note on Home and showing the switch to players (#764), keeping other open tabs in step, a Simple version of the account pages.

## Proof

- Criterion 1: the file exists and opens (live drive); the plan text.
- Criterion 2: `flag.test.ts`; the root layout test with the flag not offered; the `off` build check in the live drive.
- Criteria 3 to 5: `simple-view-setting.svelte.test.ts`, the store tests, `e2e/simple-view.spec.ts`.
- Criterion 6: `simple-shell.svelte.test.ts`, `root-layout-simple-view.svelte.test.ts`, e2e.
- Criterion 7: the parts' component tests; 200% text in the live drive.
- Criterion 8: the store's reload test, the root layout's first-render test, the e2e reload.
- Criterion 9: the store tests; the comment link on #778 in the PR.
- Criterion 10: the gate output.

A live drive must show: the switch toggled by keyboard and by tap, the "Simple view is on" page with focus on its h1, the Simple layout surviving a reload, a standard page under "Back to Home", the off note, and no Simple view in an `off` build.

Measured on `origin/main` (5813f0aa) for the "phrase absent" tests: `grep -rn "Display\|simple-view\|Simple view" app/src --include=*.svelte --include=*.ts` finds no Settings section, route or storage name of that name (only "Display Name" in generated API types and "Display only" in comments). So "no Display section when not offered" holds on main today.

## Departures

Recorded while building it.

- **The off note clears when the player leaves Settings** (`beforeNavigate`), not when the Display section unmounts (step 7). Leaving is what ends the visit the note is for. (The e2e test first found the note lost when the layout swap mounted Settings again; the swap no longer does that, see below.)
- **Every test gets `$app/env/public` from one setup file**, `src/test-env.ts`, named in both test projects' `setupFiles` in `vite.config.ts`: the values of a build players get (mocks off). A browser test page has no SvelteKit dev globals for the module, and a node test would otherwise take the developer's own `app/.env` or shell. `flag.ts` reads the mode as planned, with the rule in `offered(released, mocks)`.
- **`twMerge` in `src/lib/ui/utils.ts` knows the `text-simple` size**, and `buttonVariants` merges with it. Without that, the merge read `text-simple` as a color and dropped the filled button's text color.
- **The guard covers `/simple-view`** (`src/lib/features/auth/guard.ts`, `guard-simple-view.test.ts`), so a signed-out visitor goes to Sign in and back. The page's load waits for the layout's guard (`await parent()`) before it sends the player to Settings.
- **The radios carry no `aria-invalid`**: the radio role does not support it. Each option is described by the error instead. The text field still sets it.
- **The page wrapper's h1 takes focus only when nothing else has focus** (the body), so it never takes focus from the agreements notice or a part of the page. A client navigation blurs the last page's focus first, so turning the switch on lands on the h1.
- **The text field uses the app's global focus ring**, not its own border, as `src/routes/focus-ring.test.ts` asks.
- **No `SimpleShell` (steps 5 and 6).** The Simple layout is a `simple` mode of `AppShell`: only the header, the navs and the Back to Home button change around one `main` and one `{@render children()}`. Two shells in two branches mounted the page and the agreements notice again on every swap, so a hold already showing took focus from the switch. `root-layout-simple-view-swap.svelte.test.ts` checks the page, the notice and the focus stay.
- **The large parts break a word only when it alone is wider than the part**, so 200% text on a 320px phone never scrolls sideways and never reads "Hom / e". The page, the text field and the notice keep `wrap-anywhere`, as the prototype's `.sv` root does. A large button, a choice's option and an error use `wrap-break-word` and `flex-wrap`, and their label is `grow basis-0 max-w-full`: at least its longest word wide, so it moves under the icon or radio before a word breaks. Their side padding is a new `--spacing-simple-inline` token, `min(1.25rem, 20px)` like the prototype's page padding (named in `twMerge`'s spacing, so a later padding replaces it), so "standard" in "Use the standard view" fits on one line. `simple-words.svelte.test.ts` checks each word of "Back to Home", "Use the standard view" and "Doubles" draws on one line. A choices legend sizes to its words, so it keeps `wrap-anywhere`: a legend word wider than the phone breaks instead of scrolling the page (`simple-legend.svelte.test.ts`). These tests set the app's body font (`font-body`, as `app.html` does) and wait for `document.fonts.ready`, so they measure Instrument Sans, not the fallback.
- **The error page leaves out its own "Back to home" in the Simple layout** (`+error.svelte`, `NotFound`'s new `homeLink` prop), where the layout's "Back to Home" already shows. It keeps it on Home and on bare pages, which show no layout button.
- **Sign out shows at every width on Settings in Simple view**, which has no side nav to hold it from 1024px.
- **`UseStandardView`** (`features/simple-view/`), the large "Use the standard view" button, is on the "Simple view is on" page now, so a mock build has a Simple way back before #759. The page says "To go back, choose Use the standard view. Nothing you saved changes."
- **`simpleView.turnOn()` does nothing where Simple view is not offered**, so nothing stores the choice in a build players get before the release.
- **The text field takes the caller's attributes first**, then its own id and wiring, with the caller's class merged and a caller's `aria-describedby` added after the hint and the error.
