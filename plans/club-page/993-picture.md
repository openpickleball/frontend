# Plan: The club's picture (issue #993, PR 9 of `plan.md`)

**Status:** approved by Brad on 2026-12-29

Risk tier: High. It adds an upload that can show people, and takes two shared picture components apart that every player uses today. It also adds stateful UI (crop, late answers, refusals) that unit tests can't fully exercise, across features and mocks.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke in the live drive (file input, two dialogs, focus after a removal).
- humanizer: invoke for the new sentences.
- context7: only if a library API is needed that the app doesn't use yet. None is planned.
- frontend-design, impeccable, dataviz: not applicable. The app's own parts and tokens are reused.
- Django, allauth, Ninja, Celery, Brevo, Expo, React: not applicable. Nothing there changes.

## Acceptance criteria

1. An admin of a club with two-factor adds a picture on `/clubs/{code}/manage`: choose a JPEG, PNG or WebP file, crop it to a square, save. The picture shows there at once, and in the header of the club's page.
2. The same admin can change it and remove it. A removal asks first, and the initials show again.
3. Next to the upload, the page asks for a logo or a photo of the place, not of people, and says that every signed-in player can see it.
4. An account known to have no two-factor gets no picture controls, only the notice that `/manage` shows today. A 403 `mfa_required` to a change shows that notice too.
5. While OPEN has the club's page down, an admin can remove the picture and can't add or change one.
6. Each refusal has its own words: a file that can't be used (413, 422), the day's limit with when to try again (429 to an upload; a removal has no limit of its own, so it gets the general words), uploads blocked by a moderator (409 `picture_upload_blocked`, and Add and Change go for that visit), taken down, and storage not available (503). None mentions a report. A 404 reads the clubs again. When the account is no admin of the club any more, `/manage` becomes the not found page, as after a refused edit of the name. While the clubs still list it, or can't be read, the section says that you may not be an admin any more. (Brad accepted this on 2026-12-29, after the check in a browser. The criterion first asked for words of its own in both cases.)
7. With no clear answer, the clubs are read again and decide what shows. The page says that it can't tell, never that nothing was saved.
8. A late answer for another account or club changes nothing. A picture change never puts an older name or place back.
9. The club's page shows the picture in the header, and the initials when there is none, while it loads, or when its address answers 404.
10. While there is a picture, "Something wrong with this club?" also has "Report picture", with the backend's five reasons. Who gets it follows "Report this club": not the club's admins, not an account with no player, not while it isn't known who the admins are. It stays after the club itself was reported.
11. The picture section on Profile details and "Report picture" on a player's profile behave exactly as before.
12. It works at 320px with 200% text, with the keyboard only, in both themes, in the standard and the Simple layout, with no axe or policy violation.

## Files that change

Under `app/src/lib/` unless said.

- **Shared section.** `features/players/picture-section.svelte` (new) gets the body of `ProfilePictureSection`: the avatar, Add, Change and Remove, the file input, the decode, the crop dialog, the confirm and focus. Its props: the title, the name for the initials, the picture, `mayUpload`, `busy`, `error`, `onupload`, `onremove`, `onclear`, the texts of the confirm, the id of the Add button, and an optional hint, `cropTitle` (the crop's title) and `notice` (a snippet shown in place of the error, for the club's two-factor notice). `PictureCropDialog` gets `title` and `onclosed`, so focus goes to the message once the crop has gone. `ProfilePictureSection` keeps its `store` prop and only passes these on.
- `features/players/picture-crop-dialog.svelte`: an optional title ("Crop your picture" stays the default).
- `features/players/services.ts`: the multipart body moves to one helper that both uploads use. `features/players/index.ts` exports what clubs need.
- **Shared report.** `ReportPictureDialog` keeps its props. Its body moves to `report-picture-form-dialog.svelte`, which gets its reasons, note, sign in address, words for a 409 and its send from the caller.
- **Clubs.**
  - `features/clubs/picture-services.ts` (new, so the other session's branch and this one don't meet in `services.ts`): `uploadClubPicture`, `removeClubPicture`, `reportClubPicture`. The first two follow `updateClub`: `forThisAccount`, a read of the clubs after a 404, a 409 `club_taken_down` or no clear answer. On success only `picture` is taken into `session.clubs` (`takeClub` with the club the app has now), so an edit that landed meanwhile stays. `services.ts` exports `readAgain` for it. The other way round, `updateClub` there keeps the picture the app has when it changed while the edit was out, because the edit's answer can be older. Otherwise it takes the answer's, which can hold another admin's newer picture.
  - `features/clubs/club-picture.svelte.ts` (new): busy, the error, `blocked`, `needsTwoFactor` (until the next change), and whether the crop dialog should close. It closes after a refusal about the club or the account (403, 404, 409) and after no clear answer (a lost connection, or a 5xx other than 503), so the message shows in the section. After a 413, 422, 429 or 503 it stays open with the message, as a player's own does. A 503 to a removal is no clear answer, because the API lists none there. Before each change is sent, it stops when the page is gone, or when `stillSameAccount()` says that another account is signed in: nothing is sent, and nothing is said. When that check fails, nothing was sent either, so the crop stays open, and the words are the general ones (`notSentProblem`), never those for no clear answer.
  - `components/club-picture.svelte` (new): the section on `/manage`, right after Details. `manage-club-page.svelte` shows it. When the app learns from a refused change that the account has no two-factor, the section goes, with an open dialog. Focus that was in what went then goes to the page's own two-factor notice, and focus anywhere else stays.
  - `components/report-club.svelte` and `features/organizer-reports/components/report-section.svelte`: an optional `more` snippet at the end of the section, in both its states, for "Report picture".
  - `components/club-page.svelte`: `picture` to `ProfileHeader`, which already takes one.
  - `picture-copy.ts` (new, for the same reason): the words below.
- **Mocks.** `club-pictures.ts` and `handlers/club-pictures.ts` (new), `clubs.ts`, `store.ts`, `validation.ts`, `data-export.ts`: upload, remove, serve and report, in the backend's order. Upload: the limit (10 a day), no file (422), two-factor (403), not an admin (404), taken down or blocked (409), too large (413), not a picture (422). Report: the limit (5 a day), 422, 404, 409 `picture_report_exists`. Pictures are the made-up SVGs of `mock-pictures.ts`. No fixture club has one at first, so existing tests don't change.
- **Docs.** `app/AGENTS.md`: the items on profile pictures, Clubs and the club's page. `plan.md` here: PR 9 ticked, and the picture's row in "What the backend gives". The Privacy Policy wording is on frontend#778 already, and no cookie, storage name or script is added.

## Words

- Section: "Club picture". Hint: "Use the club's logo or a photo of the place, not of people. Every signed-in player can see it."
- Buttons: "Add a picture", "Change picture", "Remove picture". Crop title: "Crop the picture".
- Confirm: "Remove the club's picture?" and "The club's initials will show in its place."
- Blocked: "OPEN Moderators have stopped picture uploads for this club."
- No clear answer: "We can't tell if that worked. The club shows here as OPEN has it now.", or when the clubs can't be read either: "We can't tell if that worked. Open this page again to check."
- Reasons: "Sexual content", "Violence or hate", "It isn't this club", "It shows a person who shouldn't be in it", "Something else".
- Note: "Your report goes to OPEN Moderators. The club's admins never learn that the picture was reported."
- 409 on a report: "You already have an open report on this club's picture. OPEN Moderators will review it."

## Order of work

1. Take the picture section and the report dialog apart. The existing tests pass, unedited.
2. Mocks, with tests of the order of refusals.
3. Services and `club-picture.svelte.ts`.
4. The section on `/manage`, then the header, then Report picture.
5. e2e, then docs.

## Risks

- **The two shared parts (riskiest).** Both have careful rules for late answers, focus and freeing the bitmap. Their existing tests are the proof and must not be edited.
- **The other session's branch, `issue-993-club-members` (PRs 4 to 6).** It changes `club-page.svelte`, `club-view.svelte.ts`, `copy.ts`, `services.ts`, the club mocks and `app/AGENTS.md` too. Whichever lands second rebases. So new code goes in files of its own where it can, and `club-view.svelte.ts` isn't touched. That branch landed first (#1015), and this one was rebased on it. The page now reads the club again after a join, a leave or a home club, so the header and Report picture follow that read, and stay as they are when it fails. A player's own clubs (`GET me/clubs`, and the answer to a join) have the picture too, so the mocks give it there. The app doesn't show it there yet.
- **Home's first download.** 227.5 KB of 228 before this change, and `ReportPictureDialog` is part of it. If it goes over, make something smaller or load it late. Don't raise the limit.
- **The backend's release.** Its latest one, v0.3.0 (2026-12-27), has no club pictures: an upload gives a 404 there. So the app release with this comes after the backend's, as for PR 3.
- **An old picture on `/manage`.** It shows the club from `session.clubs`, so a picture that another admin replaced or a moderator removed meanwhile shows as the initials, with Change and Remove, until the clubs are read again. Accepted: both buttons still work.

Left out on purpose: the picture in lists of clubs (Organize, and Your clubs in PR 10) and in other places that name a club.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 2, 3 | Component tests of the section, and `e2e/club-picture.spec.ts`: add, change, remove, and the header after each |
| 4, 5 | Component tests on `/manage` with no two-factor, a 403, and a taken down club |
| 6, 7 | Service and state tests per answer, and a component test that the crop dialog closes or stays |
| 8 | State tests: another account, before the change is sent and after, an unmounted page, an edit that lands during an upload, and a picture change that lands during an edit |
| 9 | Component test with a picture, with none, and with an address that fails |
| 10 | Component tests for each viewer, a test that the labels cover the schema's reasons, and an e2e of a report |
| 11 | The existing `profile-picture-section*`, `picture-crop-dialog*`, `profile-store-picture*` and `report-picture*` tests, unedited |
| 12 | `/manage` with the crop dialog and the report dialog in `large-text`, and axe in both themes |

The live drive, with the mocks, in both themes at 320px and 1280px: add, change and remove; each refusal; a lost answer; a taken down club; no two-factor; the club's page as a player and as an admin; a report, then a second one; Simple view; Profile details and a player's profile for the shared parts.

No planned test asserts that two inputs behave alike or that a phrase that exists today is absent, so nothing had to be measured on the default branch.

Baseline on 06536a87: `pnpm test` passes 1205 files and 12606 tests. `pnpm check:size`: Sign in 201.8 KB of 203, Home 227.5 KB of 228.
