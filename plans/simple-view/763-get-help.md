# Plan: Get help in Simple view (issue #763)

Risk tier: Medium. A new route and page with interaction a unit test can only partly cover (the clipboard, which the browser may refuse), one existing button on Simple Home that changes its target, and more than a few files. No API, auth, storage or policy change.

Approval: the maintainer asked for this run to go ahead without a pause, which stands in for the plan approval.

Domain skills:
- `superpowers:test-driven-development`: invoke. Every step below starts with a failing test.
- `chrome-devtools-mcp:a11y-debugging`: invoke in the live drive (focus on the h1, the copy result read out, button names, headings, tap targets at 320px with 200% text).
- `context7-plugin:docs`: invoke only for a Svelte, SvelteKit, Vitest or Playwright API this repo does not use yet (for example Playwright's clipboard permissions). Expect at most that one.
- `frontend-design:frontend-design`, `impeccable:impeccable`: not applicable, the design is fixed by the chosen prototype (Option A, its `help` screen) and the large parts from #758.
- `humanizer`: not applicable as a skill run. Player text follows `app/AGENTS.md`, the issue's words and the app's existing wording.
- React, Expo, Django, allauth, Celery, ninja, FastAPI, Brevo, Sentry, DigitalOcean, Claude API: not applicable. SvelteKit only, no backend, email or hosting change.

Read before you start: `AGENTS.md`, `app/AGENTS.md` (all of it, and above all "Tests on a busy machine", "Reuse before you build", the reliability, Demonstration and Simple view bullets under "Layout"), `CONTRIBUTING.md`, `CLAUDE.md` (Attribution, Git exception), `plans/simple-view/plan.md` ("How the pieces fit", Decisions), `design/simple-view.html` (Option A only: `helpBody` and the `copy` action), and issue #763 with its comment. The backend's `CLAUDE.md` does not govern this repository.

## Acceptance criteria

1. With Simple view on (`simpleView.active`), `/help` shows the Simple page "Get help", built from `SimplePage`: the line "Write to the OPEN team at this email address:", then `HELP_EMAIL` (from `app/src/lib/ui/help.ts`) in large text, then two large buttons: a filled "Write an email to OPEN" link (mail icon) whose `href` is the "Player help" entry of `HELP_LINKS` (the help address with the player help subject line), and an outline "Copy the email address" button (copy icon). It is the only filled button on the page.
2. Pressing "Copy the email address" writes `HELP_EMAIL` to the clipboard (`navigator.clipboard.writeText`). When it works, the button's label becomes "Email address copied" with a check icon. When it fails for any reason (the promise rejects, or there is no `navigator.clipboard`), a `SimpleError` under the buttons says "We couldn't copy the address. Write it down instead." and the button keeps its label, so a second press tries again. A later success removes the error, and a later failure after a success puts the label back. Each result belongs to the press that made it: only the latest press's result shows, so an earlier press that settles last changes nothing, and the status region's content is new for each result (keyed on the press), so the same result twice is read again. The result is read out by a screen reader: one `role="status"` element is always in the page and holds "Email address copied." (visually hidden) after a success or the visible `SimpleError` after a failure, empty before the first press. Nothing times out or changes by itself.
3. Under the buttons, an h2 "Common questions", then three questions as h3s, each with a short answer:
   - "How do I go back to the standard view?": "Choose Use the standard view, here or at the bottom of Home. Nothing you saved changes. You can turn Simple view on again in Settings." then the shared `UseStandardView` button.
   - "Why does my rating say Demonstration?": "No OPEN rating is live yet. " followed by `DEMONSTRATION_TEXT` (from `#lib/ui/demonstration-badge`), word for word.
   - "What do New, Building and Reliable mean?": "They say how settled a rating is, and how much varied play it rests on." then one line per level, in the order New, Building, Reliable, each with its `ReliabilityMeter` (the ring and the word from `LEVEL_LABELS`) and the level's sentence from `LEVEL_MEANINGS`. This is the app's shipped reliability wording (#576), not the prototype's. The intro sentence is the first sentence of `RATING_TERMS.reliability.text`, and a test keeps them in step.
4. With Simple view not showing (not offered, or off), `/help` redirects to `/settings` (which has Help and about), after the root layout's guard, as `/simple-view` does. Nothing reads `SIMPLE_VIEW_RELEASED` directly, and it stays `false`.
5. Simple Home's "Get help" button opens `/help` (`resolve(ROUTES.help)`), no longer the email.
6. The tab title is "Get help · OPEN Pickleball". The page has the Simple layout's "Back to Home" (it is not a bare page and needs nothing for that).
7. No new cookie or storage name. `site/public/privacy` and `site/public/terms` are not edited. No text says "accurate", "accuracy", "trust" or "confidence" (`reliability-copy.test.ts`).
8. Tests cover all of the above: component tests for the page (the address, both buttons and the `href`, one filled button, a successful copy, a rejected copy, no clipboard at all, retry after a failure, the status region, the three answers with the reliability words taken from the constants), the route's load (redirect when not showing, opens when showing) and title, Simple Home's button pointing at `/help`, a layout check at 320px with 200% text, and an end-to-end test on the mocks that opens Get help from Simple Home, checks the mail link and copies the address with clipboard permission granted.

## Files that change

New:
- `app/src/lib/features/simple-view/simple-help.svelte`: the page body (`SimpleHelp`). Props: an optional `copyText?: (text: string) => Promise<void>` for tests, defaulting to `(text) => navigator.clipboard.writeText(text)` called inside the `try`, so a missing `navigator.clipboard` (a `TypeError`) counts as a failure. Local state: the last result, `copied: 'idle' | 'yes' | 'no'`, with the press it came from (review round 1: only the latest press's result shows). Imports: `HELP_EMAIL`, `HELP_LINKS` from `#lib/ui/help.js`; `SimpleButton`, `SimpleError`, `SimplePage` from `#lib/ui/simple/index.js`; `DEMONSTRATION_TEXT` from `#lib/ui/demonstration-badge/index.js`; `LEVEL_MEANINGS` from `#lib/features/players/index.js`; `ReliabilityMeter` from `#lib/ui/reliability-meter/index.js` (it draws the level's word itself, so `LEVEL_LABELS` is needed only in the test); `UseStandardView` from `./use-standard-view.svelte`; Lucide `mail`, `copy`, `check`. Headings: the h2 like `simple-find-player.svelte`'s (`text-2xl font-semibold`), the h3s `font-semibold`. Spacing only from the steps in `app/AGENTS.md` (`gap-8` between groups, `gap-4` between a heading and its answer or between buttons, `gap-2` in a tight group). The address is a `<p>` in `text-3xl font-semibold text-secondary` (wraps anywhere through `SimplePage`). The reliability lines reuse the shape of Simple Home's rating (`ReliabilityMeter` with `class="text-simple text-secondary"`, then the sentence in `text-muted`).
- `app/src/lib/features/simple-view/simple-help.ts` (only if the words need a home outside the component for tests): `LEVELS_INTRO`, `COPY_FAILED`, and the answer sentences. Plain constants.
- `app/src/routes/help/+page.ts`: the same load as `app/src/routes/simple-view/+page.ts` (await `parent()`, then `redirect(307, resolve(ROUTES.settings))` unless `simpleView.active`).
- `app/src/routes/help/+page.svelte`: `<svelte:head><title>Get help · OPEN Pickleball</title></svelte:head>` and `<SimpleHelp />`. No branch on the view: the load already keeps it Simple-only, so the rule about reading the view once does not arise.
- `app/src/routes/help/help-page.test.ts`: the load (redirect when not showing, opens when showing) and the title, like `simple-view-page.test.ts`.
- Component tests, split so each file stays short: `simple-help.svelte.test.ts` (address, buttons, `href`, one filled, the three answers, reliability from the constants, intro in step with `RATING_TERMS`), `simple-help-copy.svelte.test.ts` (success, rejection, no clipboard, retry, status region), and a narrow check at 320px with 200% text in the style of `simple-player-narrow.svelte.test.ts` (nothing wider than the column, every button at least 44px high).
- `app/e2e/simple-get-help.spec.ts`: sign in, `addInitScript` sets `simple-view` = `on`, open `/`, press "Get help", land on `/help` with the h1 focused, check the mail link's `href` (`mailto:` the help address with `subject=Player%20help`), grant `clipboard-read` and `clipboard-write` on the context, press Copy, see "Email address copied", read the clipboard back (`navigator.clipboard.readText()`) and get the address, run the axe check (`expectNoAxeViolations`), then "Back to Home" returns to `/`.

Changed:
- `app/src/lib/domain/routes.ts`: add `help: '/help'`, after `simpleViewOn`.
- `app/src/lib/features/auth/guard.ts`: add `ROUTES.help` to `GUARDED_BASES`, next to `ROUTES.simpleViewOn`, so a signed-out visitor goes to sign in and back (review round 1), with `guard-help.test.ts`.
- `app/src/lib/ui/reliability-meter/reliability-meter.svelte`: its doc comment names Get help's fixed legend as the one place a level is not the backend's (review round 1). `app/AGENTS.md`'s reliability bullet says the same.
- `app/src/lib/features/simple-view/simple-home.svelte`: the "Get help" button's `href` becomes `resolve(ROUTES.help)`; drop the `HELP_LINKS` import, the `helpHref` constant and the "Until Get help has its own page" comment line.
- `app/src/lib/features/simple-view/simple-home.svelte.test.ts`: the "Simple Home buttons" test expects `/help` for Get help (its title drops "the player help email"), as the comment on #763 asks. This is an intended change, not a frozen test.
- `app/e2e/simple-home.spec.ts`: the Get help link's `href` is `/help`, not `mailto:`.
- `app/src/routes/routes.test.ts`: add `'./help/+page.svelte': 'Get help'` to `expected` (each route lists its title there).
- `app/src/lib/features/simple-view/index.ts`: export `SimpleHelp`, with a line in the module comment.
- `app/src/lib/features/players/index.ts`: export `RATING_TERMS` only if a test outside `players` needs it and the boundaries rules refuse a deep import. Prefer a test that imports from the index.
- `app/src/lib/ui/help.ts`: the comment "There are no help pages yet." becomes "Simple view's Get help page (`/help`, frontend#763) shows the address; the standard view lists these emails in Settings."
- `plans/simple-view/plan.md`: tick #763, and add Decisions lines (a Simple-only `/help` that sends the standard view to Settings; the copy result and its failure text; the answers' wording from the app's constants).
- `app/AGENTS.md`: in the Simple view bullet, "Get help (the player help email until frontend#763)" becomes "Get help (`/help`, `SimpleHelp`, frontend#763: the address, Write an email and Copy, then three common questions; Simple-only, it sends the standard view to Settings)".

Not changed: `site/public/privacy/`, `site/public/terms/`, `SIMPLE_VIEW_RELEASED`, Settings' Help and about, and every standard page.

## Order of work

TDD: a failing test first for each step, then the code. Commit each step on its own, signed off, with an imperative subject and no type prefix.

1. **Route constant and the route.** `ROUTES.help`, `routes/help/+page.ts` and `+page.svelte` (with a placeholder `SimpleHelp` that renders `SimplePage title="Get help"`), `help-page.test.ts`, the `routes.test.ts` entry.
2. **The page content** (`simple-help.svelte`): the address and the two buttons, then the common questions. Tests in `simple-help.svelte.test.ts`.
3. **The copy result** with its status region. Tests in `simple-help-copy.svelte.test.ts`, with `copyText` stand-ins that resolve and reject, and one test that stubs `navigator.clipboard` as `undefined` with the default `copyText` (restore it after).
4. **Simple Home points at `/help`**, its component test and `e2e/simple-home.spec.ts`.
5. **Narrow check** at 320px with 200% text.
6. **End to end** (`e2e/simple-get-help.spec.ts`).
7. **Docs**: `help.ts` comment, `simple-view/index.ts`, `plans/simple-view/plan.md`, `app/AGENTS.md`.
8. Full gate.

## Risks

- **The clipboard in tests.** Browser-mode tests run in headless Chromium, where `navigator.clipboard.writeText` can reject without permission or focus. Component tests must use the `copyText` stand-in for success and failure, never the real clipboard, so they hold up on a busy machine. Only the e2e test uses the real one, with permissions granted on the context.
- **The status region.** A region added at the moment of the result is often not read. Keep the `role="status"` element in the page from the start and change only what is inside it.
- **Focus.** `SimplePage` focuses its h1 on mount. Pressing Copy keeps focus on the button (it is not removed or replaced): the label change happens inside the same button. Test that the button still has focus after a press.
- **`UseStandardView` on this page.** It calls `turnOff()`, which clears the choice before going to Settings. This route has no standard version, so nothing swaps; the load runs again only on a new navigation to `/help`. No branch on `simpleView.active` in the component.
- **Reliability wording drift.** Take the level words and sentences from `LEVEL_LABELS` and `LEVEL_MEANINGS`, never copies, and keep the intro in step with `RATING_TERMS.reliability.text` by a test.
- **A frozen test.** There is no `.claude/fix-lock` on `main`. The Simple Home test change is the one the comment on #763 asks for. If any other existing test needs a change, stop and report it.

What I chose not to do: the prototype's "What do you need help with?" picker (that is Option B); a help page for the standard view (Settings has Help and about, and the issue builds nothing the standard view has); a timer that puts the Copy label back; sending feedback from this page (Settings has Send feedback).

## Proof

- Criteria 1 and 3: `simple-help.svelte.test.ts`.
- Criterion 2: `simple-help-copy.svelte.test.ts`, `simple-help-copy-press.svelte.test.ts` (each press gets its own result, frozen in review round 1), and the e2e copy with the real clipboard.
- Criteria 4 and 6: `help-page.test.ts`, `guard-help.test.ts` (signed out goes to sign in, added in review round 1), `routes.test.ts`, and the e2e "Back to Home". `flag.test.ts` still pins the flag.
- Criterion 5: `simple-home.svelte.test.ts` and both e2e specs.
- Criterion 7: `reliability-copy.test.ts` (it scans app files that mention reliability), and `git diff --stat origin/main` lists nothing under `site/`.
- Live drive (Medium tier, the changed path): `PUBLIC_API_MOCK=all pnpm dev` on a free port, Simple view on, at 390px and at 320px with 200% text: Simple Home's Get help opens `/help` with the h1 focused; Write an email has the player help `mailto:`; Copy shows "Email address copied" (permission granted) and the error text when the clipboard refuses (deny the permission, or override `navigator.clipboard.writeText` to reject in the page); Use the standard view goes to Settings; opening `/help` with Simple view off lands on Settings. Record what each showed and where focus went.
- Measured on `origin/main`: no planned test asserts that two inputs behave alike or that a phrase is absent from existing output, so nothing needed measuring.
