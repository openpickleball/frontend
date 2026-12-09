# Plan: Sync the API snapshot with backend main (issue #546)

**Status:** done

Risk tier: High. Low start, raised for the changed API contract, raised for altering existing behavior (two settings rows go away), raised again because the change spans more than a few files (about 30, mostly mocks and tests). The type checker and the component tests cover most of it, which is the case for Medium; rounded up as the rules say.

Domain skills: superpowers:test-driven-development, invoke (red tests below). frontend-design and impeccable, not applicable because nothing new is designed: two rows are removed. django, django-allauth, django-ninja-api, django-celery, not applicable because the backend is only read. vercel-react-best-practices, not applicable because the app is Svelte.

## Goal

The committed OPEN API snapshot and generated types match backend `46164794` (its `origin/main`), so #273 (profile pictures) can start. The app stops showing and sending what the backend removed, and keeps every other behavior.

## Acceptance criteria

1. `app/src/lib/api/schema/open.json` is backend `46164794`'s `openapi/openapi.json`, as `pnpm api:pull` copies and formats it, and `app/src/lib/api/generated/open.d.ts` is what `pnpm api:gen` makes from it: rerunning `pnpm api:gen` leaves no diff. `allauth.json` is not touched.
2. Profile details (`/profile/details`) shows no "Legal name" row. `MyProfile` has no `legalName`, and no app code, mock or test reads or serves `legal_name`. Mock tests may still send `legal_name`, to check that it is refused with a 422 as an unknown key.
3. Profile visibility (`/profile/privacy`) has two ranking switches: "Appear in rankings" and "Appear in rankings for my area". The "Appear in men's and women's doubles rankings" switch is gone, and so is the `division_ranking` key from `VisibilityKey`/`PrivacyKey`, `RANKING_ROWS`, `toMySettings`, the mocks and the tests. No request the app builds can carry `division_ranking_visibility`. Comments and copy that count the ranking switches ("the other two") say what is true now.
4. Every response the mock serves fits the new types with no cast: ratings and rating history items carry `official` (true for `singles` and `doubles`, false for the three category formats) and `reliability_level` (backend rule: `new` below 30, `building` from 30, `reliable` from 60 and only when `established`). Ranking rows carry `reliability_level` by the same rule. `/players/{code}/ratings` entries carry `percentile: null`. `MyMatchOut` carries `rating_change`: the mock's made-up change when the match counts and has one, otherwise null (see Decisions). `MyPlayerOut` carries `picture: null` and `picture_upload_allowed: false`, `PlayerProfileOut` carries `picture: null`, `PrivacyOut` carries `picture_visibility` (`signed_in` for an adult, `private` for a player aged 13 to 17, as the backend starts it). The data export is `format_version: '4'` with `profile_picture: null` and empty `picture_reports`, `link_consents` and `linked_apps`. Its ratings and history are empty in the mock, as before, so `official` and `reliability_level` apply only when they are present.
5. Rankings: the backend's `rating_format` narrowed to `OfficialRatingFormat` (`singles` | `doubles`), the opposite of what the issue body says. The mock rankings handler serves only those two and answers 422 to `mixed_doubles`, `doubles_men` and `doubles_women`, as `list_rankings` documents, and its division filter goes. The app's `RankingFormat` stays `'singles' | 'doubles'`. No format picker is added.
6. No screen shows anything new. Outside `api/`, `mocks/` and tests, no app code reads `official`, `reliability_level`, `percentile`, `rating_change`, `picture`, `picture_upload_allowed` or `picture_visibility`, and no new endpoint is called. The one exception is the `rating_change` read in `domain/mappers.ts`, which was there before. Since `GET matches/{code}` now answers `MyMatchOut`, `getMatch` carries `ratingChange` too, but no part of the match page renders it.
7. The full gate passes in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check` (0 errors), `pnpm test`, `pnpm build`, a `PUBLIC_API_MOCK=off` build followed by `pnpm check:build`, and `pnpm e2e`. CI's check that `api:gen` leaves `generated/` unchanged passes.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts` (generated).
- Legal name: `app/src/lib/features/players/types.ts` (`MyProfile.legalName`), `services.ts` (`toMyProfile`), `profile-details.svelte` (the row and the `legalLine` snippet), and the tests that name it: `profile-details*.svelte.test.ts`, `profile-store*.test.ts`, `services.test.ts`, `email-change.svelte.test.ts`, `src/routes/long-names.svelte.test.ts`, `src/lib/mocks/signup-details.test.ts`, `src/lib/mocks/integration.test.ts`.
- Division ranking: `types.ts` (`VisibilityKey`/`PrivacyKey` and the doc comment at line 112), `settings.ts` (`RANKING_ROWS`), `services.ts` (`toMySettings`), `privacy-settings.svelte` (comments, and the Rankings intro, which drops "It only keeps you off the list." because leaving rankings also removes the percentile), and the tests that name it: `privacy-*.svelte.test.ts`, `settings*.test.ts`, `settings-pages.svelte.test.ts`, `services.test.ts`.
- Mocks: `app/src/lib/mocks/fixtures.ts`, `store.ts`, `player-rules.ts`, `rankings.ts`, `handlers/open.ts`, and the tests that type-check against them (`src/lib/features/players/format-groups.test.ts`, `ratings.test.ts`, `src/lib/features/rankings/rankings.test.ts`, `src/lib/domain/mappers.test.ts` if its factories build these DTOs).
- e2e specs that touch the Legal name row, the division switch or the export version: `app/e2e/profile.spec.ts` and `app/e2e/data-export.spec.ts`.
- Added while building: `app/src/lib/mocks/rating-labels.ts` (the step 5 helper), the frozen red tests named under Proof, and the mock tests that follow the new shapes (`data-export.test.ts`, `fixtures.test.ts`, `schema-drift.test.ts`, `privacy-before-18.test.ts`, `rankings.test.ts`). Comments in `app/src/lib/domain/mappers.ts`, `domain/models.ts`, `features/matches/index.ts` and `features/players/index.ts`.
- This plan.

## Order of work

1. Regenerate in `app/`: `BACKEND_DIR=/home/bradstricherz/WebstormProjects/backend pnpm api:pull`, then `pnpm api:gen`. The worktree sits under `.claude/worktrees/`, so the default `../backend` does not resolve. Confirm the backend checkout is at `46164794`. Commit the two generated files alone. `pnpm check` is red after this commit (21 errors); that is expected and fixed by the next commits.
2. Red tests, committed before their fixes, with their failing output recorded under Proof:
   - Profile details renders no "Legal name" text.
   - Profile visibility's Rankings section has exactly two switches, and none named "men's and women's doubles".
   - The mock rankings handler answers 422 to `rating_format=doubles_men` (and the other two category formats).
   - Every rating the mock serves for a player has `official` and `reliability_level` matching the rules in criterion 4, and so does every ranking row.
   - Each red test is its own new file, so it can be frozen while the older tests that name the Legal name row or the division switch are updated: `profile-details-no-legal-name.svelte.test.ts`, `privacy-two-ranking-switches.svelte.test.ts` (both in `features/players/`), `mocks/rankings-official-formats.test.ts` (the 422s and the ranking row levels) and `mocks/served-rating-levels.test.ts` (current ratings and history, read through the mock store).
3. Remove Legal name (criterion 2). Commit.
4. Remove the division ranking switch (criterion 3). Commit.
5. Mocks and fixtures (criteria 4 and 5), deriving `official` from the format and `reliability_level` from `reliability` and `established` in one helper inside `mocks/`, so the fixtures cannot disagree with the rule. Commit.
6. Fix the remaining test type errors (the casts and factories in criterion 4's test files). Commit.
7. Full gate (criterion 7).

## Risks

- The issue body says the ranking format enum widened. The new snapshot shows it narrowed (`list_rankings` takes `OfficialRatingFormat` and refuses the category formats with 422). The plan follows the snapshot. The app never asks for a category ranking, so production behavior is unchanged.
- Production: backend `main`'s `PrivacyIn` has `extra="forbid"` and its docstring says sending `division_ranking_visibility` is refused as an unknown field. So once that backend is deployed, turning the division switch on or off fails to save. Other privacy saves send only the changed key, so they are not affected. Removing the switch fixes it. Whether production runs that backend now is not checked here.
- `reliability_level` lets the app stop working out "reliable" from the number itself. Switching the UI to it is behavior work and is not done here (criterion 6). The PR notes it as a follow-up.
- The site's Privacy Policy (`site/public/privacy/index.html`) still mentions the legal name and describes the men's and women's doubles ranking switch and those rankings. Older plans mention the legal name too, as records of their time. The Privacy Policy is a `site/` change and out of scope here. The PR names it as a follow-up.
- Many mock fixtures build ratings by hand. A missed one is a type error, so `pnpm check` catches it; the helper keeps the values consistent.
- Not done on purpose: any UI for pictures, partner apps, linked apps, platform links, organizer application grants, percentiles, `rating_change` or `reliability_level`; refreshing `allauth.json`.

## Proof

- Criterion 1: the regen commands and `git -C <backend> rev-parse HEAD`, then `pnpm api:gen` a second time and `git status --porcelain src/lib/api/generated` empty.
- Criteria 2, 3, 5 and 4: the red tests in step 2, failing before their fix and passing after, plus `pnpm check` 0 errors.
- Criterion 3, no request carries the key: `grep -rn division_ranking app/src app/e2e` finds only `api/schema` and `api/generated` (none, if the backend dropped it from the document entirely). It also finds a comment in the frozen `privacy-two-ranking-switches.svelte.test.ts`, which stays as it is.
- Criterion 6: `git diff origin/main --stat` and `grep -rnE "\.(official|reliability_level|percentile|rating_change|picture_upload_allowed|picture_visibility)\b|\.picture\b" app/src --include=*.svelte --include=*.ts` outside `api/`, `mocks/` and tests finds only the existing `rating_change` read in `domain/mappers.ts`.
- Criterion 7: the gate output. Last run, after the review fixes, in `app/`:
  - `pnpm format:check`: all files use Prettier code style.
  - `pnpm lint`: no findings.
  - `pnpm check`: 2507 files, 0 errors, 0 warnings.
  - `pnpm test`: 4672 passed, 1 failed (520 files). The failure is the local-only `rankings-page.svelte.test.ts` "says the figures are demonstration ones, and never calls them OPEN rankings", measured on `origin/main` below.
  - `pnpm build`: built.
  - `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`: no API mock code in the build (75 files checked), and one content security policy that hashes every inline script.
  - `pnpm e2e`: 458 passed.
  - `pnpm api:gen`, then `git status --porcelain src/lib/api/generated`: empty.
- Live drive: in `pnpm dev` with the mock (`PUBLIC_API_MOCK=all`), open `/profile/details` (no Legal name row), `/profile/privacy` (two ranking switches; toggle each and see it save), `/players` rankings in Singles and Doubles, Home, a player's Insights, and `/profile/data` (download the export and read `format_version` "4"). Edge: a minor's account in the mock shows the area and main switch locked as before.
  - Done by the implementer and again by a separate verifier, in `pnpm dev --port 5199` with the mock. Every check above held: no Legal name row, two ranking switches that each save with no `division_ranking_visibility` in any PATCH, the Rankings intro without "only", Singles and Doubles rankings with area filters, Home, Insights and the match page as before, an export with `format_version` "4", and a 13 to 17 account with both ranking switches locked. The mock answers 422 to the category ranking formats and to a minor widening `picture_visibility`.
  - `pnpm test`'s one failure is the local-only `rankings-page.svelte.test.ts` test recorded below. It fails the same way on `origin/main` here and passes in CI.

Step 2 red tests, run with `pnpm exec vitest run` on the four files after the step 1 commit (9 failed, 1 passed, the singles and doubles 200s):

```
× carry official and reliability_level on current ratings
  AssertionError: P-4RWN-8TQ3 doubles: expected undefined to be true
× carry official and reliability_level on rating history items
  AssertionError: P-4RWN-8TQ3 2026-11-17T09:00:00Z: expected undefined to be false
× refuses mixed_doubles with 422
× refuses doubles_men with 422
× refuses doubles_women with 422
  AssertionError: expected 200 to be 422
× labels each singles row with its reliability level
× labels each doubles row with its reliability level
  AssertionError: P-RK00-0006: expected undefined to be 'building'
× has two switches, the main one and the area one
  AssertionError: expected [ 'privacy-ranking', …(2) ] to deeply equal [ 'privacy-ranking', …(1) ]
× shows the fixed details with no Legal name row
  Error: expect(element).not.toBeInTheDocument()
  expected document not to contain element, found <span
```

Review fix red test, `features/players/privacy-rankings-intro.svelte.test.ts` (frozen): leaving rankings also takes the player out of percentiles (`PrivacyOut.ranking_visibility`), so "It only keeps you off the list." is no longer true. Run before the fix (1 failed):

```
× says leaving changes no rating, and never that it only keeps you off the list
  VitestBrowserElementError: Cannot find element with locator: page.getByRole('region', { name: 'Rankings' }).getByText('Leaving a ranking doesn\'t change your rating or hide your matches.')
```

Measured on `origin/main` (`a8cdc5e7`) before the plan was written:

- Trial regen from backend `46164794`, then `pnpm exec svelte-check --output machine`: 21 errors in 10 files (`mocks/fixtures.ts`, `mocks/player-rules.ts`, `mocks/store.ts`, `mocks/rankings.ts`, `mocks/handlers/open.ts`, `features/players/services.ts`, `features/players/format-groups.test.ts`, `features/players/ratings.test.ts`, `features/rankings/rankings.test.ts`, `mocks/integration.test.ts`). The tree was restored after.
- Operation diff of the snapshots: 17 operations added (linked player, link requests, linked apps, partner client secrets, platform link, player picture upload, delete, report and get, organizer application grants, partner organizers), none removed. Schemas changed as criterion 4 lists; `MyPlayerOut` and `PrivacyIn`/`PrivacyOut` lost `legal_name` and `division_ranking_visibility`.
- `list_rankings`' `rating_format` is `OfficialRatingFormat` (`singles`, `doubles`) in the new document and `RatingFormat` (five values) in the old one.
- `pnpm test` on `origin/main` locally: 4661 passed, 1 failed, `rankings-page.svelte.test.ts` "says the figures are demonstration ones, and never calls them OPEN rankings": the click on the Demonstration badge times out because an open Filter popover's content intercepts pointer events. It failed on 2 of 2 full runs and alone. CI's App CI run on `a8cdc5e7` passed, so it is local only.

## Decisions

- **The mock refuses the category ranking formats with 422** rather than serving an empty list, because that is what `list_rankings` documents.
- **`picture_upload_allowed` is `false` in the mock** until #273 builds the upload, so nothing in the mock suggests a feature the app does not have.
- **`MyMatchOut.rating_change` is the mock's made-up change, not always null.** `GET /matches/{code}` now answers `MyMatchOut`, so its handler serves `myMatchOut`, which `GET me/matches` already used: null unless the match counts and has a made-up change, as the backend sends it.
- **`/players/{code}/ratings` answers `PlayerRatingLookupOut`.** The store gets `ratingLookupFor`, which adds `percentile: null` to each rating. `ratingsFor` stays as it is, since search results still use `RatingOut`.
- **The mock refuses widening `picture_visibility` before 18**, with the backend's message, as `_WIDEN_FROM_18_MESSAGES` now lists it, and accepts the key in `PATCH me/player`. No screen sends it.
- **`FixturePlayer.accountEmail` is `string`, not `string | null`.** Every fixture player has an account, and the frozen `served-rating-levels.test.ts` passes it to the store as a string. This also drops a cast in `fixtures.ts`.
- **A saved mock store with no `picture_visibility` is dropped**, like other old snapshots, so a browser never serves a `PrivacyOut` without it.
