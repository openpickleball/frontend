# Let players create a club and manage its admins and organizers (issue #518)

**Status:** done

**Risk tier:** High. It changes who may act for a club (admins, invites, grants), the guard and the address of a one-time invite key. The backend enforces every permission, so the app's part is to keep the key private, send nothing for the wrong account and say only what is true.

**Domain skills:** none apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The Django, React, Expo and email skills are for other stacks.

## Goal

A club decides which organizers may file Events and matches under its name. Today only staff can set up a club. When this is finished, a player can create a club, edit it, invite and remove its admins, and allow or stop organizers, in the app.

## Decided by the maintainer (issue #518, December 13 and 19, 2026)

- Build it for launch. Clubs live in the Events tab, which is renamed **Organize**. There is no separate Clubs tab.
- Organize has an Events section and a Clubs section. The Clubs section lists the clubs the player is an admin of, with a Create a club button.
- The tab shows for organizer members and for club admins, in the tab bar and the side nav.
- A player with neither starts a first club from Settings, next to "Become an organizer".
- The invite email links to `/clubs/invites/{key}`. The key is a secret and gets the same care as an organizer invite's.

Not in scope: a club's grants to partner apps (`grant_club_application` and related), and the public organizer listing (#512).

## What the backend does

Read in the backend's `apps/clubs/club_api.py`, `apps/clubs/club_self_service.py` and `apps/matches/permissions.py`, and in production's OpenAPI document.

- `list_my_clubs` gives each club the account is an admin of, as `get_club` does: `club` (the OPEN Code), `name`, `city`, `region`. It needs no two-factor. So the app needs no second read for a club's page.
- `create_club` needs a verified login email (403) and no two-factor. 409 `create_limit` past the limit.
- Everything else but accepting needs two-factor (403 `mfa_required`, before any lookup). An invite, an admin's removal and both grant changes also need a recent two-factor step (403 `reauthentication_required`). `update_club` and the two lists don't.
- Anyone who is not an admin of the club gets the same 404 as for an unknown club. A club admin has no waiting time as a new member, unlike an organizer's member.
- `update_club`: 409 `name_locked` for a new name once anything names the club. The backend gives one text whatever the reason, on purpose. (Until backend#884 a player's home club could be the reason. Now only an Event or a match that names the club is.) City and region can still change. A field left out is not changed.
- `invite_club_admin`: the same 202 for every address. 409 `open_invites_limit`, 429 past the limit of a day. An invite works once, for 7 days, and stops when the admin who sent it stops being an admin.
- `accept_club_invite`: gives the club. One 404 for every refusal: unknown, expired or used key, another address, an unverified address, an account with no player, a sender who is no longer an admin. 409 `already_admin` uses the invite up.
- `list_club_admins`: `player` (the code, null with no player), `display_name` (null with no player, or for an inactive account) and `you`. Only an admin with a player can be removed. `remove_club_admin`: 409 `last_admin` when no admin with two-factor would be left.
- `list_club_organizer_grants`: each organizer by its OPEN Code and `created_at`, never its name. `grant_club_organizer`: an unknown or malformed code gets the same 404 as a club the account is no admin of, 409 `already_granted`. The organizer need not be verified, and the grant doesn't verify it.
- A match needs the grant each time, also in an Event that names the club already. So a removal stops new Events and new matches under the club's name at once, and everything already recorded stays as it is.
- A club admin can't record, confirm or change a match through that role.

## Acceptance criteria

1. The nav's Events entry is named **Organize** in the tab bar and the side nav, at the same address (`/organizer`). It shows for an organizer member, for a club admin, and for both, and for nobody else. At 320px the five tabs are each 64px or more and no label is cut. It is the current item on `/organizer` and its pages and on a club's admin pages (`/clubs/{code}/manage`, `/admins` and `/organizers`), not on `/clubs/new` or `/organizer/new`, which belong to Settings.
2. The page's title and h1 are "Organize", and every breadcrumb trail and link that named Events as the page names Organize.
3. Organize has an "Events" section (the notices, New Event and the list, then the disputes and held matches, then Your organizers, as today) for organizer members only. A club admin who is no organizer member sees no Events part, and the app asks for no Event, dispute or hold then.
4. Organize has a "Clubs" section for everyone who sees the page. It lists the account's clubs by name with their place, each a link to the club's admin page (`/clubs/{code}/manage`), and has a "Create a club" button. With no club it says so. When the clubs could not be read it says that, with Try again (which reads only the clubs), and doesn't say that there are none. The same goes for the Events part when only the memberships could not be read.
5. Someone who is neither an organizer member nor a club admin gets the same not found page at `/organizer` as today, and at the admin pages of a club they are no admin of. (The club's own address, `/clubs/{code}`, is for every signed-in player since frontend#993, see `plans/club-page/`.) Losing the last role while the page is open takes the page away. Clubs that could not be read are unknown, which is neither: `/organizer` opens and says so in the Clubs section, and a club's admin page says that the clubs could not be loaded, with Try again. A clubs read that is slow or fails never holds up sign in or an organizer's page.
6. Settings has a "Create a club" row right after "Become an organizer", for every player. `/clubs/new` creates a club with a name and an optional city and region, for any signed-in player. Afterwards the Organize tab is there and the new club's admin page (`/clubs/{code}/manage`) opens. Each refusal (unverified email, the limit, a field, too many requests) has its own text. With no clear answer the club may exist, so the clubs are read again and the text depends on what that read finds: a club that was not known before, no new club, or nothing because it failed. "Before" is before the first try with no clear answer, for as long as the form is open, so a later try doesn't call a club missing that an earlier one made. After a failed read Organize opens, also for a player with no role.
7. `/clubs/{code}/manage` shows the club's name, place and OPEN Code with a copy button, and leads to its organizers and admins. An admin changes the name, city and region there. Only what changed is sent, and nothing is sent when nothing changed. After a save with no clear answer the clubs are read again, and the next saves send those fields too until one succeeds, because the backend may hold the first change. Opening the dialog again after a good read of the clubs forgets those fields. A locked name says that OPEN has to change it, and never why. The city and region can be changed then.
8. `/clubs/{code}/admins` lists the admins, invites by email and removes, with the admin's own row as Leave. Every accepted invite gets the same text, which says nothing about the address. The last admin with two-factor can't go, and the page says what to do. After leaving, the player lands on Organize if they still have it, otherwise on Home, and never on a not found page.
9. `/clubs/{code}/organizers` lists the allowed organizers by OPEN Code with the date, allows one by its code and stops one. The confirm for stopping says that new Events and matches under the club's name stop, and that matches already recorded stay as they are. An unknown code says so at the field.
10. An organizer's OPEN Code shows on its "Your organizers" row, since a club needs it and the app showed it nowhere else then.
11. Invites, removals and grants ask for a recent two-factor step through the existing prompt. An account known to have no two-factor sees what needs it and the link to set it up, and no list is asked for. A page opened by its address doesn't wait for the two-factor state, so it can ask for its list once before that is known. The backend refuses that read, and the page ends on the same link.
12. `/clubs/invites/{key}` accepts a club's invite by a press only, one at a time, never by opening, a sign in or an agreements accept. It has everything the organizer's invite page has: no Referer (also for the calls of the page load), `next` through sign in, sign up and sign out, no history entry left behind, no shell nav, no request for another account than the one on the page, and the same treatment of an unclear answer and of a 404. One text for every 404.
13. No text says or suggests that a club admin can record or confirm matches, that a club or its organizers are verified by a grant, or why a name is locked. No text hints whether an address has an account, is an admin or was invited.
14. A late answer does nothing for another account, as on the organizer pages. A 404 on a removal reads the list again and decides.
15. The mocks cover every operation above with the backend's order of refusals, and an organizer's club picker follows the grants made here. Everything made up.
16. Every new page works at 320px and with the keyboard only, has no axe violation and no policy violation, in both themes.

## Files that change

All under `app/src/` unless said.

**Schema.** `lib/api/schema/open.json` and `lib/api/generated/`: copy the backend's `origin/main` document (`git -C <backend> show origin/main:openapi/openapi.json`), format it, then `pnpm api:gen`. It also brings operations this issue doesn't use. `OrganizerMembership` and others must still type-check.

**Session.** `features/auth/session.svelte.ts`: `clubs: ClubProfile[] | null`, `clubsFailed`, `clubsHeld` (cleared in the same places as the three for organizers). A failed read keeps the clubs the app had and turns an empty list into null, so null is unknown and an empty list always means none, `isClubAdmin`, `isAdminOfClub(code)` and `canOrganize` (either role). `features/auth/account-state.ts`: the clubs have their own read, `loadClubs`, with its own promise in flight. `loadAccountState` starts it and doesn't wait for it. `settledClubs` waits for, or tries again, only the clubs. A failure of one list never changes the other, or the two-factor state. `takeClub(club)` and `dropClubsRead()` like the two for memberships, with their own read counter, so taking a club never drops a memberships read and the other way round. `settledMemberships`, `organizerMemberships`, `noMembership` and `accountStateRead` stay as they were, for the memberships alone. `noClub()` is for a club's page: the agreements 403, a 503 (`CLUBS_UNREAD`) after a failed read, or the 404. `routes/+error.svelte` shows that 503 with Try again. Comments follow.

**Guard.** `features/auth/guard.ts`: `/clubs` is guarded, and both invite addresses count as an invite everywhere `isInvitePath` is used. `domain/routes.ts`: `clubNew`, `club`, `clubAdmins`, `clubOrganizers`, `clubInvite`. `features/auth/forms.ts`: `INVITE_IN_EMAIL` fits both kinds ("Your invite is not lost: ...").

**Nav.** `ui/app-shell/nav.ts` (`ORGANIZER_ITEM` becomes the Organize entry, `isCurrent` covers `/clubs`, `/clubs/new` is a Settings page), `app-shell.svelte`, `side-nav`, `tab-bar.svelte`: the prop says "has Organize", not "organizer". `routes/+layout.svelte` passes `session.canOrganize`, and `BACKGROUND_READS` gets `/api/v1/clubs`.

**Organize page.** `routes/organizer/+page.ts` and `+page.svelte`, `features/organizer/copy.ts`, `trail.ts`, `members-copy.ts` (Go to Organize), the results pages' "Back to Events", `components/organizer-events.svelte` (now inside a section, so its loading state is the `list` variant), `your-organizers.svelte` (the OPEN Code). The load reads the memberships first and waits for the clubs only when there are none. `routes/organizer/leave-on-loss.svelte.ts` moves to where club pages can use it, or gets a sibling with the same rules for clubs.

**Clubs.** `features/clubs/` (new): `index.ts`, `services.ts`, `copy.ts`, the create form's state, and the components: `ClubsSection` (Organize), `CreateClub`, `ClubPage` with the edit dialog, `ClubAdminsPage`, `ClubOrganizersPage`, the confirm for a removal, `AcceptClubInvite`. It uses what the organizer feature already has (`ListPage`, `DoneNotice`, `TwoFactorNeeded`, `AccountChanged`, the same-account and step-up helpers) through `features/organizer/index.ts`. `features/organizer` never imports `features/clubs`.

**The invite card.** One card for both kinds: take the shared part of `accept-invite.svelte` into a component that gets its texts, its reads and its accept from the caller. The organizer's page must behave exactly as before, and its tests stay as they are, but for the renamed button and one list of calls in `members-services.test.ts`: reading the account's state starts a read of the clubs too.

**Routes.** `routes/clubs/new`, `routes/clubs/[code]`, `routes/clubs/[code]/admins`, `routes/clubs/[code]/organizers`, `routes/clubs/invites/[key]` with its layout. `routes/settings/+page.svelte`: the row.

**Copying the code.** `features/players/code-strip.svelte` is typed for a player's code. It only needed a wider type and an optional test id, so a club's page uses it.

**Mocks.** `mocks/clubs.ts` and `mocks/handlers/clubs.ts` (new), fixtures, validation, store: clubs with admins, grants and invites, kept until a reset. Use new made-up accounts for club admins, so no existing account changes its nav, with at least: an admin of two clubs with two-factor and a player, a second admin of one of them with no two-factor, and an account that is both an organizer member and a club admin. One invite to `player@example.com` from the start (`MOCK_KEYS.clubInvite`). `clubGrants` of `mocks/events.ts` and `get_club` read the same clubs and grants.

**Docs.** `app/AGENTS.md`, `app/README.md` (the mock accounts), and this plan.

## Order of work

1. Schema and mocks, with the mocks' tests.
2. The session's clubs, the guard and the nav, with the rename.
3. The Organize page and the OPEN Code on Your organizers.
4. The create page and the Settings row.
5. The club's page with the edit.
6. Admins, then organizers. (4 to 6 are one commit: the club's page links to the pages under it.)
7. The shared invite card, then the club's invite.
8. e2e (`e2e/clubs.spec.ts`, `e2e/club-invite.spec.ts`, `e2e/breadcrumbs.spec.ts`), then the docs.

## Texts

`{club}` is the club's name. Change one only when it turns out untrue or doesn't fit, and then here too.

- Settings row: **Create a club**, "Choose which organizers can use its name".
- Create page, before the form: "A club is a place or a group that plays together. You create it here and become its admin." and "As an admin, you choose which organizers can run Events and record matches under the club's name. Being a club admin doesn't let you record matches yourself." Fields: "Club name" (hint: "Every signed-in player can see a club's name, city and region."), "City (optional)", "State or region (optional)". Button: "Create club". Toast: "Club created". With no clear answer the clubs are read again. They have a new one: "We can't tell if the club was created. Check Organize before you try again." They have none: "No answer came back, and the club isn't in your list. Wait a moment, then try again.", or after a server error "Something went wrong, and the club isn't in your list. Wait a moment, then try again." They could not be read: "We can't tell if the club was created. Reload this page before you try again. If the club was created, it's under Organize."
- Clubs section, empty: "No clubs yet" and "Clubs you are an admin of show here."
- Club page: sections "Details" (with Edit), "Organizers" and "Admins". Under the OPEN Code: "When an organizer you allow creates an Event, it picks the club from a list. Someone who doesn't get the list can enter this code instead." That is what the Event form does (changed 2026-12-23, frontend#895: until then only the organizer's admins had the list). An account with no two-factor sees the details, the notice and no way to the rest.
- Locked name: "This club's name is in use on OPEN, so it can't be changed here. Only OPEN can change it. You can still change the city and region." It is the name field's hint for as long as the name is locked.
- Two-factor: "Turn on two-factor sign-in to manage this club." and "Club admins need it, because they decide who can use the club's name."
- Organizers page: "Organizers on this list can run Events and record matches under {club}'s name." and "This doesn't verify an organizer. OPEN does that separately, and it decides whether their matches count." Form: "Organizer's OPEN Code", hint "It starts with G. The organizer finds it on their Organize page.", button "Allow organizer". Done: "{code} can now use {club}'s name." Unknown: "We couldn't find an organizer with this code. Check it with the organizer." Already: "This organizer is on the list already."
- Stop one: "Stop {code}?", "They can't add Events or matches under {club}'s name any more, not even in an Event that names it already." and "Events and matches already recorded stay as they are." Button: "Stop".
- Admins page: "Every admin can edit the club, manage its admins and choose its organizers. Admins need two-factor sign-in." Invite: the same explanation, notice and 7 days as the organizer's invite.
- Remove: "Remove {name} from {club}?", "{name} can't manage {club} any more. Invites they sent stop working.", "They can only come back with a new invite." Leave: the same in the second person, and "Only another admin can undo this, with a new invite."
- Last admin: "{club} must keep an admin with two-factor sign-in. Invite another admin, or ask one to turn on two-factor sign-in first."
- Invite page: title "Club invite", "If you accept, you become an admin of the club on OPEN. You can then edit it, manage its admins and choose which organizers can use its name." After: "You are now an admin of {club}." and, with no two-factor, that managing it needs two-factor sign-in, with the link. Button: "Go to the club". An account that is an admin already: "You are an admin of this club already." and "Go to Organize", because the answer does not say which club. Refused: the organizer's two lines, with "ask the club for a new invite".

## Risks

- **The nav for everybody.** `loadAccountState` runs after every sign in. The read of the clubs it starts must not slow, fail or change what the app does for a player with no club, and tests that count calls have to be looked at one by one.
- **The key.** Every place that knows the organizer's invite address has to know the club's. The tests for the organizer's address run for both.
- **The shared invite card.** Riskiest refactor: the organizer's accept has many rules for unclear answers. Its tests are the proof and don't change.
- **Two roles on one page.** A read of one list can fail while the other works. The page must not then call the account a non-member, or go round in a reload loop. Nor may a failed read of the clubs pass for an account with none.
- **After leaving a club** the clubs may only be read once the page is gone.

Left out on purpose: city suggestions (they send what is typed to another service), a page that shows a club to players who aren't its admins, a search for clubs, and the last admin's way to delete a club (the backend has none).

## Privacy

No new storage, cookie or third party. The Privacy Policy has the invites, the roles and the two-factor rule for clubs. When this was written, it didn't say who sees a club's name, city and region (every signed-in player), or that a club's admins see each other by display name and OPEN Code. The policy changes only with the maintainer's approval, so the pull request gives a suggested text and waits for it. Version 23 (frontend#512) now says both.

## Proof

| Criterion | Test                                                                                                                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1, 2      | `app-shell` unit and component tests (both navs, both roles, 320px), `routes.test.ts`, `trail.test.ts`, `e2e/shell` and `e2e/breadcrumbs`                                                                       |
| 3, 4, 5   | component and route tests of `/organizer` for: member only, club admin only, both, neither, one list failed, held, role lost; a check that no Event call goes out for a club admin                              |
| 6 to 10   | component tests per page with each refusal, and `e2e/clubs.spec.ts` from Settings to a grant with a made-up account                                                                                             |
| 11        | component tests of both lists: no read with two-factor known to be off, and the link after a refused read while it is unknown; `e2e/clubs.spec.ts` for the link in place of both lists, and for the code prompt |
| 12        | the organizer's guard, referrer, history and route tests for the club's address too, component tests, `e2e/club-invite.spec.ts` signed in and signed out                                                        |
| 13        | `copy.ts` tests where a text depends on a state, and the review                                                                                                                                                 |
| 14        | service and component tests with an account change and a late answer                                                                                                                                            |
| 15        | mock tests per operation, in the backend's order of refusals                                                                                                                                                    |
| 16        | axe and 320px checks in the e2e specs, a live drive in both themes                                                                                                                                              |

Measured on the default branch: no planned test asserts that two existing inputs behave alike, or that a phrase that exists today is absent. Baseline: `pnpm check` clean, `pnpm test` 712 files and 7010 tests passed.

The live drive must show, with the mocks: a new player from Settings to a club with an allowed organizer, the Organize tab for each role, an invite accepted after signing in, the last admin refused, a locked name, and an account with no two-factor. In both themes, at 320px and 1280px.

## Decisions

- **The club pages live under `/clubs`**, because the invite's address does. The breadcrumb still starts at Organize, where the player finds them.
- **`/clubs/new` belongs to Settings**, as `/organizer/new` does: a page has one fixed parent, and a player's first club has no Organize page to go back to.
- **A club's admin page is for its admins.** Until frontend#993 this was the club's only page. Every signed-in player now has one at `/clubs/{code}` (`plans/club-page/`).
