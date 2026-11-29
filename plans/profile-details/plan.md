# Plan: Show and edit profile details in Settings (issue #274)

**Status:** done

Risk tier: High. Not forced. Raised from Low for stateful UI a unit test cannot fully cover (a form with a combobox, a save and its errors), altering existing behavior (the Profile page's Name row moves), an async save that must drop answers for another account, and many files.

Domain skills: chrome-devtools-mcp:a11y-debugging: invoke during the live drive for the new page (labels, descriptions, keyboard order, the delete dialog opened from a line). frontend-design and impeccable: not applicable, the page reuses `SettingsPage`, `Section`, `Item`, `Field`, `Button` and the sign-up `LocationField`. django, django-ninja-api, django-allauth, django-celery: not applicable, frontend only and no backend change. Expo, React, FastAPI: not applicable, this is a SvelteKit app.

## Goal

A player can see every profile detail OPEN holds about them in one place (Profile > Profile details) and change the one they may change: where they play (city and region). Each detail they can't change says why, and how to fix it.

## Acceptance criteria

1. `ROUTES.profileDetails` is `/profile/details`. The page is a `SettingsPage` titled "Profile details" (`<title>Profile details · OPEN Pickleball</title>`), inside `OwnCodeGate` like `/profile/privacy`, with the same signed-out, loading and error fallbacks. The route guard treats it as a signed-in page.
2. The Profile page's Account section no longer has the "Name" text row. Its first row is a page row "Profile details" with the description "Name, email, city and region", linking to `/profile/details`. "Password and security" follows it.
3. The page reads `GET /api/v1/me/player` once `myCode` is ready, and again only for a different code (as `SettingsLoader` does). States: loading ("Loading your details…"), error with Try again, unavailable (404 or 405: "You can't see your details in the app yet."), ready.
4. A "Your details" section lists, as text with no input: Name (`display_name`), Legal name (`legal_name`), Email (the signed-in `session.email`), Birth month and year ("March 1990", from `birth_month` and `birth_year`), Gender division ("Men's" for `mens`, "Women's" for `womens`, "Not set" for `""`; any other value is shown as "Not set"). An empty `legal_name` shows "Not set".
5. Under each fixed field, one plain line:
   - Name: "From your sign-up. You choose how your last name shows in Profile visibility." While `name_format_locked` (13 to 17): "From your sign-up. Your last name stays as an initial until you turn 18. Then you can change it in Profile visibility." In both, "Profile visibility" is a link to `/profile/privacy`.
   - Legal name: "From your sign-up. It can't be changed. If it's wrong, delete your account and sign up again."
   - Email: "You sign in with this address. It can't be changed in the app."
   - Birth month and year, and Gender division: "Set once at sign-up. If it's wrong, delete your account and sign up again."
     In each "delete your account" line, those words are a link-style button that opens the existing `DeleteAccountDialog` (#265). No `info@openpb.org` fallback.
6. A "Where you play" section is a form with the sign-up `LocationField` (label "City"), its value starting as "City, Region" (or "City" when the region is empty, the region alone when the city is empty, or empty) with the stored place as the picked suggestion, so an untouched save sends it back and keeps a region stored alone. A line says "Other players see it only if you allow it in Profile visibility." Save sends `PATCH /api/v1/me/player` with `{ city, region }` only: the picked or stored place's city and region (an empty city or region as `null`), or `null` for both when the field is cleared. Typed text without a picked suggestion is refused before sending with sign-up's message ("Choose your city from the list, or clear the field."). The form never sends `privacy`, names, birth fields or gender.
7. While saving, the button is disabled and shows a spinner, and the City field is locked so no edit made meanwhile is lost. A player who saved from the field (Enter) gets focus back on it once the answer is in, with any message for it. A change to the field clears the last save's field and form messages. On success the field shows the saved place from the answer, and a toast says "Saved". On a 422, the backend's message for `city` or `region` shows under the field; any other 422 message shows in the form's alert. On a 429, the alert says "Too many changes. Try again {waitText(retryAfter)}." Any other failure shows the API layer's message for it (for example "We can't reach the server. Check your connection and try again." with no answer), or "We couldn't save that. Check your connection and try again." for an error that is not an API error.
8. Account guard (as #219, `plans/organizer-disputes/plan.md`): the read and the save note `session.email` when they send. An answer that lands after sign-out or after another account signed in changes nothing: no field, no error, no toast.
9. Mocks: `GET` and `PATCH /api/v1/me/player` already serve these fields and `city` and `region`. Fixtures stay made up. If a mock gap shows up (such as a missing 429 path for tests), add it to the handler with a test, never real data.
10. Works at phone width (Pixel 7 e2e) and with a keyboard only (tab to the field, pick a suggestion, save; tab to a "delete your account" button and open the dialog with Enter). No axe violations in either theme (`e2e/a11y.test.ts` lists the page).
11. Copy is plain, says "player", has no em dashes and no emojis, and does not call anything an OPEN rating.

## Files that change

- `app/src/lib/domain/routes.ts`: add `profileDetails: '/profile/details'`.
- `app/src/routes/profile/details/+page.svelte`: new route (criterion 1).
- `app/src/routes/profile/+page.svelte`: the Name row becomes the "Profile details" page row (criterion 2). `SettingsPath` gains `'profileDetails'`.
- `app/src/lib/features/players/types.ts`: `MyProfile` (`displayName`, `nameLocked`, `legalName`, `birthMonth`, `birthYear`, `genderDivision`, `city`, `region`) and `PlaceChange` (`{ city: string | null; region: string | null }`).
- `app/src/lib/features/players/services.ts`: `fetchMyProfile()` (null on 404 or 405, like `fetchMySettings`) and `updateMyPlace(change)` (`PATCH` with only `city` and `region`), both with the generated types.
- `app/src/lib/features/players/profile-store.svelte.ts`: new `ProfileStore` with `status`, `profile`, `load()`, `savePlace(change)`, per-field `errors`, `formError`, `saving`; a run counter like `SettingsStore`; and the account guard (criterion 8) through an injectable `account: () => string | null` that defaults to the signed-in `session.email`.
- `app/src/lib/features/players/profile-details.svelte`: new component: loads like `settings-loader.svelte`, renders both sections (criteria 3 to 7).
- `app/src/lib/features/players/profile-copy.ts` (or inline constants in the store file): the plain lines and labels, and the gender division and birth month words (reuse `MONTHS` from `#lib/domain`).
- `app/src/lib/features/players/index.ts`: export `ProfileDetails`, `ProfileStore`; doc comment entry.
- `app/src/lib/features/auth/index.ts`: export `LocationField` so players can reuse it (doc comment line).
- `app/src/lib/domain/schemas.ts`: export `citySchema`, so the details form refuses unpicked text with sign-up's own rule and message.
- Tests:
  - `app/src/lib/features/players/services.test.ts`: `fetchMyProfile` mapping, 404 to null, `updateMyPlace` body.
  - `app/src/lib/features/players/profile-store.test.ts`: load, save success, null clears, 422 field and form errors, 429 text, generic failure, account guard for load and save (sign-out and another account), stale load dropped.
  - `app/src/lib/features/players/profile-details.svelte.test.ts`: renders every fixed field and its line, "Not set" cases, the delete dialog opens from a line by keyboard, save success with toast, a field error, a 429, unpicked text refused without a request.
  - `app/src/routes/profile/profile-page.test.ts`: the Name row is gone, the Profile details link is first.
  - `app/src/routes/long-names.svelte.test.ts`: the long name check moves to the details page Name row.
  - `app/src/routes/routes.test.ts`, `app/src/lib/features/auth/guard.test.ts`: the new route and title.
  - `app/e2e/profile.spec.ts`: open Profile details from Profile, see the fixed fields, pick a city, save, reload and see it kept, clear and save. `app/e2e/a11y.test.ts`: add `/profile/details` to both lists.
- `app/README.md`: the City suggestions line names Profile details too.
- `plans/profile-details/plan.md`: this file.

## Steps

- [x] Route constant, services and types, TDD.
- [x] `ProfileStore`, TDD, including the account guard.
- [x] `ProfileDetails` component, TDD (browser tests).
- [x] Route page and Profile page row, with the profile page, routes, guard and long-names tests.
- [x] e2e and a11y.
- [x] Full gate (`pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build`, `pnpm e2e`), then the live drive.

## Risks

- `LocationField` was built for sign-up. Its `locked` prop and its place search must work unchanged here. Exporting it must not pull sign-up code into the players feature beyond the component.
- The starting value must count as a picked place, or saving an unchanged field would be refused by the "choose from the list" rule.
- An answer for another account must never fill the page (criterion 8). The loader also keys on `myCode.code`, as `SettingsLoader` does.
- Three `DeleteAccountDialog` instances on one page: each must open and return focus to its own button.
- Moving the Name row off Profile changes `long-names.svelte.test.ts` and `profile-page.test.ts`; those are not frozen.
- Hard rule 6: the read-only fields are a convenience. The backend refuses the set-once fields and the names (ADR 0023, ADR 0062).

## Proof

- Criteria 1, 2: `routes.test.ts`, `guard.test.ts`, `profile-page.test.ts`.
- Criteria 3 to 7: `profile-details.svelte.test.ts` and `profile-store.test.ts`; `services.test.ts` for the body.
- Criterion 8: `profile-store.test.ts` account guard cases (sign-out and account switch while the read and the save are pending).
- Criterion 10: `e2e/profile.spec.ts` on Pixel 7, `e2e/a11y.test.ts`.
- Live drive (High: changed path plus failure and edge paths), `pnpm dev` in mock mode: open Profile > Profile details, check every field and line, pick a city and save, reload, clear and save, force a 422 (e.g. through a test hook or a too-long region if the mock checks length) and see the field error, open the delete dialog from a line with the keyboard and cancel. Phone width (412px) and desktop, both themes.
- Measured on `main` (2881349, 2026-11-28): `pnpm test` in `app/`: 292 files, 3033 tests passed.

## Decisions

- **Name line copy (review round 2).** The frozen name-lock test's copy was changed with the coordinator's approval, because `name_format` does not change at 18 by itself and the unlocked line was false for a player already showing the initial. ADR 0062 (backend, lines 15, 17, 24) confirms the lock applies only at 13 to 17 and a player can switch from 18.
- **Lock the City field while saving, then give focus back.** The answer replaces the field with the place the backend holds, so an edit made while the save is out would be lost under "Saved". `LocationField`'s `locked` prop disables the field for the save. A disabled field loses focus, so when the save was sent from the field (Enter) and focus has not moved elsewhere, focus goes back to the field after the answer. A read-only lock that kept focus throughout was the other choice; the disabled lock is what sign-up already uses, and `profile-details-locked-save.svelte.test.ts` holds it.
- **Reuse sign-up's city rule.** `citySchema` in `#lib/domain` is exported and the details form parses the field with it, so the "choose from the list" message and the empty region rule are the sign-up ones, not a copy.
- **The busy Save button uses `aria-disabled`.** As the change password form does: it keeps focus while saving and a second press sends nothing. The spinner and "Saving…" show meanwhile.
- **The Name row keeps its test id.** The details page's Name row is `data-testid="profile-name"`, so the existing e2e name checks (last initial switch, a created player's name, a 13 to 17 player) follow the name to Profile details instead of being rewritten.
- **The 429 text uses `waitText`** from `#lib/features/record-match`, as Matches and organizer reports do, through that feature's index.

- **Display name is text only.** The issue predates #337 and the scope change comment (2026-11-27): the name comes from sign-up and can't be edited (ADR 0062). There is no `DisplayNameForm` to move. The Profile page's Name row moves onto this page as text, with a pointer to the last initial switch in Profile visibility.
- **Legal name and email stay read-only.** The legal name can't be sent any more: `PlayerUpdateIn` has no `legal_name` and the backend refuses it with `set_once` (ADR 0062), so no backend issue is needed for it. The email stays read-only as the settings draft asks. The backend still allows an email change through allauth (`ACCOUNT_CHANGE_EMAIL = True`), so the API does not match yet; that is reported, not changed here.
- **Email from the session.** The address shown is `session.email`, which the app already has from allauth's `auth/session` (`user.email`, the primary address). Reading `account/email` as well would add a second request, its own loading and error states and a mock handler, for the same value while the email can't be changed in the app.
- **City and region with the sign-up picker.** Sign-up sets both from one City field with suggestions (`LocationField`). Reusing it keeps the stored values the same shape as at sign-up and saves building a second control. Clearing the field clears both (`null`).
- **"Delete your account" opens the dialog.** #265 is merged, so each correction line opens `DeleteAccountDialog` instead of naming `info@openpb.org`. ADR 0048 and ADR 0062 make deleting and signing up again the way to fix a set-once detail or a name.
- **Failure messages (verification).** Criterion 7 first said a failure with no backend message shows "We couldn't save that...". In the app every failed request is an API error with the API layer's own message (no answer, a 5xx), so that text only shows for an error that is not an API error. The criterion now says so; the code is unchanged.
