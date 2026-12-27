# Plan: Check Simple view for accessibility and turn it on (issue #764)

The Account menu item this plan added was removed later (#988, `plans/simple-view/988-account-menu-item.md`).

Risk tier: High. Stateful UI and focus behavior a unit test can only partly cover, existing behavior changed in shared parts (the app shell's Simple header and footer, `ReliabilityMeter`, Settings rows, match tags), new end-to-end tests, and well over a few files. No auth or API change. One new storage name (`simple-view-note`, criterion 16), whose policy wording goes to frontend#778.

Approval: the maintainer asked for this run to go ahead without a pause, which stands in for the plan approval.

Domain skills:
- `superpowers:test-driven-development`: invoke. Each fix starts with a failing test.
- `chrome-devtools-mcp:a11y-debugging`: invoke in the live drive (focus, live regions, contrast, 200% text at 320px).
- `context7-plugin:docs`: invoke only for a Playwright or axe API this repo does not use yet (for example running the single axe rule `color-contrast-enhanced`).
- `frontend-design:frontend-design`, `impeccable:impeccable`: not applicable. The design is fixed by Option A and the large parts.
- `humanizer`: not applicable as a skill run. Player text follows `app/AGENTS.md`.
- React, Expo, Django, allauth, Celery, ninja, FastAPI, Brevo, Sentry, DigitalOcean, Claude API: not applicable. SvelteKit only.

Read before you start: `AGENTS.md`, `app/AGENTS.md` (all of it, above all "Tests on a busy machine", "Reuse before you build", "Layout" and its Simple view bullet), `CONTRIBUTING.md`, `CLAUDE.md` (Attribution, Git exception), `plans/simple-view/plan.md`, and issue #764 with every comment. The backend's `CLAUDE.md` does not govern this repository.

## What this pull request does

The accessibility check of every Simple page, the fixes it found, the end-to-end tests of every task (Record a match included, since #761 merged while this pull request was open), and, by the maintainer's decision on 2026-12-21 ("turn them on now"), the release pieces: the Settings switch for every player, a "Simple view" item in the Account menu, the note on the standard Home, and `SIMPLE_VIEW_RELEASED` set to `true`. It closes #764, except the Privacy Policy row for the new storage name, which goes to frontend#778 by the weekly policy rule.

Simple view reaches players with the next frontend release. That release waits for the backend release that serves `separate_from` in production, which the Simple record form's same-teams question sends. The Simple record form's accessibility check is `e2e/simple-record-match.spec.ts` (#761): every step at 320, 390 and 1280px with 200% text, for AA and 7:1, in both themes.

### The release pieces (criteria 13 to 18)

13. `SIMPLE_VIEW_RELEASED` is `true`, and `flag.test.ts` pins it at `true` (and that `simpleViewOffered` is `true` in the tests, which run with the mocks off). Tests that need Simple view not offered mock the flag module (`SIMPLE_VIEW_RELEASED: false, simpleViewOffered: false`). The Settings Display section, with its switch, then shows to every player with no other change.
14. The Account menu has a "Simple view" item, in the phone sheet (`account-tab.svelte`) and the side nav's dropdown (`account-menu.svelte`), right after Settings, in the same order in both: Settings, Simple view, Send feedback, the separator, Sign out. A Lucide icon like the other items. Choosing it calls `simpleView.turnOn()`, which opens "Simple view is on". It shows only where `simpleViewOffered` is true (always, once released). Simple view has no Account menu, so it never shows inside Simple view.
15. The standard Home (`/`, the player's own Home only, never `/players/[code]` or the preview) starts with a note, a callout above the profile: title "Want bigger text and buttons?", the sentence "Simple view has bigger text, bigger buttons and fewer choices. You can go back to this view at any time.", then a filled "Turn on Simple view" button and an outline "No thanks" button. "Turn on Simple view" calls `simpleView.turnOn()`. "No thanks" hides the note and moves focus to the Home h1 (or `main` if Home has none focusable), and the note does not come back on this device.
16. The note's choice is kept on the device in `localStorage` as `simple-view-note` = `dismissed`. `simpleView.turnOn()` writes it too, wherever Simple view is turned on (Settings, the Account menu, the note), so once Simple view has been turned on the note never comes back, even after it is turned off. Like `simple-view`, it survives a sign out and an account switch. With blocked storage, "No thanks" hides the note until the page is opened again, and nothing throws. The note shows only where Simple view is offered and not on, and never while a page-level loading or error state shows. Code reads the note's state through `simpleView` (or a small store beside it in `features/simple-view/`), never `localStorage` directly from the route.
17. No edit under `site/`. The storage name and its wording for the Privacy Policy's "Cookies and browser storage" section are posted on frontend#778, and the pull request says so.
18. Tests: unit tests for the note's storage (dismiss, turn on writes it, blocked storage), component tests for the note (both buttons, focus after "No thanks", hidden once dismissed or after turning on, hidden on another player's page and the preview), for both Account menu items (present, order, turning on), and e2e: the note turns Simple view on; "No thanks" keeps it away after a reload; turning Simple view on from the Account menu on a phone (the Account tab sheet) and on a desktop width (the side nav menu); the note does not come back after Simple view is turned off. The a11y loop checks standard Home with the note in both themes.

## The measurement (origin/main at 8c396c21)

A mock dev server, signed in as player@example.com, Simple view on, axe-core 4.14 in headless Chromium, both themes, 320, 390 and 1280 wide, at 100% and 200% root text. Scripts: the scratch `audit/` folder of this run (not committed).

- axe WCAG 2.0 and 2.1 A and AA: no violations on any Simple page or standard page measured, in either theme.
- 7:1 text (`color-contrast-enhanced`): on Simple pages only the site footer's paragraph fails (`text-faint`: 5.14 light, 6.08 dark). Every Simple page's own text passes, the level sentence in `text-muted` included (8.09 light, 11.18 dark).
- 3:1 for parts that carry meaning: every border, the switch, the focus ring and the filled ring parts pass. The empty parts of `ReliabilityMeter`'s ring (`stroke-line`) fail: 1.37 light, 1.93 dark.
- Sideways scroll: every Simple page is 0 at every width and size. Standard pages in the Simple layout at 320px with 200% text: Settings 16 (the `#device-push` row, and the Simple view row runs 6px past its own row), the held match page 15 (the "Needs your vouch" tag), Insights 81 (the format picker), Notifications 102, Profile details 17, Record 204.
- Focus on arrival: the h1 on every Simple page, except a Simple player page for an unknown code (`NotFound` in `simple-player-view.svelte`), where focus stays on the body.
- Fast on-then-off on Settings (comment 1 on #764): confirmed, focus ends on the body.
- Simple Home's waiting notice has no live role and can appear after the h1 took focus (seen 3s later with a slow Needs you read): a screen reader is not told.
- Two home links on a player's own not-found page (comment 2): not reproduced. #762 already passes `homeLink={false}`.
- Tap targets under 44px in the Simple layout's chrome: the header's OPEN link (24px high) and the footer's Terms, Privacy and Cookies links (20px high). Everything in `main` on Simple pages is 44px or more.
- `/help` is not in the a11y loop, and nothing runs axe on its failed copy state (comment 4).

## Acceptance criteria

1. The site footer in the Simple layout has text of at least 7:1 in both themes (its paragraph in `text-muted`, not `text-faint`), and its links are at least 44px high. The standard layout's footer does not change.
2. The Simple layout's header link (the OPEN mark) is at least 44px high. The standard top bar does not change.
3. `ReliabilityMeter` on Simple pages draws its empty ring parts at 3:1 or more against the page in both themes (a `stroke-faint` empty part, thinner than a filled part so the two differ in shape as well as color, through a prop that only Simple pages set: Simple Home, `SimplePlayerView`, `SimpleHelp`, and Find a player's results if they draw the meter). The standard pages' ring does not change.
4. Simple Home's waiting notice is read out when it appears: a `role="status"` region is in the page from the first render of Simple Home's content (empty until the Needs you list has a match) and holds the notice's sentence once it shows. The visible notice and its "Check the score" button stay as they are. Focus stays on the h1.
5. A Simple player page for an unknown code focuses its h1 "We couldn't find this page" on arrival (`NotFound`'s `headingId`, focused when it shows).
6. On Settings, turning the Simple view switch on and then off again before `/simple-view` has loaded leaves focus on the switch, with the off note showing, Simple view off and the address `/settings`.
7. At 320px with 200% root text, Settings and a held match's page (where Simple Home's "Check the score" can lead) scroll 0px sideways in the Simple layout, and no row there runs past its own box: the Simple view and device push rows wrap the switch under the label when they don't fit, and the match tags wrap or break inside the column. Nothing changes at 100% text at 320px.
8. `e2e/a11y.test.ts` checks every merged Simple page in both themes with the WCAG 2.1 A and AA tags, and separately with `color-contrast-enhanced` (7:1): Simple Home, the check a score page and its done ending, Find a player with results, another player's Simple page, `/help` with the failed copy shown (`navigator.clipboard.writeText` rejects), `/simple-view`, and Settings in the Simple layout (AA only, as a standard page). One test per page and theme, so each stays short. The Simple record form is checked the same way in `e2e/simple-record-match.spec.ts` (#761), so the loop points at it rather than repeating it.
9. An end-to-end test of the merged tasks in one Simple session: turn Simple view on with the Settings switch, Simple Home, check a score (confirm it), back to Home, find a player by name and open them, back to Home, Get help, then "Use the standard view", which lands on Settings with the switch off and focused. After #761 merged, the test also records a doubles match (between Find a player and Get help).
10. An end-to-end check that every merged Simple page scrolls 0px sideways at 320, 390 and 1280 wide with 200% root text. The record form's steps are in `e2e/simple-record-match.spec.ts`.
11. `app/AGENTS.md`'s Simple view bullet has the rule that a change to one of these tasks in the standard view (seeing your rating, checking a score, recording a match, finding a player, getting help) is checked in Simple view too. `plans/simple-view/plan.md` records the deferral and this pull request's decisions.
12. Nothing under `site/` changes. The one new storage name is the note's (criterion 16), with its policy wording on frontend#778. (Until the maintainer's decision of 2026-12-21 this criterion kept the flag off; criteria 13 to 18 replace that.)

## Files that change

- `app/src/lib/ui/app-shell/site-footer.svelte`: a `simple` prop. With it, the first paragraph is `text-muted` and each link is `inline-flex min-h-11 items-center` (the source code link included). Without it, nothing changes.
- `app/src/lib/ui/app-shell/app-shell.svelte`: pass `simple` to the footer; make the Simple header's `Wordmark` link at least 44px high (a prop on `Wordmark`, or a class it takes, whichever is less code).
- `app/src/lib/ui/app-shell/wordmark.svelte`: only if it needs the prop above.
- `app/src/lib/ui/reliability-meter/reliability-meter.svelte`: a prop (`strong`) that draws the empty parts with `stroke-faint` instead of `stroke-line`, and thinner (2 instead of 4). Its doc comment says why.
- `app/src/lib/features/simple-view/simple-home.svelte`, `simple-player-view.svelte`, `simple-help.svelte`, and Find a player's result row if it draws the meter: pass the prop.
- `app/src/lib/features/simple-view/simple-home.svelte`: the always-present `role="status"` region for the waiting notice (a `sr-only` copy of the sentence inside a region that is in the page from the start, or the region wrapping the place where the notice appears; prefer the one that keeps the visible notice out of a live region so the button is not read as part of the announcement). Done as the second (see Departures): a `role="status"` `div` that wraps the notice, out of the flow while empty (`empty:absolute`), so it adds no gap.
- `app/src/lib/features/simple-view/simple-player-view.svelte`: `NotFound` with a `headingId`, focused when the not-found state shows.
- `app/src/lib/features/simple-view/simple-view-setting.svelte`: an `afterNavigate` that moves focus to the switch while `simpleView.offNote` is set and the page is Settings (comment 1's first option). Keep the existing `onMount` and `turnOff` focus.
- `app/src/lib/features/simple-view/simple-view-setting.svelte` and `app/src/lib/features/notifications/components/device-push-setting.svelte`: the label and switch row may wrap (`flex-wrap`, with the label column `grow basis-48`, see Departures), so at 200% text on 320px the switch goes under the label. Check the switch's hit area (`after:-inset-x-1` in `src/lib/ui/switch/`) stays inside the row.
- `app/src/lib/features/matches/components/match-tags.svelte` (or the badge it uses): a tag wraps its text or breaks inside the column at 200% text on 320px.
- Tests, one per fix, next to their code (component tests named `*.svelte.test.ts`, narrow checks like `simple-player-narrow.svelte.test.ts` with a fixture at 320px and 200% text).
- `app/e2e/a11y.test.ts`: the Simple pages loop (criterion 8).
- New `app/e2e/simple-view-tasks.spec.ts` (criterion 9) and `app/e2e/simple-view-reflow.spec.ts` (criterion 10). Every spec imports `test` and `expect` from `./fixtures`.
- `app/AGENTS.md`, `plans/simple-view/plan.md`: criterion 11.

For the release pieces (criteria 13 to 18): `flag.ts`, `flag.test.ts`, `simple-view.svelte.ts` (the note's choice), a new note component in `features/simple-view/`, `routes/+page.svelte` (the standard Home), `app-shell/account-tab.svelte`, `app-shell/account-menu.svelte` and `nav.ts` (`AccountInfo.simpleView`), `routes/+layout.svelte` (which sets it), `features/players/player-profile.svelte` (a `lead` snippet, see Departures), their tests, the e2e specs, `app/AGENTS.md` and `plans/simple-view/plan.md`. Not changed: `site/`.

## Order of work

TDD. Each fix: a failing test first, committed alone (frozen through `.claude/fix-lock` as the brief says), then the fix. Commit each step signed off, imperative subject, no type prefix.

1. Footer and header in the Simple layout (criteria 1, 2).
2. The ring's empty parts on Simple pages (criterion 3).
3. The waiting notice's live region (criterion 4).
4. Focus on the Simple not-found page (criterion 5).
5. Focus after a fast on-then-off (criterion 6).
6. Settings rows and match tags at 200% text (criterion 7).
7. The a11y loop, the tasks spec, the reflow spec (criteria 8 to 10).
8. Docs (criterion 11).
9. Full gate, then the live drive.

## Risks

- **Live region noise.** A region that wraps the visible notice reads the button too, and one that is re-rendered may be read twice. Keep the region in the page from the start, and keep the notice in it through a read again of the Needs you list. As built, the region wraps the visible notice, so it reads the button too (see Departures).
- **The Settings `afterNavigate`.** It must not steal focus on an ordinary visit to Settings, or after leaving it: only while `offNote` is set, and only on Settings. The off note is cleared on `beforeNavigate`, so check the order of `beforeNavigate`, the redirect and `afterNavigate` in a test (a navigation that ends on Settings again).
- **Shared parts.** The footer, the wordmark and the meter are on every page. Each change is behind a prop only the Simple layout or Simple pages set; a test checks the standard version is unchanged.
- **Slow e2e.** The tasks spec walks six tasks. Follow "Tests on a busy machine": no raised timeouts, no retries, change mock state only through `window.__openMock.edit`.
- **A frozen test.** There is no `.claude/fix-lock` on `main`. If an existing test needs a change, prefer a fix that keeps it; otherwise stop and report it with the exact lines.

What I chose not to do: the standard pages that scroll sideways at 200% text but are not on a Simple task's path (Insights' format picker, Notifications, Profile details) and the Insights chart point's missing focus ring go to frontend#829. The standard Record page's sideways scroll no longer shows in Simple view, where `/record` opens the Simple form (#761). `text-faint` on standard pages (Settings descriptions, Notifications times) passes AA and is a standard page matter. The light theme's `confirmed`, `danger` and `warning` text tokens are under 7:1 but no Simple page shows text in them today; the a11y loop's 7:1 check will catch one that does.

## Proof

- Criteria 1 and 2: a component test of `AppShell` with and without `simple` (`app-shell-simple.svelte.test.ts` or a new file): the footer paragraph's color class and the links' and header link's height of at least 44px with `simple`, and the standard classes without it; plus the a11y loop's 7:1 check.
- Criterion 3: a component test of `ReliabilityMeter` with and without the prop, and a contrast check from the tokens in both themes in the style of `colors.test.ts`.
- Criterion 4: a component test of Simple Home: the status region is there and empty while Needs you is loading, and holds the sentence once it has a match; the h1 keeps focus.
- Criterion 5: a component test of `SimplePlayerView` for a not-found profile: the h1 is focused.
- Criterion 6: a component test of the setting with a navigation that ends on Settings again while the off note is set (the mocked `afterNavigate`), and the live drive with the route held back.
- Criterion 7: narrow component tests at 320px and 200% text for both Settings rows and the match tags.
- Criteria 8 to 10: the e2e specs, in `pnpm e2e`.
- Criteria 11 and 12: the diff; `git diff --stat origin/main` lists nothing under `site/`. `flag.ts` and `flag.test.ts` change only as criterion 13 says.
- Criteria 13 to 18: `simple-view.test.ts` (the note's storage), `simple-view-note.svelte.test.ts` and `simple-view-note-narrow.svelte.test.ts`, `player-profile-lead.svelte.test.ts`, `routes/home-simple-view-note.svelte.test.ts`, `account-menu-simple-view.svelte.test.ts`, `account-tab-simple-view.svelte.test.ts`, `routes/root-layout-simple-view-menu.svelte.test.ts`, `e2e/simple-view-release.spec.ts`, and the a11y loop's Home with the note.
- Live drive (High tier): the mock dev server on a free port, Simple view on, both themes, at 320px with 200% text and at 390px: Home with Needs you slowed (the status region is filled, focus stays on the h1), an unknown player code (focus on the h1), Settings fast on-then-off with the `/simple-view` route held back (focus on the switch), a held match and Settings with no sideways scroll, the footer and header links' heights, the ring on `/help`. Also the failure path: `/help` with a refused clipboard, and a Needs you read that fails.
- Measured on `origin/main`: see "The measurement" above. No planned test asserts that two inputs behave alike or that a phrase is absent from existing output, beyond "the standard version is unchanged", which each component test checks against the current classes.
- Criterion 10, the reflow spec's waits (review round 1): Settings is measured only once the device push switch and both Emails switches are drawn, and the a11y loop waits the same way. The spec also covers the check a score done ending, a Simple player page for an unknown code and Find a player with nobody found. With `device-push-setting.svelte` put back to `main`'s row for one local run (not committed), `E2E_PORT=4291 pnpm exec playwright test e2e/simple-view-reflow.spec.ts -g settings` failed as it should: `✘ /settings in Simple view scrolls 0px sideways at 200% text`, `Error: 320px wide`, `Expected: 0`, `Received: 16`. The page did not scroll with the Emails rows, but the live drive then found each Emails row 6px past Settings' column at 320px with 200% text (inside the gutter), so they wrap the same way (`email-settings-narrow.svelte.test.ts`).

## Departures

- **The waiting notice's live region wraps the visible notice** (criterion 4), not a `sr-only` copy of its sentence. A copy puts the sentence in the page twice, and the existing tests in `simple-home.svelte.test.ts` and `e2e/simple-home.spec.ts` find the notice by its exact text, so they would fail on two matches. The region is a `div` with `role="status"` that is always in the page, empty until the Needs you list has a match, and `empty:absolute` keeps it out of the grid while empty. When the notice is added, a screen reader reads its sentence and then "Check the score", which names the one thing to do. The visible notice and its button do not change.
- **Three Settings tests' mocks gain `afterNavigate`** (criterion 6). The fix registers an `afterNavigate` in `SimpleViewSetting`, and `simple-view-setting.svelte.test.ts`, `simple-view-setting-focus.svelte.test.ts` and `routes/settings/settings-simple-view.svelte.test.ts` mocked `$app/navigation` without it. Each mock adds `afterNavigate: vi.fn()` and nothing else (the run's coordinator decided this; their assertions do not change).
- **The frozen test's type import** (criterion 6). `simple-view-setting-redirect.svelte.test.ts` imported `AfterNavigate` from `@sveltejs/kit` on line 9, but Kit 3.5.2 declares it only in `$app/navigation`, so `pnpm check` failed on that line. The test is frozen, so the run asked the maintainer (frontend#764, 2026-12-21). He approved changing that one import to `$app/navigation` (option 1), with no change to any assertion, and the change is commit 78a16f6f.
- **The switch rows wrap below a 12rem label** (criterion 7). The Simple view, device push and Emails rows (the Emails rows from review round 1) are `flex-wrap`, with the label column `grow basis-48`, so the switch goes under the label once the label would be under 12rem beside it: at 200% text on a phone, never at 100% from 320px. The switch's widened touch area (`after:-inset-x-1`) still reaches 0.25rem past the row's edge, as on `main`; it stays inside the page's 20px gutter, so nothing scrolls, and the test checks that.
- **The waiting notice keeps the last read's match through a read again** (criterion 4, review round 1). `NeedsYouView` sets its status back to `loading` on every read, so a read again while Home is open (such as after the agreements are accepted) removed the notice and added it back inside the status region, and a screen reader read it again. Simple Home now keeps the match from the last ready read while the list loads, and drops it after a failed read. Deriving it from `status !== 'error' && count > 0` alone would also work in the app, since a read keeps its codes until it lands, but the existing test "shows nothing while the list loads or after it fails" mounts Home with a loading list that already holds a match, so the notice keeps the last ready value instead.
- **A strong ring's empty parts are thinner** (criterion 3, review round 1). `faint` reaches 3:1 against the page, but it is only 1.14:1 against the filled `warning` parts in the light theme (2.07:1 dark, and 1.35:1 against `confirmed` light), so a New or Building ring looked full in grayscale. With `strong`, the empty parts are drawn 2 wide instead of 4, on the same ring, so filled and empty differ in shape. The standard ring keeps one width.
- **The kept match goes when the list is emptied** (criterion 4, review round 2). `NeedsYouView.reset()` (a sign out, or an account change with Home still open) empties the list and sets it loading. Home kept the last read's match through that, so the notice said "0 matches are waiting" and linked to a match that may be another account's. While the list loads, Home now keeps the match only while the list still holds one (`count > 0`): a read again keeps its matches until it lands, and a reset does not (`simple-home-reset.svelte.test.ts`, whose `afterEach` unmounts Home before it clears the player's code, a change the maintainer approved).
- **The thin parts are 2 wide** (criterion 3, review round 2), not 1.5: at 1x a 1.5 stroke is antialiased into a lighter top row, under the solid `faint` color. 2 is still half of the filled width.
- **The Account menu item is an action on `AccountInfo`** (criterion 14). `lib/ui` code may not import a feature, so the shell cannot call `simpleView.turnOn()` itself. `AccountInfo` gains `simpleView?: () => void`, which the root layout sets only where `simpleViewOffered` is true; with it left out, neither menu has the item. The icon is Lucide's `a-large-small`.
- **`PlayerProfile` gains a `lead` snippet** (criteria 15 and 16). The note has to sit above the profile header and never show while the profile loads or fails, and only `PlayerProfile` knows that state: Home's `OwnCodeGate` only waits for the code. `lead` renders in the ready state only, after the preview note and before the header. Home passes the note in it, and the player route passes nothing, so neither another player's page nor the preview can show it.
- **The note has no icon, and its buttons are `sm` with `min-h-11`** (criterion 15). At 200% text in a 320px column, an icon column and the default button's padding left the buttons wider than the text column, so the page scrolled sideways (`simple-view-note-narrow.svelte.test.ts`). Without the icon and with the smaller padding, both buttons fit and wrap their labels, and each is at least 44px high. After No thanks, focus goes to `main`'s `h1`, or to `main` with a `tabindex` of -1 that goes on blur, as the agreements notice does. The note is a region named by its title (`role="region"`), not `Alert`'s default `role="status"`: it is an offer that appears with the profile on every visit to Home, so a live region would read it out each time (review of the release pieces, `simple-view-note-not-live.svelte.test.ts`).
