# Club page

**Status:** done. Approved on 2026-12-28. PRs 1 to 10 are built.

## Goal

Any signed-in player can open a club's page at `/clubs/{code}`, see who plays there, join the club and share it (frontend#993). A club then has a reason to use OPEN and to bring its players along.

When this plan was written, a club had an OPEN Code, a name and a place, and only its admins could open `/clubs/{code}`. Everyone else got a not found page.

**How this relates to `plans/clubs/`.** That plan (frontend#518, done) is the admin's side: create a club, edit it, and manage its admins and organizers. This plan is the player's side. It takes over the address `/clubs/{code}` and moves the admin page to an address of its own. These lines there stop being true, and the pull request that changes each one updates it:

- Criteria 1, 4, 6 and 7, on the admin page's address, its nav and the links to it (PR 1).
- Criterion 5, that a club's page is not found for anyone who isn't its admin, and the last decision, "A club's page is for its admins" (PR 3).
- "What the backend does", that a home club can lock a club's name (backend#884, so PR 5).

## Already decided

By Brad on December 27, 2026, in frontend#993 and the backend issues. They are not open questions.

- Joining is a membership. A player can be in at most 10 clubs, and can set one of them as their home club. The backend enforces the limit.
- Nobody approves a new member, so the page never suggests that the club has checked its members.
- One setting covers all of a player's clubs, the home club included: other players see all of them or none.
- Hidden players are left out of the member list, and the count never reveals that someone is hidden. Players aged 13 to 17 start hidden.
- The rankings show only visible members who are already in OPEN's rankings.
- Matches shows only those where every player shows their clubs. The section never says that some were left out, and its empty text doesn't claim that nobody has played there.
- Leaving the home club clears it, and setting another one replaces it. The app says so first, both times.
- A player who already has a home club becomes a member of it, with their current visibility. Answer 1a below would need one exception.
- A signed-out visitor sees a welcome that is the same for every code. After sign in or sign up they land on the club.
- Clubs aren't verified. The page says so, and players can report a club. There is no verified badge for now.
- Neither a membership nor a home club blocks a club's rename. Only an Event or a match that names it does (backend#884).

Not in frontend#993: finding clubs by name or place, club events on the page, and messages between members. The backend can already list a club's events (`GET clubs/{code}/events`), but this page doesn't use it.

## The page

In this order:

1. **Header.** The picture, or the initials when there is none. The name as the `h1`, the city and region, and the number of members. Under it: "OPEN hasn't verified this club."
2. **Actions.** Join, or Leave for a member. Set as home club, or the reverse. Share. For an admin of the club, a "Manage club" link.
3. **Rankings.** A `Section` with the one "Pilot rating" label (`DemonstrationBadge`, only while a rating shows), the Doubles and Singles picker (`FormatPicker`, kept in `?format=`), and `PlayerRow`s in the order sent, each rating with its `ReliabilityMeter`.
4. **Members.** A `Section` with a search box and `PlayerRow`s.
5. **Matches.** A `Section` with `PlayerMatchRow`s, most recent first, as sent.
6. **Something wrong with this club?** "Report this club", and "Report picture" while there is a picture.

Rankings, Members and Matches each load, fail and show an empty state on their own. A failure of one hides nothing else.

## Addresses and nav

| Address | Who | Nav | Trail |
| --- | --- | --- | --- |
| `/clubs/{code}` | Any signed-in account. A signed-out visitor gets the welcome | Home (question 5) | Home › {club} (question 5) |
| `/clubs/{code}/manage`, new | The club's admins: today's page | Organize | Organize › Club |
| `/clubs/{code}/admins` and `/organizers` | The club's admins, as today | Organize | Organize › Club › Admins or Organizers. "Club" links to `/manage` |
| `/clubs/new`, `/clubs/invites/{key}` | As today | As today | As today |

- `isCurrent` in `nav.ts` marks Organize only on the three admin pages (PR 1). Before, it marked it on every page under `/clubs` but `/clubs/new`.
- The Clubs section on Organize, the end of Create a club and the end of a club's invite link to `/manage`, so an admin's way of working stays the same.
- `leaveOnClubLoss` and `club-load.ts` stay with the admin pages. A player who stops being an admin keeps the club's page and loses only the "Manage club" link. A page that is already open keeps the link until its next load.

## What the backend gives

Checked on 2026-12-29 against the schema on the backend's `main`, which now differs from the app's copy (PR 3) in description texts only. "On `main`" doesn't say that it is live in production.

| Part | Today | Comes with |
| --- | --- | --- |
| Name, city, region | `GET clubs/{code}` (`get_club`), any signed-in account | |
| Number of members, whether you are one | On `main`: `member_count` and `is_member` of `get_club`. The app uses both | backend#884 |
| Join, leave, your own clubs and which is home | On `main`: `PUT` and `DELETE clubs/{code}/membership`, `GET me/clubs`. `home_club` on `PATCH me/player`. The app uses all of them | backend#884 |
| Member list and search | On `main`: `GET clubs/{code}/members`. The app uses it | backend#884 |
| The setting for a player's clubs | On `main`: `club_visibility`. The app uses it, as "Clubs" on Profile visibility | backend#884 |
| Picture | On `main`: `picture` of `get_club`, and `POST` and `DELETE clubs/{code}/picture` with its reports. The app uses them all. Not in the backend's latest release, v0.3.0, on 2026-12-29 | backend#885 |
| Rankings | On `main`: `GET clubs/{code}/rankings`. The app uses it | backend#886, after #884 |
| Matches | On `main`: `GET clubs/{code}/matches`, at most 5 at a time, on the limit of the members and the rankings (ADRs 0176 and 0177). The app uses it | backend#887, after #884 |
| Reports, and a club taken down | On `main`: `POST clubs/{code}/reports`, and `taken_down` for the club's admins. The app uses both. Not live on 2026-12-29 | backend#888 |

The app never counts members, sorts ratings, filters a list by a setting or works out why somebody is missing.

## Pull requests

The app has no feature switches, and a `v*` tag releases all of `main`. So each pull request, or group that merges together, has to be true and useful by itself once it is merged. It can be built and reviewed early, against mocks made from the backend's schema. It merges only when its backend part is live in production and the published Privacy Policy covers it (see Privacy Policy below).

| PR | What | Needs from the backend | Can start |
| --- | --- | --- | --- |
| 1 | Move the admin page to `/manage` | Nothing | Now |
| 2 | Welcome, and back to the club after sign in | Nothing | Now |
| 3 | The page: header, Share, Report this club | backend#888 live | Now, all but the report. Its trail follows question 5 |
| 4 | One setting for your clubs | backend#884 live | Once #884's schema is on the backend's `main` |
| 5 | Join, leave, home club, number of members | backend#884 live | With PR 4 |
| 6 | Members | backend#884 live | With PR 4 |
| 7 | Rankings | backend#886 live | Once #886's schema is on `main` |
| 8 | Matches | backend#887 live | Once #887's schema is on `main` |
| 9 | The club's picture | backend#885 live | Once #885's schema is on `main` |
| 10 | Your clubs on Home (question 5) | backend#884 live | With PR 4 |

**Merge order:** 1, then 2 and 3 together, then 4, 5 and 6 together, in the same app release. After 3, PR 9 can go in at any time. After 6, PRs 7, 8 and 10 can go in in any order. PRs 4, 5 and 6 go together because the words at the setting and at Join are about the member list. PRs 6, 7 and 8 are separate sections, so they can be built at the same time.

- [x] **PR 1: move the admin page.** `/clubs/{code}/manage` gets today's `ClubPage`, renamed `ManageClubPage`, with its load and `leaveOnClubLoss`. Until PR 3, `/clubs/{code}` sends an admin on to it with `sendOn`, and gives everyone else the not found page, as today. Links, trails and `isCurrent` as above.
- [x] **PR 2: the welcome.** See "Signed-out visitors". It stays stacked under PR 3, because until then a player who signs in would land on a not found page.
- [x] **PR 3: the page.** A new `ClubPage` that reads `GET clubs/{code}` itself, never `session.clubs`, which holds only the clubs the account is an admin of. The header without the number of members and the picture, "OPEN hasn't verified this club", Share, Manage club for an admin (left out while the account's clubs couldn't be read), and Report this club. It has no empty sections and no "coming soon".
- [x] **PR 4: the setting.** The "Home club" switch on Profile visibility becomes "Clubs", with new words, on the field the backend has by then (question 4). It is the first of the three, because the text at Join links to it.
- [x] **PR 5: membership.** Join, Leave, home club and the number of members.
- [x] **PR 6: Members.** The list, Show more, and the search. PRs 4, 5 and 6 are one pull request, planned in `993-members.md`.
- [x] **PR 7: Rankings.** Planned in `993-rankings.md`. From here on, the words at the setting and at Join also say that a member who is in OPEN's rankings shows in the club's rankings, with their rating.
- [x] **PR 8: Matches.** Planned in `993-matches.md`. The words at the setting and at Join also say from here on that matches at a club can be listed on its page.
- [x] **PR 9: the picture.** Add, change and remove on `/manage`, the picture in the header, and Report picture. It reuses `PictureCropDialog`, `ProfilePictureSection`'s rules and `ReportPictureDialog`, taken apart where they are tied to a player.
- [x] **PR 10: your clubs.** Planned in `993-your-clubs.md`. A "Your clubs" section at the end of Home, only when you are in a club, with the home club marked. It never shows on another player's page or in the preview. Simple Home is a page of its own, so it needs its own links to the player's clubs (see Simple view).

The last pull request to merge says `Closes #993`. The others say `Refs #993`.

## Signed-out visitors (PR 2)

- `/clubs/{code}` shows the same kind of welcome as a player's link. `welcomeVisitor` decides it in the load, and `data.welcome` already makes the layout bare.
- `ProfileWelcome` gets one other line for a club: "Club pages are only for signed-in players." It takes which kind of link it is, never the code. Nothing asks the backend about the club, and the page is the same for a malformed code.
- `guard.ts` guards all of `/clubs` today. `/clubs/{one part}` has to be let through to its load, except `/clubs/new`. `/clubs/invites` with no key then gets the welcome too, as any malformed code does. The pages under a club stay guarded. `/clubs/invites/{key}` keeps every rule it has.
- `keepNext` carries only a well-formed club address, built again from its code, as `profileNext` does for a player. So `domain/codes.ts` gets the club's code type (prefix C, 8 characters). The mocks' club codes, the fixtures' and the ones made there such as `C-MOCK-0001`, fail the check character. They have to use `buildCode`, and so do tests that have one typed in.
- The same limits as for a profile: only Sign in and Create account carry it, a sign out never does, and Create account on Sign in drops it after an expired session or a sign out here.
- Check your email says how to get back: "To see the club, come back to this page to sign in. You can also open its link again."

## States

**The whole page.** Loading: `LoadingState` with `variant="page"`. Not found: `NotFound`, the same for an unknown code, a deleted club and one a moderator took down, with no word about which. Failed: `loadFailedText`, with Try again. Held for the updated terms: the API's own message, as elsewhere.

| Part | Loading | Empty | Failed | More |
| --- | --- | --- | --- | --- |
| Rankings | List shapes in the section | "No Doubles rankings to show for this club." | Message and Try again in the section | Show more, to the depth the backend gives |
| Members | List shapes | "No members to show." | The same | Show more |
| Member search | Keeps the section's height | "No name in this list matches." | The same. A 429 says when to try again | As the backend pages it |
| Matches | List shapes | "No matches to show for this club." | The same | Show more |

**Join (PR 5).**

- Before joining, a confirm says what others will see, from the player's own setting, with a link to it. The words depend on the answers to questions 1 and 2. It also says that nobody at the club approves members. It never says that a member may record or confirm matches.
- At the limit: "You're in 10 clubs, the most a player can be in. Leave one to join this one." The number comes from the backend's refusal if it sends one.
- An account with no player profile gets a link to Profile details in place of Join, as elsewhere.
- Leave asks first. For the home club it says that you will have no home club. Set as home club asks first only when it replaces another one, and names it.
- Each change is sent only after `stillSameAccount()`, because it needs no password and another tab can change the account. A press is sent once.
- With no clear answer, the club is read again and decides. If that fails too, the page says that it can't tell, never that nothing happened.
- After a change, the header, Members, Rankings and Your clubs are read again. Nothing is added or subtracted in the app.
- **A hidden member.** Joining doesn't change the number or the list. So a member who isn't shown gets a line under the actions: "You're a member. Your clubs are hidden, so you're not in the club's list of members." Without it, Join looks like it failed. Only that player sees it.

**Report this club (PR 3).** The same dialog and states as Report this organizer: one fixed reason, then sent, already open (409), can't be reported now (404) or a limit (429). Only an account with a player can report, so an account with no player profile doesn't get the button. A 404 can also mean that the club is gone. Say that a report changes nothing by itself and that the club's admins never learn who sent it. The button doesn't show for the club's own admins. That is a choice of this plan, not of backend#888.

## Privacy rules

- Rows in Members show the display name and OPEN Code link that the backend sends. No city and no rating, because backend#884 sends neither, and initials in place of a picture, as in the other lists.
- The section never says or hints that someone is missing, and never explains an empty or short list by a setting. Matches is question 7.
- An admin sees no more members than any other player.
- The member search text stays out of the address, the browser's storage and logs.
- Share sends a fixed text with no club name, no player name and no rating: "A pickleball club on OPEN". The link is always `https://app.openpb.org/clubs/{code}`. A club's name can be a person's name.
- Rows kept for Back and Forward stay in memory, for the same account only. They go on a sign out, for another account, and after a change to a privacy setting or a membership, as `features/players/kept-lists.ts` does it.
- Mocks, tests and screenshots use made-up clubs and players.

## Design notes

- **Rankings picker.** `app/AGENTS.md` says that a pick for one list goes in a Filter popover. frontend#993 asks for the Doubles and Singles picker here, and there is only one thing to pick, so it sits under the section's title. Write that exception down there in PR 7.
- **Match rows.** Nobody is "you" in this list. As in an organizer's list, a row names no winner and lists team A first. Unlike there, it is not a link, because only a match's players can open its page, and it shows the Event's name. It has no rating line, because the list is about no one player.
- **Your own row** in Rankings and Members has the quiet "You".
- **Share** is one button: the share menu, or a copy where there is none or it failed, as the invite for a friend does it.
- **Layers.** The page is in `features/clubs`. Its rankings are there too, in a section of the page that uses `features/rankings` (PR 7). Its matches are too, with a row from `features/matches` (PR 8). `features/organizer` still never imports `features/clubs`.

## Simple view

A club's page opens the standard page inside the Simple layout, as other pages without a Simple version do (question 9). So every PR checks its part there: the "Back to Home" button, 320px, and 200% text. The welcome has no Simple version either.

Simple view has its own Home (`SimpleHome`), so the section from PR 10 doesn't reach it. PR 10 adds the player's clubs there too, as large links after Find a player, only when they have one. Without it, a player in Simple view could get back to a club only by its link. With answer 5b, Simple view's Find a player needs them in the same way, because `/players` has a page of its own there too. With 5c, no page has them.

## Accessibility

- One `h1`, and an `h2` per section. The number of members is text, with "1 member" and "12 members".
- The buttons name what they do: "Join {club}", "Leave {club}". After Join or Leave, focus stays on the button that took its place, and a status says what happened.
- The search result count is announced once per answer, not per letter. Show more moves focus to the first new row.
- The initials and the picture are decorative, because the name is beside them.
- Every page here works at 320px with 200% text, with the keyboard only and in both themes. A long club name wraps. Buttons sit in an `@container`, so their labels can wrap.

## Tests

For every PR: unit tests for services and state, component tests for each state in the tables, mocks with the backend's order of refusals, axe in both themes, and the `app/AGENTS.md` paragraphs it makes false.

| PR | Also |
| --- | --- |
| 1 | `e2e/clubs.spec.ts`, `club-invite.spec.ts` and `breadcrumbs.spec.ts` at the new address. `back-while-sent-on.spec.ts` gets `/clubs/{code}` while it sends an admin on. An admin can still do everything. `isCurrent` on each address |
| 2 | Guard tests for `new`, `invites` with and without a key, the pages under a club and malformed codes. An e2e like `profile-welcome.spec.ts`: the same page for a real, unknown and malformed code, with no API call that has the code in it. An e2e like `signup-profile-link.spec.ts` that ends on the club |
| 3 | Unknown code. Each report answer. Share and copy. `large-text`, `steady-loading`, `read-once` and `focus-clear-of-bars` get the page |
| 4 | The switch reads and saves the new field. The lock for players aged 13 to 17, if question 1 is "no" |
| 5 | The 11th join. Replacing and leaving a home club. Another account in another tab. An answer that gets lost. A hidden member |
| 6 | A list, a search and a count that agree. A search that finds nobody. A late answer to an older search |
| 7 | The order as sent. The reliability level on each rating. The label only with ratings. `?format=` kept. Back and Forward |
| 8 | Rows with no link, no winner and no rating line. No text that says matches were left out |
| 9 | Add, replace, remove and report. No way to add one without two-factor sign-in |
| 10 | Nothing shows with no clubs, on Home and on Simple Home. No layout jump on either |

## Privacy Policy

A feature PR doesn't edit the policy. Each one notes its wording on frontend#778, and the policy with that wording is published before the release that needs it. Version 31, the live one, says that a player can name a home club and who sees it. These are new:

- Clubs a player joins, who sees them, and how leaving and deleting the account work (PR 4 to 6).
- That a club's member list and rankings show a player's name to every signed-in player (PR 6 and 7).
- A list of matches by club, and when a match is in it (PR 8).
- A club's picture and who can report it (PR 9), and reports about a club (PR 3).
- What players aged 13 to 17 can show. Version 31 says that they can show their home club, which question 1 changes.

The backend serves a new read as soon as it is released. So the backend's release needs the wording too, not only the app's.

## Questions for Brad on backend#884

Answered on 2026-12-28: 1a, 2a, 3a and 4b (see Decisions). The options stay here as they were asked.

They are asked and answered there. "Approved" on backend#884 accepts the recommended answers: 1a, 2a, 3a and 4b. They are here to show what each answer changes in this plan.

| # | Question | Options | What changes here |
| --- | --- | --- | --- |
| 1 | May a player aged 13 to 17 show their clubs before 18? | **a. No (recommended).** b. Yes, they start hidden and can turn it on | **a:** the switch is locked off with "You can show your clubs from age 18." (PR 4), and Join tells them that they won't be in the list (PR 5). No match with a player aged 13 to 17 is ever in Matches. **It also means accepting an exception:** a player of that age who shows their home club today is hidden by the migration, although the issue says that the migration changes nobody's visibility. **b:** no lock. But with 2a they still never appear in Members or the number, because they can't turn on player search before 18. Join then has to say that, and the setting changes only Matches and what the API sends with their profile |
| 2 | Does the member list also leave out players who hide from player search? | **a. Yes (recommended).** b. No | **a:** the note under "Player search" says that it also covers club member lists (PR 4). Join and the hidden member's line need words for "you're not in player search" too (PR 5). **b:** only the clubs setting matters, with one text |
| 3 | What happens when a player sets a home club they haven't joined? | **a. It joins (recommended).** b. It is refused | Little. The app offers "Set as home club" only to a member. **a:** the mocks join, and the limit of 10 can refuse a home club too. **b:** the mocks refuse, and the app words that for a player who left in another tab (PR 5) |
| 4 | Reuse `home_club_visibility`, or replace it? | a. Reuse it. **b. Replace it (recommended).** c. Add a second setting that starts hidden | **a:** PR 4 changes only words. **b:** PR 4 also moves to the new field, and both sides have to agree on the release order (Risks). **c goes against the decision that one setting covers all of a player's clubs,** and against "Done when" in frontend#993. It means two switches, "Home club" and "Clubs". Join says that you are hidden until you turn it on, and Members and Matches start nearly empty. Nobody is shown without choosing it, so 1a needs no exception for the new setting |

Questions 1 and 2 change text and one lock. Only 4c changes the shape of PR 4. PRs 1, 2, 3 and 9 don't depend on any of the four.

## Questions for Brad on this plan

Answered on 2026-12-28: 5a, 6a, 7a, 8a, 9a and 10a (see Decisions). The options stay here as they were asked.

"Approved" on this pull request accepts the recommendations. Each one can be answered by itself.

5. **Where does a player find their own clubs?** frontend#993 doesn't say, and without a place for them, the only way back to a club is its link.
   - **a. A "Your clubs" section at the end of Home (recommended).** The club's trail starts at Home. Nothing changes for a player with no club.
   - b. On Players, above the rankings. The trail starts at Players. It pushes the rankings down, and the page jumps when it loads.
   - c. Nowhere for now. PR 10 is dropped, and the trail still starts at Home.
6. **Does another player's profile show their clubs?** The decisions say that other players see all of a player's clubs or none, but neither frontend#993 nor backend#884 lists the clubs on a profile as work. The API already sends the home club there, and the app doesn't show it.
   - **a. Not in this work (recommended).** Members is enough to start with. It gets an issue of its own, with a backend part.
   - b. Yes, as an eleventh PR. backend#884 has to add the clubs to the profile read.
7. **May Matches explain its rule?** Many matches will be missing. A player may look for their own, not find it, and think that the app lost it.
   - **a. Yes, with one line that is always there, at every club (recommended):** "Only confirmed matches where every player shows their clubs are listed here." It says the rule, and never that something was left out of this club's list. But a reader can tell from it that matches can be missing, so it relaxes the decision a little, and backend#887's "nothing says that matches were left out". It needs Brad's yes.
   - b. No. The section has only the list. This follows the decision as written, and is what PR 8 does without an answer.
8. **Ship in steps, or all at once?**
   - **a. In steps, in the merge order above (recommended).** The first step is a page with a name, a place, Share and Report. Each later part appears when it works.
   - b. All at once. PRs 2 to 10 wait for all five backend issues, and stay open as a stack until then.
9. **Does Simple view get its own club page?**
   - **a. No (recommended).** The standard page opens in the Simple layout.
   - b. Yes, as another PR after PR 6, with the name, Join or Leave, and the members.
10. **How are players told that their setting covers more?** Backend#884 says that a player who shows their home club today must be told before more is shown. The app has never had a way to set a home club, so probably nobody has one. (Until 2026-12-28 this also counted on a reset before the pilot. There is none: backend#711.)
    - **a. Through the new policy version, which every player has to accept, asked for by a backend release before the one with backend#884 (recommended).** That does the telling. Publishing the page alone asks nobody: the backend asks once its own version number goes up. If both came in one release, the change would take effect before anybody accepted. A player who doesn't open the app between the two releases still isn't told first, so this option means accepting that for them. The new words at the switch only repeat it, because PR 4 comes after the backend's release.
    - b. Also a notice in the app for a player who has a home club. To come before the change, it has to be a pull request of its own, released before backend#884 is.
    - c. An email. That is backend work.

## Risks

- **A shared address changes its meaning.** An admin's bookmark of `/clubs/{code}` opens the player's page from PR 3 on. "Manage club" is there for them.
- **The guard.** Opening one address under `/clubs` must not open the invite's address or the admin pages. The tests in PR 2 cover each.
- **Renaming the setting (4b).** An app from before the change reads the old field. If the backend drops it in the release that adds the new one, the switch says "Only me" for everyone and can't be saved. An installed app can stay on an old version for a while. So the backend should send and take both for at least one release.
- **What can be worked out.** A player's match list shows confirmed matches with the club's name, whatever they chose. So somebody can compare it with the club's list, and work out that a player in the match hides their clubs. The app can't prevent it. The ADR for backend#887 should say whether that is accepted.
- **Rankings and Members must agree.** With 2a, a player who hides from search is out of Members. If they stayed in the club's rankings, the two lists would show who is hidden. backend#886 has to use the same rule.
- **A page taken down.** backend#888 keeps the memberships, but the page answers 404. The member can't leave the club then, and it may still count toward their 10. The backend has to say what the member and the club's admins see.

## Things a backend issue has to settle

They were noted on the issues on December 27, 2026.

- backend#884: the order of the member list, the shortest search, what joining or leaving twice answers, and both fields for a while (4b).
- backend#886: the same members as the list (2a). It also asks whether club rankings need a setting of their own. This plan assumes not, as the decision there implies. If they do, PR 7 adds a switch.
- backend#887: what a row's Event holds. The app's match type needs the organizer's OPEN Code there, and the issue says not to show the organizer.
- backend#888: a member's and an admin's view of a page that was taken down.

## Decisions

- 2026-12-27 (confirmed 2026-12-28): the admin page moves to `/clubs/{code}/manage`, and its two sub-pages keep their addresses. The emails link only to `/clubs/invites/{key}`, so no emailed link breaks.
- 2026-12-27 (recommended, to confirm): the page is its own route for everybody, admins included. It has no admin mode, so an admin sees what the players see.
- 2026-12-27: this plan has a directory of its own, because `plans/clubs/` is done and covers another audience.
- 2026-12-28 (1a, on backend#884): a player aged 13 to 17 can't show their clubs before 18. This accepts the exception that the migration hides one who shows their home club today.
- 2026-12-28 (2a, on backend#884): the member list, its search and the count also leave out players who hide from player search.
- 2026-12-28 (3a, on backend#884): setting a home club the player hasn't joined joins it, within the limit of 10.
- 2026-12-28 (4b, on backend#884): a new setting for a player's clubs replaces `home_club_visibility`. It starts from each player's current value.
- 2026-12-28 (5a): a player finds their own clubs in a "Your clubs" section at the end of Home, and a club's trail starts at Home.
- 2026-12-28 (6a): another player's profile doesn't show their clubs in this work. That gets an issue of its own, with a backend part.
- 2026-12-28 (7a): Matches explains its rule with one line that is always there, at every club: "Only confirmed matches where every player shows their clubs are listed here." It never says that something was left out of this club's list. A reader can tell from it that matches can be missing, and that is accepted.
- 2026-12-28 (8a): the page ships in steps, in the merge order above.
- 2026-12-28 (9a): Simple view gets no club page of its own. The standard page opens in the Simple layout.
- 2026-12-28 (10a): players are told that their setting covers more by the new policy version, which a backend release before the one with backend#884 asks them to accept. This accepts that a player who doesn't open the app between the two isn't told first.
- 2026-12-29: PRs 4, 5 and 6 are one pull request. After a change the club, the settings and the memberships are read again, and the page shows only what they say.
- 2026-12-29: the header leaves the number of members out at 0. A member who isn't in the list would read "0 members" beside "You're a member."
- 2026-12-30 (PR 7): the Doubles and Singles picker is under the title of Rankings, and the pick is in `?format=`. The other format is read only once it is picked, because the rankings and the members share 30 reads a minute and 300 a day.
- 2026-12-30 (PR 7): Join, Clubs, Player search and Appear in rankings say what they decide about a club's rankings. Join asks again when the player would be ranked now and the question didn't say so. There is no switch of its own for a club's rankings (backend ADR 0175).
- 2026-12-30 (PR 8): the matches load with the page and are read once. A join, a leave and a home club change don't read them again, because who is a member has no part in the list.
- 2026-12-30 (PR 8): the Clubs setting alone decides whether a player is in clubs' lists of matches, also at clubs they aren't in. So Join says that it is so whether they join or not, and asks again when their clubs were turned on meanwhile. Player search says that it doesn't change these lists.
- 2026-12-30 (PR 8): a match there is a row of its own (`NeutralMatchRow`), about no player: no result, status, rating line or link, not even for the player's own match.
- 2027-01-01 (PR 10): Home and Simple Home wait for the player's clubs with their other reads, so nothing moves. A failed read shows a message with Try again, because "no clubs" would be wrong.
- 2027-01-01 (PR 10): a row in Your clubs has the name, the place and "Home club", and no picture, like the Clubs section on Organize.
- 2027-01-01 (PR 10): Simple Home loads only in Simple view. The standard Home would otherwise pass its budget for the first download.
