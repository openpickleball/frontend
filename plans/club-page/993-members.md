# Plan: the clubs setting, membership and members (issue #993, PRs 4, 5 and 6)

Risk tier: High. It changes who can see a player (a privacy setting moves to another field), adds actions that write to the account and can reach another account in another tab, and has stateful UI that a unit test can't fully exercise.

Domain skills: none apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The Django skills don't apply, because nothing in the backend changes. `frontend-design` and `impeccable` don't apply, because the page uses the app's existing patterns. `superpowers:test-driven-development` is invoked, and `superpowers:subagent-driven-development` because there are more than five tasks.

These are PRs 4, 5 and 6 of `plan.md` in this directory, in one pull request. They have to be released together, and the words at the setting and at Join are about the member list. It says `Refs #993`. PRs 7 to 10 stay open.

## Acceptance criteria

The setting, on Profile visibility:

1. The "Home club" switch is now "Clubs". It reads and saves `club_visibility`, and the app never reads or sends `home_club_visibility`.
2. Its note says that it covers every club the player is in and the clubs' member lists. The note at Player search says that it covers club member lists too.
3. For a player aged 13 to 17 (`name_format_locked`) it is locked off while it is off, with "You can show your clubs from age 18.".

Membership, on `/clubs/{code}`:

4. A player who isn't a member gets Join, and a member gets Leave. `is_member` decides, never the list. An account with no player gets a link to Profile details in place of Join.
5. Join asks first. It says what other players will see, from the player's own settings, with a link to the setting, and that nobody at the club approves members. When the settings can't be read, it says what it depends on and promises nothing.
6. An 11th club is refused with a text that says that a player can be in at most 10 clubs and to leave one first.
7. Leave asks first. For the home club it says that the player will have no home club.
8. A member can set the club as home club, or stop it being one. When another club is the home club, the app asks first and names that club.
9. Each change is sent once per press, and only after `stillSameAccount()`. After a change with no clear answer the club is read again and decides. When that read fails too, the page says that it can't tell.
10. After a change the button, the number of members and the list are the backend's. The app adds and subtracts nothing.
11. A member who isn't listed (clubs hidden, or not in player search) reads that they are a member and why they aren't in the list. Only they see it.
12. The header shows the number of members, "1 member" or "12 members".

Members, on the same page:

13. The section lists names in the order sent, each linked to the player's profile, with "You" on the player's own row, and Show more while more follow. There is no city, rating or picture.
14. It loads, fails (with Try again) and shows "No members to show." on its own, and hides nothing else on the page.
15. The search box narrows the list by name from 3 characters. When nobody matches it says "No name in this list matches.". A late answer to older text changes nothing. A 429 says when to try again.
16. The search text and the names are never in the address, the browser's storage or a log.
17. Back brings the list back as the player left it, for the same account only, and not after a change to a setting or a membership.
18. No text says or hints that somebody is missing from the list, that the club checked its members, or that a member may record or confirm a match.

All of it:

19. It works at 320px with 200% text, with the keyboard only, in both themes, in the standard and the Simple layout, with no axe or policy violation. After an action, focus is on the button that took the old one's place, and a status says what happened.
20. A club that OPEN took down offers its admins no Join and no home club. A member can still leave it.
21. The size budgets of Sign in and Home hold with no limit raised.

## Files that change

Under `app/` unless said.

- **The setting.** `features/players/types.ts`, `settings.ts` and `services.ts`: the key `home_club` becomes `club`, so `privacyField` gives `club_visibility` and the switch's id is `privacy-club`. It joins `LOCKED_BEFORE_18`. `privacyNote` gets its words, and the ones for `search`. Existing tests that name the old key or label change with it.
- **One place that counts own changes.** `kept-lists.ts` stamps a list with `mySettingsSaves()`. A membership or home club change has to move that count too, so `services.ts` gets `noteOwnChange()`, which `features/clubs` calls after each one, an unclear one included.
- **Calls.** `features/clubs/services.ts`: `joinClub`, `leaveClub`, `myMemberships` (`GET me/clubs`), `setHomeClub(code | null)` through `changeOwnPlayer`, and `clubMembers({ q, offset })`. `setHomeClub` sends `home_club` and nothing else, because a null sent by accident erases the player's choice.
- **`club-view.svelte.ts`.** `ClubView` also reads the player's settings, through the shared read of `GET me/player`, and, for a member, `GET me/clubs` to know the home club. Neither failure hides the page: without the memberships there is no home club button. A `refresh()` reads the club again without going back to `loading`, so the page doesn't jump, and an answer for an older run is dropped as `load` does.
- **`membership.svelte.ts`, new.** The state of the actions: which dialog is open, busy, the problem, and what to say after. It holds the rules of criteria 9 and 10.
- **`club-members.svelte.ts`, new.** The list: `load`, `query(text)`, `more()`, `cancel()`, `kept` and `restore`. It follows `PlacePlayers` for pages and the wait after a 429, and `PlayerSearch` for the pause after typing (`SEARCH_DELAY`). Neither is extended: one has no search as the player types, the other no pages. A member who comes twice, because the list moved between two pages, is kept once.
- **Components**, in `features/clubs/components/`: `club-membership.svelte` (the buttons, the line for a member who isn't listed, the status), `membership-dialog.svelte` on `ConfirmDialog` (one dialog for join, leave and replacing a home club, because only the words differ), and `club-members.svelte` (a `Section` with `PlayerRow`s). `club-page.svelte` puts them in the order of `plan.md`. `ProfileHeader` gets an optional line for the number of members.
- **`copy.ts`**: every new text.
- **Mocks.** `clubs.ts`, `handlers/clubs.ts`, `handlers/players` and `player-rules.ts`: memberships and the home club in the store, the limit of 10, who is listed (both settings `signed_in`, an active account), `count` equal to `member_count`, the shared limit of 30 a minute and 300 a day, `q` from 3 characters by the start of a word, both names of the setting with the 422 when they differ, and the lock for ages 13 to 17. Refusals come in the backend's order. A saved mock state from before has none of this and must still load.
- **Docs.** `app/AGENTS.md`: the item on a club's page, and the ones on Profile visibility and `kept-lists`. `plans/club-page/plan.md`: PRs 4 to 6 ticked, and the decisions below.

## Texts

- Clubs, shown: "Your home club and every other club you're in. While you're in player search, you're also in each club's list of members."
- Clubs, hidden: "You're in no club's list of members." Locked: "You can show your clubs from age 18."
- Player search, added to both notes for an adult: "It also decides whether you're in your clubs' lists of members."
- Join, title: "Join {club}?" Then one of:
  - Both settings on: "Every signed-in player can see your name in the club's list of members."
  - Clubs hidden: "Your clubs are hidden, so you won't be in the club's list of members."
  - Not in player search: "You're not in player search, so you won't be in the club's list of members."
  - Aged 13 to 17: "You won't be in the club's list of members. You can show your clubs from age 18."
  - Not known: "Your settings for clubs and player search decide whether other players see you in the club's list of members."
  - And always: "Nobody at the club approves new members." Link: "Change who sees your clubs".
- At the limit: "You're in 10 clubs, the most a player can be in. Leave one to join this one."
- Leave: "Leave {club}?" with "You can join again at any time." For the home club: "It's your home club, so you'll have no home club." When the app doesn't know: "If it's your home club, you'll have no home club."
- Home club, replacing: "Make {club} your home club?" with "It replaces {other club}. You stay a member of both."
- A member who isn't listed: "You're a member. Your clubs are hidden, so you're not in the list." or "You're a member. You're not in player search, so you're not in the list."
- After: "You joined {club}.", "You left {club}.", "{club} is your home club.", "You have no home club now."
- The buttons: "Join", "Leave", "Set as home club" and "Remove as home club", each with the club's name for a screen reader. In place of Join with no player: "Finish your player profile to join".
- The number of members is left out at 0, because a member who isn't listed would read "0 members" beside "You're a member."
- After no clear answer, when the club, read again, doesn't show the change: "That didn't go through. Try again." After a clear answer that the club, read again, contradicts, the page says that it can't tell, in the words below.
- Leaving a club that OPEN took down leaves out "You can join again at any time.", because nobody can join it.
- An admin who gives up that role reads words about the role, never "Leave {club}?" or "You left {club}.", because they can still be a member. In the same way, a member who leaves may still be an admin.
- No clear answer: "We can't tell if that worked. Reload the page to check."

## Order of work

1. The mocks, with their tests in the order of refusals.
2. The setting.
3. The calls, `noteOwnChange()` and `ClubView`.
4. Membership: state, dialogs, buttons and the number of members.
5. Members: list, Show more, search, then Back.
6. e2e, then the docs.

## After the first review

The first review found that a press acted on what the page had read earlier, which another tab or device can have changed: "Remove as home club" could erase another home club, "Set as home club" could replace one with no question or join a club again that the player had left, and Join could promise that the player won't be in the list when they will. One rule removes the cause.

- **Read before each change.** At the press that sends, the app reads only what the question depends on: the settings for Join, `GET me/clubs` for the others. Never the club, because a member must still be able to leave a club that is gone for them. The order is read, `stillSameAccount()`, decide, send, and nothing of the read shows before the account check.
- **Ask again only when the change would do more than the player agreed to.** Join: they would now be listed, and the text didn't say so. Leave: the club is now their home club, and the text didn't say so. Set or replace: the home club is another club than the one named, or there was no question. Then nothing is sent, the dialog has the new text and a screen reader hears it, and a second press of a double press can't accept it unread.
- **Nothing left to do.** Set or replace when the club is no longer in the player's clubs or is already the home club, and Remove when it isn't the home club: nothing is sent, the club and the list are read again, and the page says what is so now. Leave is always sent, because the list of the player's clubs leaves out one that OPEN took down.
- **A read that fails.** Set, replace and Remove send nothing and say why, and their button stays. Join and Leave ask with the words for "not known", once, and are then sent. The "not known" words for Leave already say that the home club may go, so Leave doesn't ask again after them. The "not known" words for Join don't promise a listing, so Join asks again when the player would be listed.
- **A changed question** holds the dialog's button for one second, and its text is a polite live region. Cancel and Escape work meanwhile.
- **The read after a change** shows only once `stillSameAccount()` has passed too.
- **A club that is gone after a change** gives way to the not found page, which has no place for a message. So a toast says what happened ("You left {club}."), or "We can't tell if that worked." after no clear answer, with no word about why the club is gone. A refusal has no toast.
- A short gap between the read and the change stays, because the API has no conditional update. A home club that OPEN took down is not in any answer, so the app can't ask before it replaces one.

Also from that review: the search box stays on the page once it has shown, so clearing it never takes focus away. `load()` and `refresh()` share the step that shows a club. The dialog that deletes an account names the clubs. After every change focus falls back to the title when no button is left.

## Risks

- **The wrong account (riskiest).** Join, Leave and the home club need no password, and another tab shares the cookie. `stillSameAccount()` comes right before each send, and a late answer does nothing for another account.
- **Join that looks like it failed.** A hidden member changes neither the number nor the list. Criterion 11 is there for this.
- **The number and the list are two reads.** They can differ for a moment. Both are read again after a change, and the app never corrects one from the other.
- **The limit of reads.** 300 a day covers members now, and rankings and matches from PRs 7 and 8. So a search waits for a pause, and Back reads nothing.
- **First download.** Home has 0.5 KB left. The setting's words are on a page of their own, but `features/players/services.ts` is in Home's download. If Home goes over, make something smaller.
- **The release order.** Production's backend has neither the memberships nor `club_visibility` yet. The next app release has to come after the backend release planned for January 2, 2027, which is already so for PR #1014. With an older backend the new switch would show and save nothing true.

Left out on purpose: the player's clubs on Home (PR 10), rankings and matches of a club (7 and 8), the picture (9), and the clubs on another player's profile (6a).

## Proof

| Criterion | Test |
| --- | --- |
| 1 to 3 | `settings.test.ts`, `services.test.ts` (the body sent has `club_visibility` only), `privacy-locks.svelte.test.ts` |
| 4 to 12, 20 | Component tests per state, `membership.test.ts` for one send per press, another account, a lost answer and a failed read after it, and `e2e/club-membership.spec.ts` |
| 10 | The e2e joins and leaves, and compares the button, the number and the list with the mock's answers |
| 13 to 17 | `club-members.test.ts` (late answers, pages that overlap, 429, kept lists), component tests, and `e2e/club-members.spec.ts`, which also searches the address, both storages and the console for the text typed |
| 18 | A test over `copy.ts` for "approved", "verified by", "hidden players", "record" and "confirm" in the new texts |
| 19 | The page in `large-text`, `steady-loading`, `read-once` and `focus-clear-of-bars`, and axe in both themes, in both layouts |
| 21 | `pnpm check:size` |

The live drive, with the mocks, in both themes at 320px and 1280px: join, leave, set, replace and remove a home club; an 11th club; a player with hidden clubs, one out of player search, one aged 13 to 17 and an account with no player; a lost answer; another account in another tab; a taken down club; the search with matches, with nobody and past the limit; Back; Simple view.

Measured on the default branch (06536a87): no planned test says that two inputs behave alike there. The one absence, that `home_club_visibility` is never sent, is false there today: `privacyField('home_club')` gives `home_club_visibility` (`features/players/services.ts`), so its test starts red.

Baseline there: `pnpm check` has no errors, `pnpm test` passes 1205 files and 12606 tests, and `pnpm check:size` gives Sign in 201.8 KB of 203 and Home 227.5 KB of 228.

Approved by Brad on 2026-12-29, as one pull request for PRs 4, 5 and 6.
