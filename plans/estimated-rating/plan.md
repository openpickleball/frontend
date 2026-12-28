# Plan: Ask for an optional estimated rating at sign-up (issue #982)

**Status:** done. Brad approved the plan on 2026-12-27: the High tier, the words, Remove as a row in "Your details", and a message for a decimal comma.

Merging waits for Privacy Policy version 32 (#986) to be published and for the backend to ask players to accept it.

Risk tier: High. The change starts from Low and goes up for the changed API types, form and dialog states a unit test can't fully show, and more than a few files. It also touches sign-up, and the removal deletes data for good.

Domain skills:

- superpowers:test-driven-development: invoke.
- superpowers:subagent-driven-development: invoke. There are more than five tasks.
- chrome-devtools-mcp:a11y-debugging: invoke, for the label, the error and the focus in the live drive.
- frontend-design, impeccable: not applicable. The box, the row and the dialog reuse `TextField`, `Item` and `ConfirmDialog`.
- django, django-ninja-api, django-allauth, django-celery: not applicable. The backend is only read.
- vercel-react-best-practices, vercel-react-native-skills, the expo skills: not applicable. The app is Svelte.
- dataviz, brevo, claude-api: not applicable. No chart, no email, no model.

## Goal

A new player can give their own estimate of their rating while they sign up, before they see any rating in OPEN. It is optional, changes no rating and only the player sees it. They can remove it later, but not change it.

The backend parts are openpickleball/backend#870 and openpickleball/backend#877, both in v0.3.0. The API document that production serves had the field on 2026-12-27.

## Acceptance criteria

1. A player can finish signing up with the box empty, by email or with a provider, and the request then has no `estimated_rating` key.
2. A valid estimate reaches the backend as the text typed: "3", "3.5" and "3.50" are each sent as they are, as a string. Only spaces around it are dropped.
3. A value that is not a number, is outside 2.00 to 8.00 or has more than two decimals shows an error on the field and sends nothing. Everything else typed stays. The backend's own error for the field shows there too.
4. The box is empty by default, with no placeholder, suggestion or example. Text under it says that the answer doesn't change the player's rating. It opens the decimal keyboard on a phone, and its label, hint and error are read by a screen reader.
5. The form that creates a player profile outside sign-up ("Finish your player profile") has the same box and rules. After Change details it starts with the estimate that waits, and emptying it stores none.
6. "Check your details" shows the estimate that waits, when there is one. An estimate that changed meanwhile counts as changed details.
7. Profile details shows "Your estimated rating" with Remove, only when there is one, with no edit box. Removing asks first and says that it can't be given again. After it, the row is gone, a reload included.
8. The removal is sent only for the account the page belongs to, only by a press, and can be tried again after a failure. A failure shows in the dialog, and the row stays.
9. No other profile save sends `estimated_rating`: place, privacy settings, emails, picture.
10. The estimate shows nowhere else in the app and is never called a rating. No text asks for, or mentions, a rating from another system.
11. The API snapshots and types are backend v0.3.0's. `pnpm api:gen` leaves no diff. `PlayerPeakRatingsOut` has `minimum_reliability`, which #365 needs. Nothing else of #365 is built.
12. The mocks follow v0.3.0 for the field: the same codes and messages, `set_once` on a change, and null clears both fields.

## The words

| Where | Text |
| --- | --- |
| Label | What is your estimated rating? (optional) |
| Under the box | A number from 2.00 to 8.00. It doesn't change your rating, and only you can see it. You can remove it later, but not change it. |
| Not a number, or out of range | Enter a number from 2.00 to 8.00. |
| More than two decimals | Enter at most two decimal places. |
| Decimal comma | Use a point for decimals, not a comma. |
| Check your details, row | Your estimated rating |
| Profile details, row | Your estimated rating, then the value, then "Your own guess from when you joined, not a rating. Only you can see it." and Remove |
| Dialog title | Remove your estimated rating? |
| Dialog text | You can't give it again. Removing it doesn't change your rating. |
| Toast | Estimated rating removed |

The first two errors are the backend's own words. The comma line is ours, because the backend's message wouldn't tell that player what is wrong. The app never changes a comma to a point.

## Files that change

All under `app/`, unless it says otherwise.

API (`src/lib/api/`):

- `schema/open.json`, `schema/allauth.json`, `generated/*.d.ts`: from the backend's v0.3.0 tag (7e9f316f). See step 1.

Rules and requests:

- `src/lib/domain/estimate.ts` (new): the question and the hint, which both forms use (`features/auth` may not import `features/players`), and `estimatedRatingSchema`, from text to the trimmed text, or undefined when empty. In this order, as the backend's `parse_estimated_rating`: over 32 characters or not `-?digits(.digits)?` in ASCII is "not a number" (a comma between digits has its own message), then the range, then the decimals.
- `vite.config.ts`: `estimate` joins the `domain/` files that stay out of the `core` chunk. It imports Zod, so in there it put 23 KB in every page's first download, and `pnpm check:size` failed.
- `src/lib/domain/schemas.ts`: the schema joins `detailsShape`, and `flattenCity` (renamed, since it no longer only does the city) puts the key in the body only when there is a value.
- `src/lib/features/auth/signup-details.svelte.ts`: `estimated_rating` in `DETAILS_FIELDS`, after `city`, so errors and focus work.
- `src/lib/features/players/types.ts`: `estimatedRating: string | null` on `SignupDetails` and `MyProfile` only. Not on `MyPlayer`, which the nav, Home and the share cards read.
- `src/lib/features/players/services.ts`: read the field (`?? null`), and `removeMyEstimate()`, which sends exactly `{ estimated_rating: null }` through `changeOwnPlayer`. `PlayerUpdateIn` here becomes `Omit<..., 'estimated_rating'>`, so another save that sends it doesn't compile. openapi-fetch's `Writable` type reads a null-only field as read-only (measured below), so `removeMyEstimate` needs one cast with a comment, and `updateMySettings` and `updateMyPlace` stop failing with the `Omit`.
- `src/lib/features/players/settings.ts`: `estimated_rating` in `DetailValues` and, optional, in `DetailBody`. `checkDetails` uses the same schema.
- `src/lib/features/players/my-code.svelte.ts`: `DETAIL_FIELDS` and `sameDetails`.
- `src/lib/features/players/profile-store.svelte.ts`: `removeEstimate()`, with `estimateBusy` and `estimateError`. It follows the rules of the other changes: one at a time, and an answer after a sign out, for another account or before a newer load changes nothing. The answer changes only the estimate, and the place and picture answers never touch it.

Screens:

- `src/lib/features/auth/components/signup-details-step.svelte`: the `TextField` after City and before the agreements, inside the fieldset that opens after the age check. `inputmode="decimal"`, `autocomplete="off"`, no placeholder. `SignupValues` gets the field, and `signup-form.svelte` and `finish-signup.svelte` start it empty.
- `src/lib/features/auth/components/delete-account-dialog.svelte`: "estimated rating" after "city and region" in What goes, because the backend clears it with the account.
- `src/lib/features/players/player-details-form.svelte`: the same box, last.
- `src/lib/features/players/own-code-gate.svelte`: the row in `detailRows`, and the value in `formValues`.
- `src/lib/features/players/estimate-copy.ts` (new): the row's, the dialog's and the toast's words.
- `src/lib/features/players/profile-details.svelte`: the row at the end of "Your details", with Remove as an inline link button whose accessible name is "Remove your estimated rating".
- `src/lib/features/players/remove-estimate-dialog.svelte` (new): `ConfirmDialog` with `destructive-solid`. It scrolls when a failure at large text makes it taller than the screen, as the one on Connected apps. It asks `stillSameAccount()` (`watchSameAccount`) right before the request, because the removal can't be undone and another tab shares the cookie. Focus goes back to Remove after Cancel or a failure, and to the page's h1 after a removal, as for the picture.

Mocks (`src/lib/mocks/`):

- `player-rules.ts` (the field's checks, the create and update keys, `set_once`), `handlers/allauth.ts` (sign-up and provider sign-up), `store.ts` (types and the snapshot checks: an older snapshot without the field still loads), `players.ts` (hold, create, read, update), `handlers/open.ts` (`me/signup-details`), `data-export.ts` and `handlers/search.ts` (`has_more: null`, a new required field in v0.3.0). `estimated_rating` joins the create's profile fields, so an estimate alone counts as replacing the details.

Docs: `AGENTS.md`, one bullet on the estimate, and one line of `README.md`. This plan.

## Order of work

1. [x] Refresh the snapshots. `open.json`: `git show v0.3.0:openapi/openapi.json` into a folder, then `BACKEND_DIR` and `pnpm api:pull`. `allauth.json`: from `apps.accounts.openapi.open_schema()` in an export of the same tag, with no server and no database, expanded with `jq --tab .` so the layout of the snapshot stays, then Prettier. Then `pnpm api:gen`. In the same commit, what keeps `pnpm check` clean: the `Omit`, and the mocks' new required fields.
2. [x] The mocks' rules, tests first.
3. [x] The schema and both sign-ups, tests first.
4. [x] The profile form and Check your details, tests first.
5. [x] The removal: service, store, dialog, row, tests first.
6. [x] e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- **An estimate lost for good.** A null in any other save would delete it. The `Omit` stops that at compile time, and a test pins the exact body of each save.
- **The wrong account's estimate removed.** `stillSameAccount()` narrows this. The account can still change between that answer and the request, as for Connected apps.
- **A number instead of text.** A JSON number is read as the nearest float, and "3.50" would lose its zero. The schema's output is a string, and tests compare the raw body.
- **A longer sign-up form.** One optional box. Enter in it submits the form, as in every other field.
- **A keyboard with only a decimal comma.** Some phones set to another region have no point on the decimal keyboard. That player can give a whole number or leave the box empty.
- **Order of going live.** Privacy Policy version 32 (#986) must be published, and the backend must ask players to accept it, before this merges. An app release must not go to a backend older than v0.3.0, whose `POST me/player` refuses the key.

Not done on purpose: showing when the estimate was given, any use of it as a starting rating, a Simple view version (sign-up has no layout of its own there, and Profile details opens in it as it is), search by region (new in v0.3.0) and #365.

## Proof

- 1, 2, 3: `estimate.test.ts` for each accepted and refused text and its message. `signup-estimate.svelte.test.ts`, for both sign-ups, for the raw request body with and without a value, a refused value that keeps the other fields, and the backend's 400 on the field. e2e by email and with the mock provider.
- 4: component tests for the empty value, no placeholder, `inputmode`, the label, and `aria-describedby` and `aria-invalid` with the hint and the error. e2e with the keyboard only: Tab to the box, type, Enter with a wrong value, focus on the box.
- 5, 6: `player-details-form.svelte.test.ts`, `own-code-gate-confirm-details.svelte.test.ts`, `my-code.test.ts`, and e2e with an account whose details wait.
- 7, 8: store and dialog tests (cancel, 5xx, no answer, another account, a double press, a sign out meanwhile), and e2e: sign up with an estimate, remove it, reload.
- 9: `services.test.ts` pins the exact body of the place, privacy and email saves, and `removeMyEstimate`'s.
- 10: a test for the copy, and e2e that Home, the player's own profile preview and another player's profile don't show the estimate's words.
- 11: `pnpm api:gen` and no diff. 12: mock tests for each code, `set_once`, an estimate alone while details wait, and an empty create that confirms it.
- The Profile details row and the sign-up box fit at 320px with the root font size at 200% (`e2e/large-text.spec.ts`), and `e2e/a11y.test.ts` covers both.

Gate, in `app/`: `pnpm api:gen` with no diff in `src/lib/api/generated`, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `PUBLIC_API_MOCK=off pnpm build`, `pnpm check:build`, `pnpm check:size`, then `E2E_PORT=4187 pnpm e2e --workers=6` and `E2E_PWA_PORT=4188 pnpm e2e:pwa`, one after the other.

Live drive, on the mocks: both sign-ups with a value, without one and with wrong ones; the confirm screen and Change details; the removal, its failure and its cancel. At 320px and on a desktop, in both themes.

Measured on `main` at e8894250:

- `pnpm check` with only the v0.3.0 `open.json` in place: 6 errors, in `services.ts` (274, 350), `mocks/players.ts`, `mocks/data-export.ts`, `mocks/handlers/open.ts` and `mocks/handlers/search.ts`.
- Cause of the two in `services.ts`: `Writable<T>` tests `NonNullable<T[K]> extends $Read<any>`. For a field that is only ever null that is `never`, which extends everything, so the field becomes `undefined` only.
- The v0.3.0 `open.json` has `minimum_reliability` on `PlayerPeakRatingsOut`, and `estimated_rating` on `PlayerCreateIn`, `PlayerUpdateIn`, `MyPlayerOut` and `SignupDetailsOut`. The generated allauth document adds it to `BaseSignup`, with two descriptions changed and a 401 added to two passkey calls besides.
