# An organizer's platforms (issue #519)

**Status:** done

Risk tier: High. The page decides, through the backend, which software may send and change matches for an organizer.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the page reuses the organizer pages, Item rows, TextField, AlertDialog, Alert and LoadingState). django, django-ninja-api and django-allauth (not applicable: no backend change).

## Goal

A member of an organizer sees which platforms may act for it. An admin of a verified organizer grants one by its client ID, and an admin removes a grant.

## What is true today

Read from the backend's `main` (ADR 0118). The three operations are in `v0.1.3` and in the app's committed API schema, so there is no schema sync.

- `GET /api/v1/organizer/organizers/{code}/partner-applications` is a plain list: the applications the organizer owns, then the ones it granted. Each has `application` (the client ID), `name`, `relation` (`owner` or `grant`), `status` and `granted_at` (null for `owner`). One that is both owned and granted appears twice, once for each, so a row's key is the relation and the client ID. Nothing is filtered out.
- Any member, admin or match manager, may read it, verified or not. Without two-factor it is 403 `mfa_required`. A member on the hold for new members gets the same 404 as a stranger.
- `status`: `active` (approved), `pending` (not approved yet, refused, or still a test application), `suspended`, `revoked` (for good). `active` does not say that it can send matches: OPEN may have approved it to read only, and it acts only while the organizer is verified. The copy must not promise more.
- `POST .../application-grants` with `{ application }` answers 201 with the row. Admins of a verified organizer only. It needs two-factor and a recent two-factor step (403 `reauthentication_required`). 404 for anyone else, for an unverified organizer and for an admin on the new member hold. 409 `already_granted` when the organizer owns or granted it. One fixed 422 on `body.application` for every client ID that can't be granted, which never says why. The grant works at once. With it, an approved platform may submit and confirm matches in the organizer's Events, and correct or void only the matches it submitted itself. While the organizer is in its trial, the normal state just after verification, no platform and no member can confirm a match for it: a match counts once a player on each team confirms it, or an OPEN moderator releases it.
- `DELETE .../application-grants/{application}` answers 204. Admins, verified or not, with the same two-factor step. 404 for no such grant and for anyone who may not remove it. Recorded matches stay. The platform can't send, correct or void matches for the organizer's Events any more. An owned application has no grant to remove, and still acts if it was granted as well.
- A platform with its own approval can send matches that name no Event (ADR 0128), so the copy says "for {organizer}", never "can't send matches" alone, about a removal.

## Acceptance criteria

1. Events has a last section, "Your organizers", with one row per membership: the organizer's name and a "Platforms" link whose accessible name includes the organizer's name. Both roles see it, verified or not. It opens `/organizer/platforms/{code}`: tab title "Platforms · OPEN Pickleball", trail Events › Platforms, that `h1`, the organizer's name under it, and the nav marks Events.
2. The address takes the code as the other organizer pages do (any case, with or without hyphens). Signed out goes to sign in and back. A player with no membership, or not of that organizer, gets the not found page and no organizer operation is called. Losing the membership while the page is open takes it away.
3. The list shows, in the backend's order, each application's name, its full client ID, "Owned by {organizer}" or "Granted {date}", and its status: Approved, Not approved yet, Suspended or Revoked. The last three say in one sentence that it can't send matches and why. A row with an unknown status still shows, without one.
4. With none, the page says so, and what would show there. The list, its loading, its failure with "Try again" (focus stays in the content) and the agreements hold look as on Connected apps. A 404 says that the platforms can't be shown, and that someone who joined lately may have to wait.
5. An account without two-factor sees the prompt with "Set up two-factor", in place of the list and the form, and nothing is read. A 403 `mfa_required` shows the same.
6. An admin of a verified organizer has a form: "Client ID", a hint that the platform gives it, text that says what a grant lets a platform do, and "Grant access". While the organizer is in its trial, the text also says that a platform can't confirm a match for it yet, and what makes a match count. A match manager has no form and no remove button, and reads that an admin does this. An admin of an unverified organizer has no form, reads that OPEN must verify it first, and can still remove a grant.
7. Granting sends one POST with the client ID, trimmed. An empty field, or one over 255 characters, is refused without a call. It goes through the two-factor prompt when the backend asks; Cancel there keeps what was typed, with no error. While it is out the form can't send again. After a 201 the list has the row, the field is empty, and a message with focus names the platform and the organizer, so the admin can check that it is the right one.
8. Refusals keep the typed ID. 422: the field says it can't be granted, to check it with the platform, and that OPEN must have approved the platform first, without saying which applies. 409: the field says it is already listed, and the list is read again. 404 reads the memberships again and says that the account may not grant now. 429 says when. A lost connection and any other failure say so and can be tried again. Focus goes to the field or the message.
9. Each granted row has "Remove access" for an admin, with the name in its accessible name. Owned rows have none. It opens a confirm that names the platform and the organizer and says: it can't send or change matches for the organizer any more, matches already recorded stay, and it can act for the organizer again only if an admin grants it again. For an application the organizer also owns, it says instead that the organizer still owns it and that removing the grant doesn't change what it can do as the organizer's own platform, and nothing about granting it again. Cancel and Escape change nothing, and focus returns to the button.
10. Confirming sends one DELETE for that client ID, through the same two-factor prompt. The dialog stays until the answer, can't close or send again while it is out, and Cancel in the prompt leaves it open with no error. After a 204 that row alone leaves the list, and a message with focus says so.
11. A 404 on removal is settled by reading the list again: when the grant is gone it counts as removed, when it is still there the dialog says that the account may not remove it now, and when the list can't be read the dialog stays with the reason. Any other failure keeps the dialog open with the reason, and the row.
12. A late answer does nothing for another account, another organizer's page, or a page that is gone. An older read of the list never overwrites a newer grant or removal.
13. No client secret, no player link (#426) and no page for platform developers (#427) is shown or promised. The page stores nothing on the device.
14. Works at 320px with long unbroken names and client IDs, by keyboard alone, in both themes, with no WCAG 2.1 AA violation.
15. The mocks answer the three operations with the backend's order of checks, texts and codes, and cover every status, an owned and a granted one. Made-up names only.

## Files that change

In `app/`:

- `src/lib/domain/routes.ts`: `organizerPlatforms: '/organizer/platforms/[code]'`.
- `src/routes/organizer/platforms/[code]/+page.ts` and `+page.svelte`: the load as the other organizer pages, plus not found when the code is none of the memberships. The page renders `PlatformsPage` and uses `leaveOnMembershipLoss`, and runs the load again when this one membership is lost.
- `src/routes/organizer/leave-on-loss.svelte.ts`: `leaveOnMembershipLoss` takes the page's organizer, so the page goes with that membership alone.
- `src/routes/organizer/+page.svelte`: `YourOrganizers` after the disputes.
- `src/lib/features/organizer/`: `platforms-copy.ts` (every string), `components/platforms-page.svelte`, `components/remove-platform-dialog.svelte`, `components/your-organizers.svelte`, the three calls in `services.ts` with `forThisAccount`, `withReauth` and `stepUp()` as `requestVerification` has them, and the exports in `index.ts`.
- `src/lib/mocks/`: the fixtures, the store, the request checks in `validation.ts` and the handlers in `handlers/open.ts`.
- `AGENTS.md` (the trails, and a line on Platforms) and `README.md` (the mock accounts).

## Order of work

1. [x] Mocks with their tests.
2. [x] Services with their tests.
3. [x] The page, the form and the confirm, with component tests for each criterion.
4. [x] The route, the section on Events, and the existing lists of routes, titles, accessibility pages and trails.
5. [x] `e2e/organizer-platforms.spec.ts`: turn on two-factor, open the page from Events, grant by keyboard with an old two-factor step, see the row, remove it, reload and see it gone; a refused client ID; the match manager's view; 320px with long names.
6. [x] Docs.

## Risks

- **Granting the wrong platform.** The backend gives the name only after the grant, and the grant works at once. The text before the form says to grant only an ID that came from the platform itself, and the message after it names the platform.
- **Promising too much.** "Approved" is the only word for `active`.
- **A removal that looks done and isn't.** A 404 has two meanings, so the list decides.
- **Two dialogs.** The two-factor prompt opens over the confirm, as it does for a void. Focus must come back to the confirm.
- **#517 adds its own page.** Its place is a second link in each "Your organizers" row and `/organizer/members/{code}`, beside this page. The backend's invite email uses `/organizer/invites/{key}`, so this page stays clear of it.

## Proof

- Criteria 1, 2: route, title, nav and section tests, `e2e/breadcrumbs.spec.ts`. Criteria 3 to 12: component and service tests, and the e2e spec. Criterion 14: `e2e/a11y.test.ts` and the live drive. Criterion 15: a mock test through the real client.
- The live drive shows the page at 320px and 1280px, in both themes, by keyboard: loading, empty, every status, the form and each refusal, the prompt and its Cancel, the confirm, a removal, a lost connection and a 404, and the views of a match manager, an unverified organizer and an account without two-factor.
- Baseline on `7b484b51`: `pnpm test` has 6103 passed and none failed.
- Gate on 2026-12-13: `api:gen` with no diff, `format:check`, `lint` and `check` clean, `test:coverage` 6208 passed in 666 files, the `off` build and `check:build` passed, `e2e` 579 passed (on a rerun: the first run had 578 and the known failure of #638), `e2e:pwa` 6 passed.
- The live drive showed every state above at both widths and in both themes, with no sideways scroll and no axe violation on this page. It found one defect: "already listed" stayed by the client ID after that platform was removed (`platforms-page-removed-id.svelte.test.ts`). It also showed an axe violation that was there before, `label-content-name-mismatch` on "See request" on Events, which this change leaves alone.
- A first review found six more defects: five on the page, each with a test in `platforms-page-answers.svelte.test.ts`, and a mock client ID that two applications shared. A second live drive showed the five fixed at both widths and in both themes: a list read that brings a grant before its own answer, a plain 403 on a removal, an old load failure after a fresh list, and the two new texts.
- A second review found one more defect, the grant text during a trial (`platforms-page-trial.svelte.test.ts`). A third live drive showed the form in and out of the trial at both widths and in both themes, with no axe violation.

## Not in this change

- Player links (#426, deferred) and a page for platform developers (#427, decided: none for now).
- Renaming an organizer and its members (#517).

## Decisions

- 2026-12-13: the page is `/organizer/platforms/{code}`, the shape `/organizer/verification/{code}` has, opened from a "Your organizers" section at the end of Events. Events had no place for one organizer, and #517 needs one too.
- 2026-12-13: the page is called Platforms, the issue's word and the one the verification form uses ("A tournament or league platform").
- 2026-12-13: no confirm before a grant. The two-factor step, the text by the form and the message after it carry that, and the name isn't known before.
- 2026-12-13: calls use the organizer area's account checks (`forThisAccount`), not the extra sign-in check that Connected apps makes. The address names the organizer, so another account can change nothing unless it is an admin of the same organizer with a recent two-factor step of its own.
- 2026-12-13: the confirm doesn't promise that an admin can grant the platform again. Only an approved platform can be granted, only for a verified organizer, and never one the organizer owns (409), so it says "only if an admin grants it again", and nothing about it for an owned one.
- 2026-12-13: while a grant is out, Remove access waits, so the page has one change and one two-factor prompt at a time.
- 2026-12-13: a new grant's row is placed by client ID as the app compares text. The database's collation decides the backend's order, so with mixed-case IDs the row may move on the next read.
