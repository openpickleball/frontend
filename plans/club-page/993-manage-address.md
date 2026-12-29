# Plan: move a club's admin page to its own address (issue #993, PR 1)

Risk tier: High. It changes an address that exists, and history behavior that a unit test can't fully exercise, in more than a few files. No permission, guard rule, API call or stored value changes.

Domain skills: none apply. The app is Svelte 5, and `app/AGENTS.md` has its rules. The Django, React, Expo and email skills are for other stacks. No new UI is designed.

This is PR 1 of `plan.md` in this directory. It says `Refs #993`, because the issue stays open for the other nine.

## Acceptance criteria

1. `/clubs/{code}/manage` is today's admin page: the same content, dialog, load, not found page, 503 with Try again, and loss of access while it is open. An admin can do everything they can do today.
2. `/clubs/{code}` sends an admin of the club on to `/clubs/{code}/manage`. It replaces its own history entry, so Back never lands on it, and Back or Forward pressed meanwhile wins and loses no entry.
3. `/clubs/{code}` answers everyone else as today: not found with no request about the club, Sign in for a signed-out visitor (who comes back to it), and the 503 when the clubs could not be read.
4. Every link to the admin page goes straight to `/manage`: the Clubs section of Organize, the end of Create a club, the end of a club's invite, and "Club" in the trail of Admins and Organizers.
5. The trail of the admin page is Organize › Club, and of the two pages under it Organize › Club › Admins or Organizers. Their own addresses don't change.
6. The nav marks Organize on `/clubs/{code}/manage`, `/admins` and `/organizers`, and not on `/clubs/{code}`. `/clubs/new` still marks Settings.
7. The docs say where the admin page is.

## Files that change

Under `app/` unless said.

- `src/lib/domain/routes.ts`: `clubManage: '/clubs/[code]/manage'`. `club` stays.
- `src/routes/clubs/[code]/manage/+page.svelte` and `+page.ts` (new): what `[code]/+page.svelte` and `+page.ts` have today, with the relative imports changed.
- `src/routes/clubs/[code]/+page.svelte`: keeps `leaveOnClubLoss`, and calls `sendOn` with the address of `/manage`, with the club's code as the backend writes it (`session.clubFor(code)`), or null while the account is no admin. It shows the h1 "Club", its title and `LoadingState` (`variant="page"`), as `src/routes/matches/+page.svelte` does. `+page.ts` stays: `club-load.ts` decides.
- `src/lib/features/clubs/`: `components/club-page.svelte` and its test become `manage-club-page.svelte` and `manage-club-page.svelte.test.ts`, and the export `ManageClubPage`. This leaves the name `ClubPage` for PR 3. `CLUB_LOADING` is exported for the route. Links in `clubs-section.svelte`, `create-club.svelte`, `accept-club-invite.svelte` and `club-list-page.svelte`. Comments in `index.ts` and `copy.ts`.
- `src/lib/ui/app-shell/nav.ts`: `isCurrent` marks Organize on the three admin pages of a club only. Its comment follows.
- Tests at the new address: `clubs-route.test.ts`, `clubs-unread.test.ts` (both also keep `/clubs/{code}`), `club-page-loss.svelte.test.ts` (it renders the manage page), `routes.test.ts`, `app-shell.test.ts`, `account-tab.svelte.test.ts`, `organize-roles.svelte.test.ts`, the clubs feature's component tests, `e2e/clubs.spec.ts`, `e2e/club-invite.spec.ts`, `e2e/breadcrumbs.spec.ts`, `e2e/back-while-sent-on.spec.ts`.
- Docs: `AGENTS.md` (the Clubs paragraph, and the list of pages that call `sendOn`), `README.md` (the mock accounts for clubs), `plans/clubs/plan.md` (criteria 1, 4, 6 and 7), `plans/club-page/plan.md` (PR 1 ticked, the status, and the answers to its questions).

## Order of work

1. The route, the rename and `ROUTES.clubManage`, with the route tests.
2. `/clubs/{code}` sends an admin on, with a component test: an admin goes to `/manage` once with `replaceState`, and an account that is no admin goes nowhere.
3. The four links and the nav, tests first.
4. The e2e specs, with the Back tests.
5. The docs.

## Decided

Brad approved this plan on 2026-12-28, with the recommended answers to questions 5 to 10 of `plan.md`: 5a, 6a, 7a, 8a, 9a and 10a. Questions 1 to 4 were answered the same day on backend#884: 1a, 2a, 3a and 4b. `plan.md` records all ten in the docs step.

## Risks

- **Back while the page starts (riskiest).** The other pages that send on read whose page it is after they mount. This one's load waits for the clubs. SvelteKit doesn't listen for Back until its first navigation ends, so a press then is replayed by `src/lib/early-back.ts` while `sendOn` also moves. A `redirect` in the load would be shorter. But on a Back or Forward, SvelteKit follows a redirect and writes no history entry, so the admin page would show at `/clubs/{code}`. (Corrected in review: this said that a redirect drops the press. It doesn't, because the navigation keeps its type `enter`.) So it stays `sendOn`, and an e2e test holds `GET /api/v1/clubs` and proves the order. `code.asked` in the shared test can't be used for it, because no code file is asked for until the replay.
- **A missed link** still works through the send-on, so no failing page would show it. The tests check each link's address.
- **The nav on `/clubs/{code}`** marks nothing for the moment before the page goes on. PR 3 gives the page its place in the nav.

Not done here: the welcome and the guard (PR 2), the player's page (PR 3), and any API type or mock.

## Proof

| Criterion | Test |
| --- | --- |
| 1 | `clubs-route.test.ts`, `clubs-unread.test.ts`, `club-page-loss.svelte.test.ts`, `manage-club-page.svelte.test.ts`, and `e2e/clubs.spec.ts` at the new address |
| 2 | The component test of `/clubs/[code]` (`club-send-on.svelte.test.ts`), and `e2e/back-while-sent-on.spec.ts`: no press, Back while the clubs are read, then Forward, and Forward while the clubs are read, then Back |
| 3 | `clubs-route.test.ts` and `clubs-unread.test.ts` on `/clubs/{code}`, and "someone who is no admin of the club gets not found" in `e2e/clubs.spec.ts` for both addresses |
| 4, 5 | The component tests of each link, `e2e/club-invite.spec.ts`, `e2e/breadcrumbs.spec.ts` |
| 6 | `app-shell.test.ts` |

The live drive, with the mocks, in both themes at 320px and 1280px: from Organize to a club, to Admins and up its trail, an old bookmark of `/clubs/{code}` as an admin and as another player, Back after it, and a new club from Settings.

Measured on the default branch: no planned test asserts that two inputs behave alike or that a phrase is absent.

Baseline on the default branch (5c3cdeb4): `pnpm check` has no errors, and `pnpm test` passes 1188 files and 12379 tests.
