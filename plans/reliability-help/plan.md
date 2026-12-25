# Explain reliability in the ratings popover

**Status:** active

Issue: frontend#576 (help text only). Branch `issue-576-explain-reliability`. The PR says "Refs #576", not "Closes": the next step from openpickleball/backend#567 stays in the issue.

Risk tier: Medium. Copy in a shared popover, a new read of the API (`GET /api/v1/status/ratings`) with a mock, a small change to the shared `InfoPopover`, and a new CI wording check. A unit test cannot show the popover's scroll and link on a phone, so it needs a live drive. Raised from Low for the interaction and the number of files.

Domain skills: superpowers:test-driven-development, invoke. context7 (Svelte 5, Bits UI), invoke only if the implementer needs an API it does not already see in the repo. frontend-design and impeccable, not applicable because the change reuses the existing popover and tokens and adds no visual design. Backend, Django and email skills, not applicable because nothing outside `app/` changes.

Approval: the wording is the rewritten body of #576. Brad approves it there before the PR merges. The PR is held until then.

## Goal

The "About these ratings" popover says what reliability measures, what raises and lowers it, that it is not skill, and links to the engine's formula at the engine version the API reports. It never says a reliability number or threshold, and never says "accurate", "accuracy", "trust" or "confidence". A CI check keeps those four words out of reliability copy.

## Acceptance criteria

1. The popover's reliability terms, in this order, before the external reliability term and the per-format terms:
   - **Reliability**: "How settled a rating is, and how much varied play it rests on. New: only a few matches so far. Building: more matches, still settling. Reliable: settled, with enough matches from a tournament, a league or verified recreational play."
   - **What raises reliability**: "It goes up with play. Matches from a tournament, a league or verified recreational play count more than self-reported matches. Playing with and against different people also helps."
   - **What lowers reliability**: "It goes down slowly during a break from play. The rules for players with only self-reported matches will tighten later, so their reliability may drop."
   - **What reliability is not**: "It is not a measure of skill and does not change the rating." followed by a link "See exactly how it is calculated".
2. The link goes to `https://github.com/openpickleball/engine/blob/v{engine_version}/docs/model.md#reliability`, where `engine_version` is what `GET /api/v1/status/ratings` (`status_ratings`) returned, never `main`. It opens in a new tab (`target="_blank" rel="noopener"`, visually hidden " (opens in a new tab)").
3. While that read is pending, when it fails, or when `engine_version` is not a plain version (a release of digits and dots, then optional segments of letters and digits, the first one joined on or each led by a dot or a hyphen, as in `1.1.0rc1`, `0.3.0.dev0` or `1.0.0-rc.1`, with no empty segment and no trailing dot or hyphen), the link is left out and the rest of the popover shows as before. The read happens at most once per page load (cached), and only when the popover has something to show (a rating in the list).
4. No reliability copy contains a reliability number or threshold. The external reliability term keeps its "0 to 100", which `app/AGENTS.md` allows for imported reliability.
5. A wording check runs in CI (as part of `pnpm test`) and fails when "accurate", "accuracy", "trust" (any word starting with it) or "confidence" (any word starting with "confiden") appears, case ignored, in: every `RATING_TERMS` text, every term `ratingTerms` returns, and every non-test `.ts` and `.svelte` file under `app/src/` that mentions "reliab" (case ignored), leaving out `src/lib/api/generated/`, `src/lib/api/schema/` and `src/lib/mocks/`. The check names the file and the word when it fails.
6. The mocks answer `status_ratings` with a made-up `engine_version` (`1.0.0`), so the dev app and e2e show the link.
7. Provisional and Demonstration labels do not change. The tiles, rows and chart do not change.

## Files that change

- `app/src/lib/features/players/ratings.ts`: `RATING_TERMS` gets the four reliability terms (keep `imported`), `ratingTerms(ratings, engineVersion?)` puts the link on "What reliability is not" when a version is given, and a pure `engineDocsUrl(version): string | null` builds the address or returns null for a version that is not plain.
- `app/src/lib/features/players/services.ts` (or the file that holds the feature's reads): `engineVersion()`, a cached read of `status_ratings` that resolves to the `engine_version` string or `null` on any failure. It takes `ApiOption` like the other reads.
- `app/src/lib/features/players/ratings-card.svelte`: reads the version when the list has a rating and passes it to `ratingTerms`.
- `app/src/lib/features/players/player-profile.svelte` and `player-profile.svelte.ts`: `PlayerProfileDeps.engineVersion`, passed to the card, so tests can give their own.
- `app/src/lib/ui/info-popover/info-popover.svelte`: `InfoTerm` gets an optional `link?: { href: string; text: string }`, drawn after the text in the same `dd`, as an external link styled like the footer's links.
- `app/src/lib/mocks/handlers/` (the handler file that fits, likely `open.ts`): a `GET /api/v1/status/ratings` handler with made-up values for every required field.
- A new node test for the wording check: `app/src/lib/features/players/reliability-copy.test.ts` (under the feature, because the import rules do not let a test at `src/` read a feature).
- Tests: `ratings.test.ts`, `rating-terms.test.ts`, `ratings-card.svelte.test.ts`, `ratings-card-tile.svelte.test.ts`, `player-profile.svelte.test.ts`, `info-popover.svelte.test.ts`, and a service test for `engineVersion`.
- `app/AGENTS.md`: the line on the "Current ratings" info popover says what the reliability terms hold and where the link's version comes from.

## Order of work

1. Tests first, red: the new terms and their order, `engineDocsUrl` (plain version, pre-release, junk, empty), `ratingTerms` with and without a version, the popover link (name, href, new tab), the card leaving the link out while the read is pending and after a failure, the service caching and failure, and the wording check. Commit red.
2. `InfoTerm.link` in `info-popover.svelte`.
3. `RATING_TERMS`, `engineDocsUrl`, `ratingTerms` in `ratings.ts`.
4. `engineVersion()` and the mock handler.
5. Wire it into `ratings-card.svelte`.
6. `app/AGENTS.md`, and this plan's steps.
7. Gate, then the live drive.

## Steps

- [x] Red tests
- [x] Popover link
- [x] Terms and docs address
- [x] Engine version read and mock
- [x] Ratings card
- [x] Docs
- [x] Gate and live drive

## Risks

- The popover grows. It is already capped at the room it has and scrolls (frontend#562), so check it on a 320x480 phone in the live drive.
- The status read adds a request on profile pages. It is cached for the page load and only made when there is a rating to explain.
- A wrong or odd `engine_version` would make a broken link. `engineDocsUrl` refuses anything that is not a plain version, and the link is then left out.
- The wording check could catch the word "trust" in a code comment of a file that mentions reliability. That is wanted: the rule covers all reliability text, and no such file has one today (measured below).
- Not done here: the next step (backend#567), and any change to the tiles, the meter or the chart.

## Proof

- Criterion 1, 4: `ratings.test.ts` and `rating-terms.test.ts` pin the exact texts and order; `ratings-card.svelte.test.ts` reads them in the open popover.
- Criterion 2, 3: `engineDocsUrl` unit tests, `ratingTerms` with and without a version, the card test with a mocked read that resolves, stays pending and fails, and the service test (one request for two calls, null on a 500 and on a network error).
- Criterion 5: the wording check test, plus a test of its matcher on made-up text with each banned word.
- Criterion 6: the e2e run with mocks, and the live drive.
- Live drive: `pnpm dev` with the mocks, open Home and another player's profile, open "About these ratings" at 320x480 and at desktop width, in both themes; the four terms show in order, the link points at `v1.0.0`, opens a new tab, and the popover scrolls to it.

Measured on `origin/main` (b1fdc758) for the "phrase absent" check: `grep -rniE "accura|trust|confiden" app/src --include=*.ts --include=*.svelte | grep -v '\.test\.' | grep -v -e api/generated -e api/schema -e lib/mocks` lists five files (`needs-you.svelte.ts`, `scores.ts`, `offline/store.ts`, `matches/services.ts`, `record-match/draft.ts`), and none of them mentions "reliab". So the check passes on today's files.

## Decisions

- The engine version comes from `status_ratings`, the one public read that reports it. `RatingOut` carries no engine version. Ratings computed before an engine upgrade keep their old version until the next recompute, so the link shows the formula of the engine installed now.
- The text is split into four terms so each reads as a short answer in the popover, with the same sentences as the issue.
- The card takes the version read as a prop (`engineVersion`), with the app's cached read as the default, and `PlayerProfileDeps.engineVersion` passes one through `PlayerProfile`. Every component test that renders either gives its own, so no test reads `status_ratings` through the dev proxy, which can reach a real backend (checked by running the browser tests with a default read that throws).
- Found in the live drive: with a link in it, Bits UI moved the focus to the link when the popover opened, so a screen reader started after the text. `InfoPopover` now focuses the popover itself (without scrolling), and the link is next on Tab. Pinned by `info-popover-link-focus.svelte.test.ts`.
- Home's version read is one more answer from the browser mocks, which save their state as they answer. Two e2e specs that edit or clear that state right after Home loads (`void-disputes.spec.ts`, `profile-preview.spec.ts`) wait for that answer (`waitForResponse`, registered before the sign in) before they touch it. MSW tells the page, which saves, before it answers the request. `networkidle` was not enough: it can resolve at once after a client-side navigation.
- `app/e2e/home-ratings.spec.ts` checks the four terms and the link at `v1.0.0` against the mocks.
- The plain version rule takes PEP 440 versions such as `0.3.0.dev0` and `1.0.0.post1`, because the backend reports the engine's Python package version and the engine has tags such as `v0.3.0.dev0` (review finding, pinned by `engine-docs-url-pep440.test.ts`).
- The line that the rules for players with only self-reported matches "will tighten later" is replaced in a later PR. See [self-reported-line.md](self-reported-line.md) for the new wording and when it may merge.
- The next step toward Reliable (backend#567) has a plan of its own, [next-step.md](next-step.md).
