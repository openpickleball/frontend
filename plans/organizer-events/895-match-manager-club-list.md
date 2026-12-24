# Plan: Let match managers pick an Event's club from a list (issue #895)

**Status:** done

Risk tier: Medium. It changes what one role sees in an existing dialog, and it depends on a read that production refuses until the next backend release. The backend still decides who may read the list and checks the club when the Event is saved, so no permission rule moves into the app.

Domain skills: superpowers:test-driven-development, invoke. django, django-ninja-api, django-allauth and django-celery are not applicable, because the backend does not change. frontend-design, impeccable and dataviz are not applicable, because no new look or component is added.

Plans were approved in advance for this run, so nobody has reviewed this one.

## Goal

A match manager who creates an Event picks the club from the same list as an admin, and doesn't need its code.

## The API

`GET /api/v1/organizer/organizers/{code}/club-grants` (backend#794, merge 451b7432, checked against `openapi/openapi.json` there):

- 200: a member, admin or match manager, with two-factor and no New Member Hold in force. The organizer may be unverified. The list is ordered by club code, and empty when no club allows the organizer.
- 403 `mfa_required`: an account without two-factor, before any lookup.
- 404: everyone else. A member on hold gets the same answer as for an unknown organizer. Production answers a match manager this way until the backend release.

Only two descriptions changed in the schema. No path, field or type did.

## Acceptance criteria

1. A match manager with two-factor who opens New Event gets the "Club" select: "No club", then each club that allows the organizer. They can create an Event with one, without seeing a code. An admin gets the same as before.
2. With an empty list, the select offers only "No club" and its hint, for either role.
3. When the read fails for any reason (404, 403, 5xx, no connection), the field is the optional "Club code" box with its usual hint. There is no error, no alert, and no word about why.
4. A member whose two-factor is known to be off gets the "Club code" box, and no request is sent.
5. When the organizer changes, the club is cleared and the list is read for the new one. A late answer for the earlier one is dropped.
6. The mock answers as the contract above: both roles get 200, for an unverified organizer too, a member on hold of either role gets 404, and an account without two-factor gets 403 before any lookup.
7. The schema snapshot and the generated types have the two new descriptions, and `pnpm api:gen` gives no diff.
8. No text, comment or doc says that only an admin may read the list, or that match managers have to enter the code.

## Files that change

- `app/src/lib/api/schema/open.json` and `app/src/lib/api/generated/open.d.ts`: only the two descriptions from backend#794. See Decisions.
- `app/src/lib/features/organizer/components/club-field.svelte`: the `admin` prop goes. The field reads the list for any member unless `session.mfaEnrolled === false`. Its comment says why a failure gives the code box without a reason.
- `app/src/lib/features/organizer/components/event-dialog.svelte`: no longer passes `admin`.
- `app/src/lib/features/organizer/services.ts`: the comments at the top of the file and on `listClubGrants`.
- `app/src/lib/features/clubs/copy.ts`: `CLUB_CODE_USE` and its comment. New text: "When an organizer you allow creates an Event, it picks the club from a list. Someone who doesn't get the list can enter this code instead."
- `app/src/lib/mocks/events.ts` (`clubGrants`) and the comment in `app/src/lib/mocks/handlers/events.ts`.
- Tests: `club-field*.svelte.test.ts`, `event-dialog.svelte.test.ts`, `services.test.ts` in `features/organizer/`, `mocks/organizer-events.test.ts`, `e2e/organizer-events.spec.ts`.
- `app/AGENTS.md`: one short addition to the Clubs item. `plans/organizer-events/plan.md` and `plans/clubs/plan.md`: a dated decision or a corrected line where the old rule stands.

## Order of work

1. Commit the schema and the generated types.
2. Mock: failing tests for criterion 6 first, then `clubGrants`. Use `membershipOf` and `onHold` from `mocks/organizers.ts`, as `managedOrganizer` does.
3. Field: failing tests first, then the code.
   - In `event-dialog.svelte.test.ts`, whose member is a match manager: the list with a club, picked and sent as `club` in `createOrganizerEvent`; an empty list; a 404 (the "Club code" box, no `alert` role, a typed code still sent); two-factor off with no read. Run the first two for an admin too (`it.each` on the role).
   - In `club-field.svelte.test.ts`, the test "asks a match manager for a club code, and reads no grants" states the old rule, so it goes. Add a late answer for the earlier organizer (criterion 5), unless it passes before the change, in which case keep it as cover and say so.
   - The tests of earlier defects F1 (`club-field-without-two-factor`) and F7 (`club-field-organizer-change`) keep every assertion. Only the `admin` prop goes, and F7 sets `session.mfaEnrolled = false` (and resets the session after) to get the code box it needs.
4. `services.test.ts`: a match manager gets the list. The 404 stays covered by a member on hold.
5. e2e: the match manager picks the club by name, where the test typed its code.
6. Copy, comments and docs.

## Risks

- **Before the backend release** each match manager's read gives a 404. The box must appear quietly. Nothing app-wide reacts to a 404. A 403 `mfa_required` does show the app's two-factor toast, as for an admin today, and only when the app doesn't know yet that two-factor is off.
- **The hold.** The app can't tell it from another 404, so no text guesses.
- **Merge with #939**, which syncs the schema to backend 3ae5e638 and edits other lines of `app/AGENTS.md`.

What this doesn't do: it doesn't show a club's name on an existing Event, and it doesn't check the club before saving.

## Proof

| Criterion | Proof |
| --- | --- |
| 1 | `event-dialog.svelte.test.ts` for both roles, `e2e/organizer-events.spec.ts` |
| 2, 3, 4 | `event-dialog.svelte.test.ts`, `club-field*.svelte.test.ts` |
| 5 | `club-field-organizer-change.svelte.test.ts`, `club-field.svelte.test.ts` |
| 6 | `mocks/organizer-events.test.ts`, `services.test.ts` |
| 7 | `pnpm api:gen`, then no diff |
| 8 | A search of `app/`, and the reviewers |

The live drive signs in as the made-up match manager on the mocks: the list with a club, an Event created with it, a member on hold (404, set with `window.__openMock.edit`), two-factor off, an empty list, and an organizer with one club against another without, at 320px and 1280px in both themes.

## Decisions

- 2026-12-23: the snapshot takes only the two descriptions of backend#794, not the backend's whole document. The whole document also has changes from other issues (`rating_change` on a player's matches, new community chart fields, the data export's version), which break 17 type checks here. #939 brings and handles all of them. The two edits touch different lines: merged together, they give the backend's document at 451b7432 exactly (checked with `git merge-file`). Whichever of the two pull requests merges second updates from `main` and runs `pnpm api:gen` again.
- 2026-12-23: the field doesn't know the member's role at all. The backend decides who gets the list, so the app has no rule to keep in step.
- 2026-12-23, while implementing: the late answer test passes on the old code for an admin, so it is cover. It fails when the check for the newest read is taken out. Five more component tests open the dialog as a match manager and gave the list no answer, because nothing read it: they now answer with an empty list (`event-dialog-hidden-field-error`, `event-dialog-memberships-refresh`, `organizer-events-created-toast`, `organizer-events-reload` and `organizer-events-reload-page`). No assertion changed in them.
- 2026-12-23: the Privacy Policy needs no correction. The backend's inventory now says that both roles may read which clubs allow the organizer, and version 28 doesn't say who on the organizer's side sees that list (it only says that an admin gets a notice when a club allows the organizer or stops). A comment on frontend#778 offers a sentence for it.
