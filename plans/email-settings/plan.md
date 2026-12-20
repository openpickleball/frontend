# Plan: Let players turn off recorded match and rating change emails (issue #784)

**Status:** done

Risk tier: High. Low start, raised for stateful UI (switches that move before the save answers, overlapping saves) and for the changed API contract (the schema snapshot). It sends no email itself.

Domain skills: superpowers:test-driven-development, invoke. frontend-design and impeccable, not applicable because the section copies the switch rows of `/settings` and Profile visibility and designs nothing new. django, django-allauth, django-celery, django-ninja-api, not applicable because the backend is only read. vercel-react-best-practices and the Expo skills, not applicable because the app is Svelte.

## Goal

A player who follows the settings link in a recorded match email or a rating change email finds the switch for that email on `/settings`, and can turn it off and on.

## Acceptance criteria

1. `/settings` has an "Emails" section for a signed-in player, after Account and Notifications and before Privacy, with two switches right there (no further page to open): "Email me when a match is recorded for me" and "Email me when my rating changes".
2. Both show what `GET /api/v1/me/player` says (`recorded_match_emails`, `rating_change_emails`). A change sends `PATCH /api/v1/me/player` with only that one field, as a top-level boolean. The choice is still there after a reload.
3. Neither switch is ever locked or disabled for a player aged 13 to 17, and nothing there mentions an age.
4. The text says that the recorded match switch covers the email only: the match still shows in the app's notifications and on devices where the player allowed them. It says that emails that ask the player to confirm a match, or say that one is disputed, on hold or voided, are always sent. It says that the rating email is a summary, at most once a day, about the player's own matches and their singles or doubles rating. It calls nothing an OPEN rating.
5. A failed save shows a message and puts the switch back to what the backend last said. With overlapping saves, an answer decides only the setting it saved, and an older answer never replaces a newer one.
6. While the settings load the section says so. When the read fails it shows a message and Try again, and Try again works. It shows even when the app does not know the player's code, so the email's link never opens a page with no sign of the setting after a failed read. An account with no player (404 or 405) has no Emails section. A late answer for an account that left is never shown.
7. The API snapshot and the generated types are the plain output of `pnpm api:pull` and `pnpm api:gen` from backend `fd96de82` (the merge of openpickleball/backend#707).
8. The mocks keep both choices per player, default on, answer 422 for anything but a JSON boolean as the backend does (`body.<field>`; null says "Choose on or off."), and change nothing on a 422. Older saved mock state, with neither field, still works.
9. The section works in both themes, at 320, 375 and 1280 pixels, and with a keyboard.
10. Profile visibility behaves as before. Its existing tests pass unedited.
11. `site/public/privacy` and `site/public/terms` are not touched (Brad, 2026-12-20: policy changes are batched, see the comments on #778). The wording goes on #778 as a comment.

## Files that change

- `app/src/lib/api/schema/open.json`, `app/src/lib/api/generated/open.d.ts`: generated.
- `app/src/lib/mocks/store.ts` (`MockPlayer`: two optional booleans, left out for on), `mocks/players.ts` (`myPlayerOut`, `updateMyPlayer`), `mocks/player-rules.ts` (`UPDATE_KEYS`, the boolean check in `updateSchemaIssues`, the null message), `mocks/integration.test.ts` (the own player's fields: end the object with `recorded_match_emails: true,` then `rating_change_emails: true`, the same lines as the held #783 branch), and a new `mocks/email-settings.test.ts`.
- `app/src/lib/features/players/saved-choices.svelte.ts` (new): the optimistic, per-setting save that `SettingsStore` has today, moved out so two stores can use it. `settings-store.svelte.ts` uses it for `privacy`.
- `app/src/lib/features/players/types.ts` (`EmailChoices`, `EmailKey`), `services.ts` (`fetchMyEmails`, `updateMyEmail`), `email-settings-store.svelte.ts` (new), `email-settings.svelte` (new), `email-copy.ts` (new: the section's words), `index.ts` (exports).
- `app/src/routes/settings/+page.svelte`: the section, and the comment that lists the sections.
- Tests: `features/players/email-settings-store.test.ts`, `email-settings.svelte.test.ts`, `services.test.ts` (two new calls), `src/routes/settings/settings-page.test.ts` (the section order), `src/routes/settings/settings-emails.svelte.test.ts` (new: another account reads again, and the first account's late answer never shows), `app/e2e/email-settings.spec.ts`, and `app/e2e/helpers.ts` (`emailsLoaded` and `emailsLeftOut`: wait until the section has its final state, before a check that reads Settings once), `app/e2e/profile.spec.ts` (Settings' list of sections and its count of switches, and the wait), `app/e2e/help-links.spec.ts` and `app/e2e/two-factor.spec.ts` (both check that Settings names no organizer to a player who is not a member, and now leave out the one description that says who records a match), `app/e2e/a11y.test.ts`, `app/e2e/feedback.spec.ts`, `app/e2e/shell.test.ts` and `app/e2e/skip-link-focus.spec.ts` (the same wait, which `help-links.spec.ts` and `two-factor.spec.ts` have too), and `app/src/routes/profile/organizer-wording.test.ts` (a comment: the section is still loading in that render).
- `app/AGENTS.md`: one item for the section, next to Web push, and the app shell item's list of Settings sections.
- This plan.

## Design

`SavedChoices<T extends Record<string, unknown>>` holds `value` (what shows), `error`, and privately the confirmed values, the newest call in flight per key, the newest applied call per key, and a run number. `reset(values)` takes a fresh read. `drop()` makes every answer still out stale (a load started). `change(key, value, save, read, explain)` moves the value at once, awaits `save()`, takes only `read(answer)` for that key, and gives back the answer when it was applied, else null. `SettingsStore.setPrivacy` keeps its signature and result. `privacy` and `privacyError` stay readable on the store, with the same timing as now.

`EmailSettingsStore`: `status` (`idle`, `loading`, `ready`, `unavailable`, `error`), `errorCode`, `emails`, `error`, `load()`, `set(key, on)`. `messageOf` is shared with `SettingsStore`, not copied.

`EmailChoices` is `{ recorded_match_emails: boolean; rating_change_emails: boolean }`, the backend's own names, so no mapping table is needed.

`EmailSettings` (component, `deps` for tests) renders the whole `Section`, so it can render nothing when there is no player. It does not use `SettingsLoader`: that one waits for `myCode`, which stays `idle` on Settings after a failed `peek()`, and it draws a page-sized spinner. It reads once when it mounts with a signed-in session and no sign out under way (`session.signOutPending`). The settings page keys it on `session.email`, so another account gets a new store. Loading is `LoadingState` with `variant="line"`. The error uses the words `SettingsLoader` uses, with `failedOnHold` for the agreements hold. Switch rows follow `DevicePushSetting` and `PrivacySettings`: `Field`, `FieldLabel`, `FieldDescription`, `Switch` with `aria-describedby`, a `ul` with `divide-y`, and the failed save in a destructive `Alert` above them. The switch shows the store's value (a function binding or `checked` as `PrivacySettings` has it), so it goes back after a failed save.

Words:

- Title: "Emails"
- "Email me when a match is recorded for me": "When an organizer or an approved app records a match you played in. This covers the email only. The match still shows in your notifications, and on devices where you allowed them."
- "Email me when my rating changes": "A summary, at most once a day, when matches you played in change your singles or doubles rating."
- Under the rows: "Emails that ask you to confirm a match, or tell you that one is disputed, on hold or voided, are always sent."
- Loading: "Loading your email settings…"

## Order of work

1. [x] Schema: `BACKEND_DIR=<a directory that holds openapi/openapi.json from fd96de82> pnpm api:pull`, then `pnpm api:gen`. Commit with the one mock line and the one test line that make `pnpm check` pass (`rating_change_emails: true`).
2. [x] Mocks: red tests, then the code. Commit.
3. [x] Move the save logic into `SavedChoices` with no behavior change, existing tests untouched. Commit.
4. [x] Types, services, store: red tests, then the code. Commit.
5. [x] Component and page: red tests, then the code. Commit.
6. [x] e2e, `app/AGENTS.md`, this plan's status and steps. Commit.
7. [x] The full gate, then the live drive.

## Risks

- Step 3 touches Profile visibility's saves, the riskiest step. Its tests (`settings-store*.test.ts`, `settings-pages.svelte.test.ts`, `privacy-*.svelte.test.ts`) are the proof and are not edited.
- Production runs backend v0.2.0, which sends neither field, so the switches would show as off and fail to save. The PR is held until a backend release with both is live. No fallback for a missing field is built, since the hold covers it.
- The rating change email is off in production (`RATING_CHANGE_EMAILS_ENABLED`) until this ships and the policy text is live (backend ADR 0145). Between the two, the switch stores a choice for an email that is not sent yet. The issue and the ADR ask for that order. The text says what the email is, and does not say that OPEN sends it today.
- The held `issue-783-same-teams-again` branch takes its schema from a later backend commit. Measured: a three-way merge of `open.json` and `open.d.ts` from `fd96de82` with that branch has no conflict and gives that branch's files byte for byte. Backend `main` as the source would also need `another_match` and `separate_from` across the match code and its tests, which belong to #783. `mocks/players.ts` conflicts on two lines, and this branch's lines are the ones to keep.
- Text under `/settings` that mentions matches: `settings-page.test.ts` checks that the page names no ratings, stats or matches. It renders on the server, where the section is still loading, so the test keeps its meaning for the other rows.

## Decisions

- The switches are on `/settings` itself, not on a page under it, because both emails link there.
- The section is not inside Notifications: that one is about this device and hides without web push.
- No new browser storage name.

## Proof

| Criterion | Proof |
| --- | --- |
| 1, 3, 4 | `email-settings.svelte.test.ts`, `settings-page.test.ts`, e2e |
| 2 | `services.test.ts`, `mocks/email-settings.test.ts`, `e2e/email-settings.spec.ts` (off, reload, still off, on again) |
| 5, 6 | `email-settings-store.test.ts`, `email-settings.svelte.test.ts` |
| 7 | `pnpm api:gen` again, then no diff |
| 8 | `mocks/email-settings.test.ts` |
| 9 | e2e by keyboard, `e2e/a11y.test.ts` (covers `/settings`), and the live drive in both themes at the three widths |
| 10 | the existing tests, unedited |
| 11 | `git diff --stat origin/main -- site` is empty |

The live drive also shows a failed save (`__openMock.failNext('PATCH', '/api/v1/me/player', 500)`), a failed first read with Try again, and a player aged 13 to 17.

Measured on the default branch: the baseline `pnpm test` at `b1a6005b` passes (758 files, 7559 tests). `pnpm check` with the `fd96de82` schema alone has one error, the missing `rating_change_emails` in `mocks/players.ts`. No planned test says that two inputs behave alike on the default branch.
