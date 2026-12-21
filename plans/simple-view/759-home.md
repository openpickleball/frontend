# Plan: Build the Simple view Home (issue #759)

Risk tier: Medium. New stateful UI behind the release flag, across several files (a page that reads the player's code, ratings, the Needs you list and the kept record draft), with no auth, data or API change.

Domain skills:
- `frontend-design`, `impeccable`: not applicable, because the design is fixed by the prototype's Option A (`design/simple-view.html`) and the large parts from #758.
- `chrome-devtools-mcp:a11y-debugging`: invoke for the live drive (focus on the h1, names of the buttons, 200% text at 320px).
- `context7-plugin:docs`: invoke only if a Svelte 5 or SvelteKit API is in doubt.
- `humanizer`: not applicable: the copy is the issue's own words plus the app's existing sentences.
- Django, Celery, allauth, Ninja, React, Expo skills: not applicable, this is the SvelteKit app.

Plan approval: the maintainer asked for these runs to go ahead without a stop (backlog run, 2026-12-20).

## Acceptance criteria

1. While `simpleView.active` is true, `/` shows the Simple Home. Otherwise `/` is the standard Home, unchanged. `SIMPLE_VIEW_RELEASED` stays `false`.
2. Top to bottom: the h1 "Hello, {first name}"; the waiting notice (criterion 3) when there is one; the ratings (criterion 5); three buttons, "Record a match" (or "Finish the match you started"), "Find a player", "Get help"; then "Insights, charts and organizer tools are in the standard view." and the `UseStandardView` button. The first name is `myCode.firstName`, else `myCode.displayName`, else the h1 is "Hello".
3. When the Needs you list (`needsYou`, the list the bell and the "Needs you" filter read) is ready and has matches, a notice comes right after the h1: "1 match is waiting for you to check." or "{n} matches are waiting for you to check.", with a "Check the score" button that opens the oldest one, `/matches/{code}` (`needsYou.matches[0]`, which #760 renders as Check a score). The count is `needsYou.count`, so it agrees with the bell. The wording is true for a held match that needs a vouch. No notice while the list loads, after it fails, or when it is empty.
4. Exactly one button on Home is filled: "Check the score" when the notice shows, otherwise "Record a match".
5. Ratings come from `fetchRatings(myCode.code)` through `MyRatings`, as the backend sends them:
   - One `SimpleNotice` titled "Demonstration", with the app's Demonstration sentence ("These numbers are for trying things out while the rating method is being built."), only when the backend marks the ratings as a demonstration and there is at least one rating. Never more than one.
   - Doubles always shows: "Your doubles rating", the value (`formatRating`), the `ReliabilityMeter` with the backend's level (its level word), and one plain sentence for that level, from the app's reliability wording (#576): New "Only a few matches so far.", Building "More matches, still settling.", Reliable "Settled, with enough matches from a tournament, a league or verified recreational play."
   - With a singles rating but no doubles rating: "You have no doubles rating yet." in the Doubles place.
   - Singles shows only when the player has a singles rating, laid out like Doubles.
   - With no rating at all: only the existing sentence "You don't have a rating yet. Ratings come from your matches that count."
   - Loading: the existing `LoadingState` line ("Loading your ratings…"). Failure (offline included): "We can't load your ratings right now. Check your connection and try again." A 404 (`null`) reads as no rating at all.
   - No number of ours, no threshold, nothing called an OPEN rating.
6. "Record a match" opens `/record` and reads "Finish the match you started" when a draft is kept for the player's code (the record form's own `sessionStorage` draft, read through a new `hasKeptDraft(own)` in `features/record-match`, which counts a stored draft that `isBlank` does not call blank). "Find a player" opens `/players`. "Get help" opens an email to the player help address (`HELP_LINKS`' "Player help" `href` from `src/lib/ui/help.ts`) until #763 builds its page; #763 is told by comment.
7. Offline and failures: while the player's code cannot be read, the page shows a Simple error, "We can't reach the server, so we can't load your Home. Check your connection and try again.", with a large "Try again" button (the `OwnCodeGate` `error` snippet), and `UseStandardView` below it. Once the code is known, a failed ratings read or Needs you read leaves the buttons and the way back working (criterion 5's failure line; no waiting notice). Every other gate state (details to confirm, details needed, two-factor, agreements, refused, unverified, signed out) shows the gate's own standard content, inside the Simple layout, with `UseStandardView` below it, because the Simple layout has no nav or account menu and Home has no Back to Home. Not while the code loads.
8. Tests cover: a player with doubles and singles ratings; doubles only (no singles row); no rating yet; a 404; ratings failing; nothing waiting; one waiting; several waiting (count and the oldest code in the link); the Needs you read failing; the draft label; the one filled button; the first name fallbacks; the code read failing offline with Try again; the standard Home when Simple view is off or not offered. One e2e test on the mock build turns Simple view on with `page.addInitScript`, checks Home's parts, follows a button, and goes back to the standard view.
9. No edit to `site/public/privacy` or `site/public/terms`, and no new storage name (the draft key already exists).
10. Docs: `plans/simple-view/plan.md` ticks #759; `app/AGENTS.md`'s Simple view and Home bullets name the Simple Home.

## Files that change

- `app/src/lib/features/simple-view/simple-home.svelte` (new): the Simple Home, built from `SimplePage`, `SimpleNotice`, `SimpleButton`, `SimpleError` and `UseStandardView`. Inside `OwnCodeGate` (from `features/players`), so every gate state is the one the standard Home has.
- `app/src/lib/features/simple-view/simple-home.ts` (new): pure helpers, `greeting(firstName, displayName)` and `waitingText(count)`, with a node test.
- `app/src/lib/features/simple-view/index.ts`: export `SimpleHome`, and a line in its doc comment.
- `app/src/routes/+page.svelte`: `{#if simpleView.active}<SimpleHome />{:else}...the standard Home as it is...{/if}`. The script's `keepScroll('home', ...)` must still behave in Simple view (check what it does when `rendered` never turns true; if it waits or restores a stale position, move the standard Home into its own component under the route or guard it, and record which).
- `app/src/lib/features/players/ratings.ts`: `LEVEL_MEANINGS: Record<ReliabilityLevel, string>`, the three sentences of criterion 5, exported through `features/players/index.ts`. `RATING_TERMS.reliability.text` keeps its words exactly; a test checks that it holds each meaning (first letter lowered after "New: ", "Building: ", "Reliable: "), so the two cannot drift.
- `app/src/lib/ui/demonstration-badge/`: export the sentence as `DEMONSTRATION_TEXT` from its `index.ts`, used as the badge's default, so Home and the badge say the same.
- `app/src/lib/features/record-match/draft.ts` and `index.ts`: `hasKeptDraft(own, store = createDraftStore(), today = todayLocal())`, true when `store.read(own)` is a draft and `!isBlank(draft, today)`. Never throws.
- Tests (new): `simple-home.test.ts` (node), `simple-home*.svelte.test.ts` (browser, flag mocked as the plan says, fetchers stubbed or the msw mocks), a `hasKeptDraft` test in `draft.test.ts`, the `LEVEL_MEANINGS` test next to the ratings tests, a route test that `/` renders the standard Home when not active and the Simple Home when active, and `app/e2e/simple-home.spec.ts`.
- `plans/simple-view/plan.md`, `app/AGENTS.md`: criterion 10.

## Order of work

1. Red tests for the helpers (`greeting`, `waitingText`, `hasKeptDraft`, `LEVEL_MEANINGS` against `RATING_TERMS`, `DEMONSTRATION_TEXT`), then the helpers.
2. Red component tests for `SimpleHome`, one state at a time (criteria 2 to 7), then the component.
3. The route switch in `+page.svelte`, with its test, and the `keepScroll` check.
4. The e2e test on the mock build.
5. Docs (criterion 10).
6. Full gate, then the live drive.

## Risks

- `keepScroll('home')` in the route script may wait for the standard Home's `rendered` signal. In Simple view that never comes. Riskiest step: check before wiring, and keep the standard Home's behavior byte for byte.
- The Needs you count and the filled button change once the list arrives, so the filled button can move from "Record a match" to "Check the score" after the first paint. Acceptable: the notice is new information. Tests must wait for it, not race it.
- `ReliabilityMeter` is `text-sm`. In Simple text it may look small; pass a class (`text-simple` is known to `tailwind-merge`) rather than building a new meter.
- A `mailto:` link on a `SimpleButton`: ESLint's resolve rule may object. Use the pattern Settings uses for its help rows.
- Tests on a busy machine (`app/AGENTS.md`): import heavy modules at the top of the file, and wait with `expect.element`, never with timers.
- Not done here: Check a score (#760), Record a match (#761), Find a player (#762), Get help (#763), the release (#764).

## Proof

- Simple Home's own scroll position: `routes/home-simple-view-scroll-own.svelte.test.ts` failed 4 of 4 without the fix. Its `afterEach` was then changed to unmount first (`await cleanup()`, commit edbcfccf, no assertion changed), because it reset the stores while the last page was mounted and the late code read landed in the next test. The maintainer approved that edit to the locked test (option A, on the #759 issue comment).
- Criteria 1 and 8: the route test (both branches) and the component tests.
- Criteria 2 to 7: the component tests, one per state listed in criterion 8, asserting the text, the order, the hrefs and which one button is filled (`variant` shows as the `default` Button classes or a `data-variant`; the implementer picks a stable hook).
- Criterion 5's wording: the `LEVEL_MEANINGS` test against `RATING_TERMS`.
- Criterion 9: `git diff --stat origin/main` shows nothing under `site/`.
- Live drive (mock dev server, Simple view on): Home with ratings and one waiting match, then several; the Check the score link; Record a match, then back, after typing a player into the form (the label changes); Find a player; Use the standard view; offline (DevTools offline, reload) shows the Simple error with Try again; 320px at 200% text in both themes, nothing scrolls sideways.
- Measured on the default branch: no test here asserts that two inputs behave alike or that a phrase is absent from existing output, except that the standard Home stays as it is, which the existing Home tests already cover.

## Departures

Recorded while building it.

- **New test files instead of additions to existing ones.** The `hasKeptDraft` test is `features/record-match/has-kept-draft.test.ts`, not a block in `draft.test.ts`, and the `LEVEL_MEANINGS` test is `features/players/level-meanings.test.ts`, so no existing test file changes.
- **`DEMONSTRATION_TEXT` lives in `ui/demonstration-badge/text.ts`**, exported from its `index.ts`, so a node test reads it without loading the badge component.
- **The route test is two files.** `home-simple-view.svelte.test.ts` checks Simple view on and off, and `home-simple-view-not-offered.svelte.test.ts` mocks the flag as not offered with `on` stored, because the flag module is mocked once per file.
- **Home reads the view once, when it mounts, and each view keeps its own scroll position** (found in review). `turnOff()` clears the choice before the app leaves `/`, so a branch on `simpleView.active` mounted the standard Home for the length of the navigation and started its reads. Now `+page.svelte` branches on `const simple = simpleView.active`. The view can't change while `/` is mounted: turning it off from Home goes to Settings, and turning it on always opens another page (`turnOn()` goes to the "Simple view is on" page). `keepScroll` takes an optional `keep()`: while it is false nothing is captured, and a restored entry aims at the top, which scrolls only once `ready()` is true. Home registers two: `simple-home` (`keep` = `simple`, ready once `SimpleHome`'s bindable `ready` is true: the code is known, the ratings read has settled and the Needs you list is read or failed) and `home` (`keep` = `!simple`, ready once the standard Home's recent matches render). Simple Home's ratings and waiting notice arrive after the first paint, so the browser's own restore landed in the wrong place; now it scrolls back to its own position once it has its full height. An entry the other view left holds `null` for a view's id, so that view opens at the top. Neither ready signal turns true in the other view, so neither id moves the other. `simple-home` is registered first, so `home` stays the last registration. Tests: `routes/home-simple-view-turn-off.svelte.test.ts` (the view stays while Home leaves, and Simple Home captures nothing for `home`), `routes/home-simple-view-scroll.svelte.test.ts` (the `home` registration never moves Simple Home; written before Simple Home kept its own position, so its header describes only that registration), `routes/home-simple-view-scroll-own.svelte.test.ts` (Simple Home's own position, and the top for an entry the standard Home left), `features/matches/keep-scroll-views.svelte.test.ts` (`keep()` on its own).
- **Only breakdown ratings** (no Singles or Doubles) read as "You have no doubles rating yet." with no Demonstration notice, as the ratings card shows its empty Doubles tile with no badge then. "You don't have a rating yet." is for no rating at all.
- **The gate's loading and signed-out lines** say "Loading your Home…" and "Sign in to see your Home.", and the code read's Simple error sits under an h1 "Hello", so the page always has a title.
- **Use the standard view in every gate state** (found in review, criterion 7 widened). Without it a player stopped at two-factor, the agreements, their details, a refusal or an unverified email had no way out of Simple view. Test: `features/simple-view/simple-home-gate.svelte.test.ts`.
