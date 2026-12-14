# An organizer's name and members (issue #517)

**Status:** done

Risk tier: High. The work decides, through the backend, who may act for an organizer, sends real email, and handles a single-use secret in an address.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the screens reuse the Platforms page, the dialogs, Segmented, TextField, Card and Alert). django, django-ninja-api and django-allauth (not applicable: no backend change).

## Goal

An admin renames their organizer, sees its members, invites people by email, changes roles and removes members. An invited player opens the link from the email and accepts.

## What is true today

Read from the backend's `main` (`apps/clubs/api.py`, `self_service.py`, `emails.py`, ADR 0054 and 0057). The six operations are in `v0.1.3` and in the app's committed schema, so there is no schema sync.

- `PATCH /api/v1/organizer/organizers/{code}` (`update_organizer`), `{ name }`, 1 to 200 characters. Answers the membership. Admin with two-factor (403 `mfa_required`), no recent step needed. 409 `name_locked` while the organizer is verified. An unchanged name is a 200.
- `GET .../members` (`list_organizer_members`): a plain list, admins first. Admins with two-factor only. Each row has `player` (OPEN Code, null with no player), `display_name` (null with no player or an inactive account), `role` and `you`. **It says nothing about the hold or about two-factor**, so the page can only explain the hold in general.
- `POST .../invites` (`invite_organizer_member`), `{ email, role }`: always the same 202 for a valid address. A member's address gets no email. A new invite to an address replaces the earlier one. 409 `open_invites_limit`, 422 on `body.email`, 429 per day with Retry-After. There is no operation to list or cancel invites.
- `PATCH .../members/{player}` (`{ role }`) answers the changed row. 409 `last_admin` when no other active admin with two-factor and no hold would stay, 409 `admin_account_refused` when the account is inactive or its email not verified. `DELETE .../members/{player}` answers 204, with the same `last_admin`. Either can be about your own account. Demoting or removing an admin deletes the invites they sent.
- The invite, the role change and the removal need a two-factor step from the last few minutes (403 `reauthentication_required`).
- 404 is one answer for an unknown organizer or member, a match manager, and an admin on the new member hold.
- The email links to `{FRONTEND_URL}/organizer/invites/{key}`. The key is 43 characters, works once and for 7 days. The email names only the organizer's OPEN Code and the role.
- `POST /api/v1/organizer/invites/accept` (`accept_organizer_invite`), `{ key }`: answers the new membership. One 404 for an unknown, used or expired key, another address, an unverified address, an account with no player, and a sender who is no longer an admin. 409 `already_member` uses the invite up. It needs no two-factor.
- A member who joins a verified organizer by invite is on hold for a time the backend sets, and has no organizer or admin authority until it ends. No answer gives the time.
- Verifying an organizer starts its trial (`in_trial` on the membership; ADR 0064 and 0126). During it a member can add Events and upload results files. The organizer can't settle a dispute, or add, correct or void a match one by one, until the trial ends, and never for a match recorded during it. In the trial a match counts once a player on each team confirms it, or an OPEN moderator releases it.

## Acceptance criteria

### Rename
1. On Events, each "Your organizers" row of an admin has "Rename" and "Members" beside "Platforms", each with the organizer's name in its accessible name. A match manager's row has only "Platforms".
2. Rename opens a dialog with the name filled in. An empty name, or one over 200 characters, is refused with no call. Save sends one PATCH with the trimmed name. While it is out the dialog can't send again or close. After it, the dialog closes, a toast says so, focus returns to the button, and Events shows the new name everywhere.
3. For a verified organizer the dialog has no form and says in plain words that the name can't be changed here, because OPEN verified the organizer under it. A 409 `name_locked` says the same. With no two-factor the dialog points to "Set up two-factor" and nothing is sent. A 404, 422, 429, a lost connection and any other failure say why, and what was typed stays.

### Members page
4. `/organizer/members/{code}`: tab title "Members · OPEN Pickleball", trail Events › Members, that `h1`, the organizer's name under it, and the nav marks Events. Signed out goes to sign in and back. No membership of that organizer is the not found page, with no call about it. Losing the membership takes the page away.
5. An admin sees each member in the backend's order: the name, the OPEN Code, "Admin" or "Match manager", and "You" on their own row. A member with no player, or no name, still shows, in words. The page says what each role may do. For an organizer that OPEN hasn't verified, the page says that Events and results files start once OPEN verifies it, and that settling disputes, and adding, correcting or voiding a match one by one, start after the trial, for matches recorded after it. For one in its trial, it says that these have to wait until the trial ends, with the same limit. Out of the trial it says nothing about one. Loading, failure with "Try again" (focus stays in the content), the agreements hold, a 404 (which says that someone who joined lately may have to wait) and an account without two-factor look and behave as on Platforms. A match manager reads that an admin manages the members, and the list is not asked for.
6. For a verified organizer, the page says in plain words that a new member waits for a while before they can record matches that count or manage anything, and that OPEN sets the time. In the trial it says that they wait before they can do anything, and that a match counts once a player on each team confirms it, or an OPEN moderator releases it, because the end of the wait doesn't decide that. It doesn't say which member is waiting or for how long, because the backend doesn't.

### Invite
7. An admin has a form: "Email", a role (Match manager, the default, or Admin) and "Send invite". An empty or malformed address is refused with no call. One POST is sent, through the two-factor prompt when the backend asks; Cancel there keeps what was typed, with no error. After the 202 the email field is empty and a message with focus says the same for every address: if it can be invited, an email with a link is on its way, the link works once and for 7 days, and the person accepts while signed in with that address.
8. No text, state or difference in the page says or hints whether an address has an account, is a member or was invited before. The one exception is the backend's answer at the open invites limit (see Risks).
9. Refusals keep what was typed: 422 on the field, 409 `open_invites_limit`, 429 with when, 404, a lost connection and any other failure. Focus goes to the field or the message, also when the refusal turns the page into the match manager's view.

### Roles and removal
10. Each row with a player code has a role change ("Make admin" or "Make match manager") and "Remove" ("Leave" on your own row), with the member's name in the accessible name. A row with no player has neither, and says why. Each opens a confirm that says what will change: what the new role may do, and what has to wait for OPEN to verify the organizer or for its trial to end (as in criterion 5), that invites an admin sent stop working, that recorded matches stay, and for your own row that only another admin can undo it. Cancel and Escape change nothing and return focus to the button.
11. Confirming sends one call through the two-factor prompt. The dialog stays until the answer, can't close or send again while it is out, and Cancel in the prompt leaves it open with no error. After a role change the row shows the new role; after a removal it leaves the list; and a message with focus says so.
12. 409 `last_admin` says that the organizer must keep an admin with two-factor, that a new member still waiting doesn't count, and to make another member with two-factor an admin first. 409 `admin_account_refused` says that the person needs an active account with a verified email. A 404 is settled by reading the list again: a removal of a member who is gone counts as done, a role change says they are no longer a member, and a member still there, or a list that can't be read, gives the reason in the dialog.
13. Giving up your own admin role turns the page into the match manager's view, with the message. Leaving goes to Events when the account has another organizer, otherwise to Home, with a toast, and never shows the not found page on the way.
14. A late answer does nothing for another account, another organizer's page or a page that is gone. An older read of the list never overwrites a newer change.

### Accepting an invite
15. `/organizer/invites/{key}` is a bare page with one card: tab title "Organizer invite · OPEN Pickleball", what accepting does (they join, in the role the email names, and may have to wait before they can do anything, which is true for every organizer), the email the player is signed in with, that the invite must have been sent to that address, "Accept invite", and "Not you?" with Sign out. Opening it sends no accept. Only a press does, once at a time, and only for the account on the page: a press asks the backend who is signed in first, and for another account, or nobody, it sends nothing and the page follows the account that is signed in, with the invite kept.
16. Signed out, the player goes to sign in and comes back to the same invite. The way from Sign in to Create account, "Check your email" and back to Sign in keeps it. On "Check your email" and on Sign in's pending notice a line says that the invite can also be opened again from its email. Sign out on the invite page, or in the updated terms notice above it, goes to Sign in with the same invite, for an account with the right address. When the backend didn't confirm the card's own Sign out, the page says so and offers to try again, as the link pages do, and goes on only once it worked. The notice's Sign out handles that as it does on every page: it goes to Sign in. The page never stays open with nobody signed in: it goes to Sign in with the invite itself, also when the session ended while the page was loading. A signed-in player who opens Sign in with an invite in `next` goes to the invite.
17. After accepting, a message with focus names the organizer and the role. For a verified organizer it says that they wait for a while before they can record matches that count, and can do nothing for it until then. In the trial it says instead that they wait before they can do anything for it, what has to wait until the trial ends, and when a match counts during it. For an organizer that OPEN hasn't verified it says what starts once OPEN verifies it, and what starts after the trial. It says to set up two-factor when the account has none. A button goes to Events, which the nav now has. 409 `already_member` says that they are a member already.
18. The 404 gives one text with every cause and what to do: sign in with the address the invite went to, verify it, or ask the organizer for a new invite. When the account has no player it also points to Home to finish the player details. A lost connection, the agreements hold, 429 and any other failure say so and can be tried again. When an answer got lost but the membership is there, it counts as joined. Only a membership that was not there right before the first try counts, and a 404 counts only after an earlier try with no clear answer.
19. The key is never logged, stored on the device, sent anywhere but the accept, or passed on in a Referer by an API call. The first requests for the app's own files, which the browser makes before any of its code runs, are not covered. The page has `no-referrer`. Leaving it, or an account page that has it in `next`, replaces the history entry.

### All
20. Every screen works at 320px with long unbroken names and addresses, by keyboard alone, in both themes, with no WCAG 2.1 AA violation.
21. The mocks answer the six operations with the backend's order of checks, texts and codes: the shape (422), two-factor, the recent step, who may (404), then the rest. Only the invite's daily limit (429) comes before the shape. Made-up organizers, players and addresses (`example.com`) only. A test goes through the real client for each call, the two-factor step and each refusal.

## Files that change

In `app/`:

- `src/lib/domain/routes.ts`: `organizerMembers: '/organizer/members/[code]'`, `organizerInvite: '/organizer/invites/[key]'`.
- `src/lib/features/auth/guard.ts`: one rule for an invite address. `isBarePath` takes it in, `leadsToLink` and `holdsLinkAddress` cover it (the page itself, and `next`), `keepAuthorizeNext` keeps it between the account pages, and `redirectFor` sends a signed-in player on an account page to it. Keep the function names, and correct their comments and the ones in `index.ts` and `navigation.ts`. `check-email.svelte` and the pending notice on Sign in get the line about the email.
- `src/lib/features/organizer/`: `members-copy.ts` (the titles, explanations, confirms and refusals; text shared with Platforms stays in `platforms-copy.ts`, and short labels are in the components), the six calls in `services.ts` with `forThisAccount`, and `withReauth` and `stepUp()` for the three that need them, `components/members-page.svelte`, `components/member-dialog.svelte` (the role change and the removal), `components/rename-organizer-dialog.svelte`, `components/accept-invite.svelte`, `components/your-organizers.svelte`, and the exports.
- `src/lib/features/linking/`: `SignOutUnsure` is exported, and its sentence can name what has to wait.
- `src/lib/features/auth/components/sign-out-button.svelte`: with no way out of its own, it keeps an invite for Sign in. `dropMembershipsRead` in `services.ts` is for a removal.
- `src/hooks.client.ts`, with `hideAddress` in `features/auth/referrer.ts`: no API call from a page load at such an address sends it in a Referer, so that the first session calls, which go out before the page can set its own policy, don't carry the key.
- `src/routes/organizer/members/[code]/` (as the Platforms route, with `leaveOnMembershipLoss`) and `src/routes/organizer/invites/[key]/` (with `no-referrer`, and a new component for each key and account).
- `src/lib/mocks/`: members and invites in the fixtures and the store, the checks in `validation.ts`, the handlers, and the made-up invite in `mail()` as the other emailed links are.
- `copy.ts`: the refusals to create or change an Event also say that someone who joined lately may have to wait, since the accept sends a new member to Events.
- The lists of routes, titles, trails, bare pages and accessibility pages; `AGENTS.md` and `README.md`.

## Order of work

1. [x] Mocks with their tests.
2. [x] Services with their tests.
3. [x] Rename, the Members page, the form and the confirms, with component tests.
4. [x] The invite page and the guard, with tests.
5. [x] `e2e/organizer-members.spec.ts` and `e2e/organizer-invite.spec.ts`, the existing lists, and docs.

## Risks

- **The key leaks.** Into history, `next`, a log, a Referer or the feedback form. The same protections as a link request, in the same functions, with tests.
- **Saying whether an address has an account.** One fixed text after every 202.
- **Accepting by accident.** Only a press accepts, never the page's opening, and never again by itself after a sign in or an agreements accept.
- **Promising authority too early.** The hold has no time in any answer, so the copy gives none. An admin on hold gets a 404 on the list. And verification is not the end: the trial still holds back disputes and single match changes, so the copy names both steps.
- **A change of your own role.** The memberships change under the page. Leaving must navigate before the memberships are read again. Confirming the two-factor code starts such a read beside the removal, so the removal drops it.
- **A 404 with several meanings.** The list decides for a change, and one text covers every cause for an accept.
- **The open invites limit tells two addresses apart.** With the limit reached, an address that already has an open invite gets the 202, because a new invite replaces it, and another address gets the 409. That is the backend's answer, and it tells an admin only about their own organizer's invites.

## Proof

- Criteria 1 to 14: component, service and route tests, and `e2e/organizer-members.spec.ts` (invite with an old two-factor step, change a role, remove, the last admin refusal, rename, leave). Criteria 15 to 19: guard, component and service tests, and `e2e/organizer-invite.spec.ts` (signed out, then in, then accept; the wrong account; sign up and back; history holds no key). Criterion 20: `e2e/a11y.test.ts` and the live drive. Criterion 21: a mock test through the real client.
- The live drive shows every screen at 320px and 1280px, in both themes and by keyboard: loading, empty, each refusal, the prompt and its Cancel, a lost connection, and the views of a match manager, a verified and an unverified organizer, and an account without two-factor.

### Results, 2026-12-13

- Gate: `format:check`, `lint` and `check` clean. `test:coverage`: 6394 passed in 680 files. The build with the mocks off and `check:build` pass. `e2e`: 597 passed. `e2e:pwa`: 6 passed. An earlier `e2e` run failed "Compare goes to the player's profile, then Players" (#638), and it passed in the later runs.
- Without `hideAddress`, the invite spec fails: 9 calls to the backend carried the key in a Referer. With it, none do.
- Live drive with the mocks, 34 states at 320px and 1280px in both themes: no WCAG 2.1 AA violation by axe, no sideways scroll and no page error. It covered loading, a failed load, the members of a verified and an unverified organizer, the invite's refusals (empty, malformed, offline, 429), the code prompt and its Cancel, the last admin, a refused account, a member already gone, giving up the admin role, a match manager, an account without two-factor, rename with its refusals, and the invite page before, after, offline, used and for an account with no player.
- By keyboard alone at both widths: rename, a role change, an invite as admin, and leaving. Focus stayed inside each dialog, went back to its button, and went to each message.
- Not driven live, only in component or mock tests: `open_invites_limit` (the 429 comes first in the mocks), an admin on the new member hold, `already_member`, and the agreements hold on a change.
- The real backend was not driven. The mocks follow its code at `origin/main`.

### Results after the first review, 2026-12-13

- Gate again: `format:check`, `lint` and `check` clean. `test:coverage`: 6414 passed in 686 files. The build with the mocks off and `check:build` pass. `e2e`: 597 passed. `e2e:pwa`: 6 passed.
- Live drive of the changed paths with the mocks, 16 states at 320px and 1280px in both themes: no WCAG 2.1 AA violation by axe, no sideways scroll and no page error. Every action that changes something was by keyboard. It covered the role texts of an unverified organizer, an invite refused after a demotion, a refused Event, leaving while a memberships read waits for the removal, a failed read before an accept, a lost answer settled by the next press, another account and nobody signed in, an unconfirmed sign out, and Sign out in the updated terms notice.

### Results after the second review, 2026-12-13

- Gate again: `format:check`, `lint` and `check` clean. `test:coverage`: 6419 passed in 687 files. The build with the mocks off and `check:build` pass. `e2e`: 597 passed. `e2e:pwa`: 6 passed. The first `e2e` run failed the feedback form's offline test, which this change doesn't touch. It passed in the next full run and 15 times in a row alone.
- Live drive with the mocks at 320px and 1280px in both themes: a session that ends while the invite loads, signed out to signed in and back, the card's sign out, confirmed and not, nobody signed in, and the updated terms notice's sign out. Each went to Sign in with the invite, and signing in came back to it. No WCAG 2.1 AA violation by axe, no sideways scroll and no page error.

### Results after the third review, 2026-12-13

- Gate again, rebased on `main` with #650: `format:check`, `lint` and `check` clean. `test:coverage`: 6452 passed in 688 files. The build with the mocks off and `check:build` pass. `e2e`: 598 passed. `e2e:pwa`: 6 passed. The two `e2e` runs before that each failed only "Compare goes to the player's profile, then Players", with the error in #638.
- Live drive with the mocks at 320px and 1280px in both themes: the Members page, the three role confirms and the text after accepting, for an organizer that is not verified, one in its trial and one out of it. Each said what waits and nothing more. No WCAG 2.1 AA violation by axe, no sideways scroll and no page error. The trial came from changed answers in the browser, because no admin in the mocks has an organizer in its trial.

### Results after the fourth review, 2026-12-13

- Gate again: `format:check`, `lint` and `check` clean. `test:coverage`: 6461 passed in 689 files. The build with the mocks off and `check:build` pass. `e2e`: 598 passed. `e2e:pwa`: 6 passed.
- Live drive with the mocks at 320px and 1280px in both themes: the invite before the accept, and the Members page, the three role confirms and the text after accepting, for an organizer that is not verified, one in its trial and one out of it. No WCAG 2.1 AA violation by axe, no sideways scroll and no page error. The trial came from changed answers in the browser, as before.

## Not in this change

- Listing or cancelling open invites: the backend has no operation for it.
- Clubs and their admins (#518), player links (#426), the public listing (#512).
- An unconfirmed sign out in the updated terms notice. It goes to Sign in on every page, the link pages included, so a change belongs to the notice and not to the invite.

## Decisions

- 2026-12-13: Members has its own page, `/organizer/members/{code}`, beside Platforms. The invite route is the one the backend's email uses.
- 2026-12-13: Rename is a dialog on the "Your organizers" row, where the name shows, not on the Members page. An admin of a verified organizer sees it too, and it says why the name is fixed, because a missing button explains nothing.
- 2026-12-13: a match manager gets no Members link, since the backend refuses them the list.
- 2026-12-13: the invite page is bare, as the link consent page is: the player passes through it. It shows the email, not only the name, because the address decides.
- 2026-12-13: the key stays in the address until the player leaves the page, as a link request does. A reload or an ended session can then still come back to it.
- 2026-12-13: the `no-referrer` of the invite page comes only when it renders, after the first session calls. And Sign in and Create account can hold the key in `next`. So the client's `init` sets the same policy before any API call, at every address that `holdsLinkAddress` knows. A policy in `app.html` for every page was tried first, and gave the data export page two.
- 2026-12-13: an accept reads the memberships from the backend right before its first try, and compares with those after a lost answer. The ones the app read earlier can be old, and then a membership from another tab looked like this invite. If the read fails, nothing is sent, because a lost answer could not be told later.
- 2026-12-13: an accept asks the backend who is signed in first, because it spends a key that works once, and another tab can have changed the account. Rename, invites and member changes use the organizer area's own check (`forThisAccount`), as Platforms does: a wrong account gets a refusal there, or changes only what it may change anyway.
- 2026-12-13: the invite page goes to Sign in itself when nobody is signed in. A session can end while the page loads after a sign in: the guard then runs for Sign in, and nothing comes for the invite, so it stayed on "Loading…". It waits while the card's own sign out is out or unconfirmed.
