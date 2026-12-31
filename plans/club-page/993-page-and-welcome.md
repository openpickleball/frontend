# Plan: the club page and its welcome (issue #993, PRs 2 and 3)

Risk tier: High. It changes the guard and what `next` carries through sign in and sign up, replaces what an existing address shows, and has UI that a unit test can't fully exercise.

Domain skills: none apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The sign-in code is the app's own client of allauth, and nothing in the backend changes, so `django-allauth` doesn't apply. `frontend-design` and `impeccable` don't apply either: the page uses the app's existing patterns. `superpowers:test-driven-development` is invoked.

These are PRs 2 and 3 of `plan.md` in this directory, in one pull request, because PR 2 can't merge alone: without the page, a player who signs in from the welcome lands on not found. It says `Refs #993`.

## Acceptance criteria

The welcome:

1. A visitor who is plainly signed out sees the welcome at `/clubs/{code}`, with no nav. It has the line "Club pages are only for signed-in players." in place of the one about player profiles. It is the same for a real, an unknown, a taken down and a malformed code, and no request has the code in it.
2. Everyone else who isn't signed in goes to Sign in, as at a player's link (`welcomeVisitor`).
3. Sign in and Create account on the welcome lead back to the club, also through each other. Only a well-formed club address is carried, built again from its code. A sign out never carries it, and Create account on Sign in drops it after a session that ended here or a sign out here.
4. Check your email says how to get back to the club, after a sign-up by email and by provider.
5. `/clubs/new`, `/clubs/{code}/manage`, `/admins` and `/organizers` stay guarded, and `/clubs/invites/{key}` keeps every rule it has.

The page, for a signed-in player at `/clubs/{code}`:

6. It shows the initials, the name as the `h1`, the city and region when there are any, and "OPEN hasn't verified this club.". Its trail is Home › {club}, and the nav marks Home.
7. An unknown code and a taken down club give the app's not found page, with no word about which. A failed read says so with Try again.
8. Share opens the share menu with the text "A pickleball club on OPEN" and `https://app.openpb.org/clubs/{code}`, or copies the link where the device can't share or its share menu failed. The club's name is never in it.
9. An admin of the club, and nobody else, has "Manage club", which opens `/clubs/{code}/manage`. Without a good read of the account's clubs it is left out.
10. "Report this club" sends one of the backend's five fixed reasons. 201, 409 and 404 each replace the button with a sentence for the rest of the visit. A 429 says when to try again, and any other failure keeps the dialog open with an alert. It doesn't show for the club's admins or for an account known to have no player profile.
11. An admin of a taken down club reads on the page and on `/manage` that OPEN took the page down. Nothing mentions a report. The page has no Share then.
12. Nothing on the page is empty, "coming soon", or about members, rankings, matches or a picture.
13. It works at 320px with 200% text, with the keyboard only, in both themes, in the standard and the Simple layout, with no axe or policy violation.
14. `ReportOrganizer` and the invite for a friend behave exactly as before.

## Files that change

Under `app/` unless said.

- **Schema.** `src/lib/api/schema/open.json` from the backend's `origin/main` (`git -C <backend> show origin/main:openapi/openapi.json`), formatted, then `pnpm api:gen`. It brings operations of later PRs. Mocks get the new required fields: `club_visibility` with the same value as `home_club_visibility`, and `picture`, `taken_down`, `member_count` (0) and `is_member` (false) on clubs. PRs 5 and 9 make those real.
- `src/lib/features/auth/session.svelte.ts`: `ClubProfile` leaves `picture` and `taken_down` optional, only so that made-up clubs can leave them out.
- **Codes.** `src/lib/domain/codes.ts`: the type `club` (C, 8 characters) and `parseClubCode`. The three fixture codes and those of clubs made in the mocks become valid with `buildCode`. A made code can't use the letters MOCK, because O isn't in the alphabet. Tests and the README that have an old one typed in use the constants. A made-up code in a unit test that nothing parses can stay.
- **Guard.** `src/lib/features/auth/guard.ts`: `isGuardedPath` lets `/clubs/{one part}` through, with or without a slash at the end, but not `/clubs/new` or `/clubs`. `clubNext` beside `profileNext`. `keepNext` carries either, and its option `profile` becomes `shared`. `/clubs/invites` with no key then gets the welcome, as any malformed code.
- `profile-welcome.svelte`: a `page` prop, `player` or `club`, never the code. `check-email.svelte`: `toProfile` becomes which of the two the player is on the way to, with the club's sentence in `forms.ts`: "To see the club, come back to this page to sign in. You can also open its link again." `signup-form.svelte` and `provider-callback.svelte` pass it. The comments and `index.ts` follow.
- **Route.** `src/routes/clubs/[code]/+page.ts` gives `welcome` from `welcomeVisitor`, and `+page.svelte` shows the welcome or the page, as `players/[code]` does. It no longer uses `sendOn`, `leaveOnClubLoss` or `club-load.ts`, which stay for the admin pages. A new page is mounted for another code or account.
- **The page.** `src/lib/features/clubs/`: `components/club-page.svelte`, and `club-view.svelte.ts` for its state. The view reads `GET clubs/{code}` itself, never `session.clubs`, and at the same time waits for `settledClubs()` and the player's own code (`ownPlayerCode`), so nothing moves once the page shows. A failure of either of those two never hides the page. Whether the account is an admin of the club is yes, no or unknown, worked out once when the page loads: unknown when the clubs were never read or their last read failed, also when the app still has older ones. Manage club shows only for yes, and the report only for no. With an unknown player the report stays. A late answer for another code or account does nothing.
- **Share.** The logic of `Invite` (share, or copy where there is no menu or it failed, and the text to copy by hand) moves to a class in `src/lib/ui/`, used by `Invite` and by the club. `Invite`'s tests don't change. The club copies the link only, and says "Link copied.".
- **Report.** The body of `ReportOrganizer` (dialog, states, focus, late answers) becomes `ReportSection` in `features/organizer-reports`, which gets its texts, its key and its send from the caller. `ReportOrganizer` keeps its props, and its tests don't change. `ReportClub` in `features/clubs` is the second caller. It shows only when the account is known to be no admin of the club, so an ordinary player whose clubs could not be read gets no report on that visit. `ReportPictureDialog` stays as it is: PR 9 takes it apart.
- **Taken down.** A callout on the page and on `manage-club-page.svelte`. The refusal `club_taken_down` of an edit, an invite and a grant shows the backend's message. `src/lib/api/errors.ts` replaces the message of most conflicts with its own, so it lets this one through. `manage-club-page.svelte` reads `session.clubs`, which can be older than the club's own page. So when `ClubView` has read the club, it passes on whether OPEN took it down (`noteTakenDown`, which never adds a club and leaves a read that is out alone). Only that field, because the app never changes it itself: an edit can land after the page's read was answered, and the read's name and place would undo it. And a 409 `club_taken_down` reads the clubs again. A removal of an admin never reads them, as before. Accepted: `/manage` opened from Organize with an old list has no notice until a visit to the club's page, a refusal or a reload.
- `src/lib/ui/app-shell/nav.ts`: Home is current on `/clubs/{code}`, never on `/clubs/new`.
- **Mocks.** `clubs.ts`, `handlers/clubs.ts`, `handlers/events.ts`, `store.ts`, `validation.ts`: `report_club` in the backend's order (the limit of 5 a day, 422, 404, 409 `report_open`), and `takenDown` on a mock club, which only its admins can then read.
- **First download.** `vite.config.ts`: `loading-state` and `skeleton` join the `ui` file that every page gets. With the new code, Home came to 228.2 KB. Both were small files of their own on nearly every page, and compress better together with the others. Home is then 227.3 KB and Sign in 201.9 KB. The few pages without them, which only send the player on, get about 1 KB more.
- `src/lib/features/matches/components/match-details.svelte`: only the comment on why a Club's name is no link.
- **Docs.** `site/AGENTS.md`: a club's link shows the welcome too, so "Matches are permanent" shows there. `app/AGENTS.md`: the paragraphs on a player's link, the links between Sign in and Create account, Clubs, `sendOn`, the nav, breadcrumbs, and the list of pages in the large text check. `app/README.md`: the club codes. `plans/clubs/plan.md`: criterion 5 and the last decision. `plans/club-page/plan.md`: PRs 2 and 3 ticked, and "What the backend gives", which still lists merged parts as missing.

## Texts

- The line under the name: "OPEN hasn't verified this club."
- Taken down: "OPEN took this club's page down. Only its admins can see it."
- Section: "Something wrong with this club?" and "You can report it to OPEN Moderators, for example if its name is offensive or it isn't a real club." Button: "Report this club".
- Reasons: "It pretends to be another club", "It's a duplicate of another club", "Its name is offensive", "It isn't a real club", "Something else".
- Note: "The club's admins never learn that it was reported. A report doesn't change anything by itself. OPEN Moderators review it and decide what to do."
- After: "You reported this club. OPEN Moderators will review it.", "You already have an open report on this club. OPEN Moderators will review it." and "This club can't be reported now."

## Order of work

1. Schema, mocks and valid club codes, with their tests. Every existing test passes.
2. `clubNext`, `keepNext`, the guard, the welcome and Check your email.
3. `ReportSection` and the share class, with the existing tests unchanged.
4. The page, its route, the nav and Manage club, then the report and the taken down callout.
5. e2e, then the docs.

## Risks

- **The guard (riskiest).** Letting one address under `/clubs` through must not open an admin page or change an invite's rules. Tests cover each address, with a slash at the end too.
- **An open redirect.** `clubNext` builds the address from a parsed code, so nothing typed is carried. It gets the same list of refused values as `profileNext`.
- **Two shared refactors.** `ReportOrganizer` and `Invite` have careful rules for late answers and focus. Their tests are the proof and must not be edited.
- **The first download.** Home is 227.9 KB of its 228 KB, and Sign in 202.3 KB of its 203 KB (measured on 5861dce9). The guard, the code type, the welcome's words and the nav rule can add to both. If one goes over, make something smaller or load it later, and don't raise a limit.
- **The backend's release.** Production has no `report_club` yet (checked 2026-12-29), and answers 404. The page would then say that the club can't be reported. So the app release with this comes after the backend's.

Left out on purpose: the number of members (PR 5) and the picture (PR 9), although the backend has both by now, because joining and uploading come with them.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 2 | Component test of the welcome, route test of the load, and `e2e/club-welcome.spec.ts`, modelled on `profile-welcome.spec.ts` |
| 3, 4 | `guard-club.test.ts`, modelled on `guard-profile.test.ts`, `check-email` tests, and an e2e like `signup-profile-link.spec.ts` that ends on the club |
| 5 | Guard tests per address, and the existing invite tests, unchanged but for one address in the list of guarded pages in `guard-invite.test.ts`: `/clubs/{code}` became an admin page's address, because the club's own page is no longer guarded |
| 6 to 9, 11, 12 | Component tests per state, `app-shell.test.ts`, `e2e/club-page.spec.ts`, `e2e/breadcrumbs.spec.ts` |
| 9, 10, with no good read of the clubs | `club-page.svelte.test.ts`, red first: "expected [ <button> ] to have a length of +0 but got 1" for the report, and the same with an `<a>` for Manage club |
| 10 | Component tests per answer, a test that the labels cover the schema's reasons, mock tests in the order of refusals |
| 11, while the app is open | `club-view-kept.svelte.test.ts` (red first: the clubs kept the old `taken_down`), `club-view-edit.svelte.test.ts` (red first: the old name and place came back over an edit) and `services.test.ts` (red first: "expected [] to have a length of 1", no read of the clubs), `edit-club-taken-down.svelte.test.ts` for the open dialog, and `e2e/club-page.spec.ts` |
| 13 | The page in `large-text`, `steady-loading`, `read-once` and `focus-clear-of-bars`, and axe in both themes. `e2e/club-report-long-name.spec.ts` for the report dialog with a long word in the club's name (red first: 271px too wide at 200% text) |
| 14 | The existing tests of both, unchanged |

`back-while-sent-on.spec.ts` loses its club cases, and `club-send-on.svelte.test.ts` goes, because the page no longer sends anyone on.

The live drive, with the mocks, in both themes at 320px and 1280px: signed out to the welcome, through Sign in and through Create account back to the club; the page as a player, an admin, an account with no player, and in Simple view; an unknown code, a failed read, a taken down club; each report answer; Share and copy; an invite link, signed out.

Approved by Brad on 2026-12-29, as one pull request for PRs 2 and 3, with the taken down notice, the two shared parts, and no member count or picture yet.

Measured on the default branch (5861dce9): "the same page for every code" is about a page that doesn't exist there. Today `/clubs/{code}` sends a signed-out visitor to Sign in with the address in `next`, for any code (`clubs-route.test.ts`, passing). The same assertion about a player's link passes today (`e2e/profile-welcome.spec.ts`, "every code gets the same page"), and the new test follows it. No planned test asserts that a phrase that exists today is absent.

Baseline there: `pnpm check` has no errors, `pnpm test` passes 1193 files and 12422 tests, and `pnpm check:size` is within both budgets.
