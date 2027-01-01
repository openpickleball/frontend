# Clubs

The rules that are only about clubs (frontend#518 and frontend#993): the admin pages, a club's page, its rankings, members and matches, and your clubs on Home. Read [app/AGENTS.md](../../../../AGENTS.md) too. Its rules hold here, and its Layout section has the rules that clubs share with other features.

Paths start at `app/`, and `plans/` is at the root of the repository. A file named alone is in this folder.

## Rules in app/AGENTS.md

These name clubs and stay there, because other features follow them too:

- Organize, `session.clubs`, the club field in a new Event, and what a club admin may not do ("Clubs" under Layout)
- The report section, sharing a link and the match row, which a club's page shares with other pages ("Parts that a club's page shares")
- A club's picture and a player's picture are built from the same two parts ("Profile pictures")
- A club's invite follows every rule of an organizer's invite ("An organizer's invite")
- The Clubs switch ("Clubs on Profile visibility")
- What a signed-out visitor sees at a club's link ("A player's link"), and the club's page in `next` ("Log in with OPEN")
- The trails of the club pages ("Breadcrumbs") and the large text check ("Large text")

## Admin pages

Backend ADR 0021, `plans/clubs/`.

- Any player creates a club at `/clubs/new`.
- A club's admin page is `/clubs/{code}/manage` (`ManageClubPage`), for its admins only: the profile with Edit, and the way to Organizers (which organizers may use the club's name, by OPEN Code, because the backend gives no name) and Admins.
- Editing a club, and everything on its Organizers and Admins pages, needs two-factor. An account known to have none still sees the club's details, with the prompt, and the app reads neither list.
- The backend never says why a name is locked, so neither does the page.
- A 404 on a removal has two meanings, so the list decides, or the clubs for your own row.
- Leaving goes to another page first and reads the clubs after that.
- `/manage` reads `session.clubs`, so the club's page passes on whether OPEN took the club down (`noteTakenDown`), and nothing else, because its name and place can be older than an edit that just landed.
- A change refused with `club_taken_down` reads the clubs again.

### The club's picture

`plans/club-page/993-picture.md`. The words are in `picture-copy.ts` and the calls in `picture-services.ts`.

- After the profile the admin page has the club's picture (`ClubPicture`), for an admin with two-factor. It shows the picture in `session.clubs`.
- The text beside the upload asks for a logo or a photo of the place, not of people, and says who sees it: keep both.
- Each change first asks who is signed in (`stillSameAccount`), and sends nothing for another account or once the page is gone.
- It takes only the picture into `session.clubs`, so an edit that landed meanwhile stays, and an edit's answer keeps a picture that changed meanwhile (`updateClub`).
- With no clear answer the clubs are read again and decide what shows, and the page says that it can't tell, never that nothing was saved.
- While OPEN has the club taken down, the picture can only be removed.
- After a 409 `picture_upload_blocked`, Add and Change go for that visit. Never say or hint there that somebody reported the picture.
- When the app learns there that the account has no two-factor, the parts that need it go, and focus that was in them goes to the page's two-factor notice.

## A club's page

`/clubs/{code}`, `plans/club-page/`. It is `ClubPage`, for every signed-in player: the picture or initials, name, place, "OPEN hasn't verified this club.", Share, and a report. Its rankings, members and matches are lists of their own, below.

### What it reads

- It reads `GET clubs/{code}` itself (`ClubView`), never `session.clubs`, which holds only the clubs the account is an admin of.
- It waits for `session.clubs`, the player's code, their settings and, for a member, `GET me/clubs` too, so nothing moves once it shows, but a failure of any of them never hides the club.

### A club that OPEN took down

- An unknown code and a club that OPEN took down get the same not found page, so never say which.
- The backend still gives a taken down club to its admins: they read that OPEN took it down, here and on `/manage`, with no Share and no word about a report.
- A club that OPEN took down has no Join and no home club, and a member can still leave it.

### Manage, Share and report

- "Manage club" shows only for an admin whose clubs were read, and the report only for a player known to be no admin: after a failed read of the clubs (`ClubView`'s `admin` is null) neither shows, so an ordinary player gets no report on that visit either.
- The club's admins and an account known to have no player get no report.
- Share sends a fixed text and `https://app.openpb.org/clubs/{code}`, never the club's name, because anyone can type any name.
- While the club has a picture, the report section also has "Report picture" for the same players, through `ReportSection`'s `more`. It stays after the club itself was reported, because the two are apart.
- Never say that somebody reported a club or its picture.

## What the three lists share

- The reads of the rankings, the members and the matches share one limit: 30 a minute and 300 a day for each account. A visit takes three of the 30 a minute.
- The page keeps the rankings, the members and the matches for Back together, under one key and one stamp, each null when it can't be kept: a list whose new read is out is never kept, because its rows are from before the change.
- A change of clubs moves the page on to the new stamp without reading the matches, so they also have a stamp of their own that counts only the settings saves (`settingsStamp` in `services.ts`), and they aren't kept once it moved.
- No list waits for another (`e2e/steady-loading.spec.ts` checks each of the three last, with nobody, one and many ranked, and with none, one and five matches).

## Rankings

Backend ADR 0175, `plans/club-page/993-rankings.md`. They are the section right before Members, for every signed-in player.

- `ClubRankings` (`club-rankings.svelte.ts`) holds one `RankingFeed` for each format, and `listClubRankings` in `features/rankings` reads them.
- The rows are as sent, with the rank, the rating and its level, and the app sorts, ranks and counts nothing.
- The format picker is under the section's title, and the route keeps the pick in `?format=` (`signed-in-page.svelte`, a component of its own, because keeping it replaces the address, which must not happen on a visitor's welcome).
- Because of the shared limit, the other format is read only once it is picked, a format that has loaded isn't read again, and a pick lets the other one's read finish.
- After a failed read only a press asks again (Try again, Show more or a pick), never a navigation.
- After a join, a leave or a home club change (`changed()`), the format that shows is read again with its rows there until then (`RankingFeed.refresh`), and the other one is dropped.
- The loading shape has two rows on purpose.
- Never say or hint that somebody is missing from the rankings or that a club has no rated members, and never call a rating there official or an OPEN rating (`member-copy.test.ts`).

## Members

Backend ADR 0173, `plans/club-page/993-members.md`.

### Join, Leave and the home club

These are `Membership` (`membership.svelte.ts`).

- `is_member` decides which button shows, never the list, because a member who hides their clubs or isn't in player search is in no list.
- An account with no player gets a link to Profile details in place of Join.
- An admin who gives up that role reads about the role (`leaveText`, `youLeftAdmins`), never that they left the club, because they can still be a member.
- `setHomeClub` sends `home_club` and nothing else, because a null erases the choice.

What Join says:

- The player can be in the club's rankings with their rating when their settings allow it. Join asks again when they would be ranked, listed or in the matches now and the question didn't say so (`Seen` in `membership.svelte.ts`).
- What it says about the club's matches is under Matches, below.

Before the send:

- Another tab can have changed what the page knows, so the press that sends first reads what its question depends on: the settings for Join, `GET me/clubs` for the others, never the club. Then come `stillSameAccount()`, the decision and one send.
- When the change would do more than the player agreed to, nothing is sent and the dialog asks again (`#askAgain`), with its button held for a second (`held`), so a double press can't accept it unread.
- When nothing is left to do, nothing is sent and the page says what is so now.
- After a failed read, Join and Leave ask once with the words for "not known", and the home club stays as it is.

After the send:

- `ClubView.refresh()` reads the club, the settings and `GET me/clubs` again, and that is what shows, once `stillSameAccount()` has passed again: the app adds and subtracts nothing.
- After no clear answer that read decides, and when it fails too the page says that it can't tell.
- A clear answer whose read failed shows without the number of members.
- When that read finds the club gone, the not found page shows and a toast says what became of the change, never why the club is gone.
- `changeOwnClubs` counts each change with `noteOwnChange()`, so a list from before it never comes back.

### The list

It is `ClubMembers` (`club-members.svelte.ts`).

- It has names in the order sent, Show more, and a search by name after a pause, from 3 characters (not UTF-16 units). The box stays once it has shown.
- Because of the shared limit, Back reads nothing, and clearing the box doesn't either, except when a change dropped the whole list or it never came.
- After a 429 nothing is sent by itself.
- The text and the names never go in the address, the browser's storage or a log.
- Never say or hint that somebody is missing from the list, that the club checked its members, or that a member may record or confirm a match (`member-copy.test.ts`).
- The header leaves the number out at 0.

## Matches

Backend ADRs 0176 and 0177, `plans/club-page/993-matches.md`. They are the section right after Members, for every signed-in player.

- The list is `ClubMatches` (`club-matches.svelte.ts`), 5 at a time, in the order sent. The app sorts, counts and filters nothing.
- A row is `NeutralMatchRow` in `features/matches`. app/AGENTS.md says what it leaves out.
- The line "Only confirmed matches where every player shows their clubs are listed here." shows at every club and in every state.
- That line is the only thing the page may say about the rule: never say or hint that a match was left out of this club's list, that nobody has played there, or that a setting is why the list is short or empty (`member-copy.test.ts`).
- A join, a leave and a home club change don't read the list again, because who is a member has no part in it.
- The Clubs setting of every player in the match decides, also at clubs the player isn't in, and player search doesn't. So Join says that it is so whether the player joins or not, and never suggest that not joining, leaving a club or leaving player search keeps a match off the page.

## Your clubs on Home

`plans/club-page/993-your-clubs.md`. The way back to a club without its link.

- Home ends with "Your clubs" (`YourClubs`), and Simple Home has a large link for each club after Find a player. Both read `GET me/clubs` through `MyClubs` on each visit, and show the clubs in the order sent, the home club first and marked.
- They are the clubs the player is in, never `session.clubs`, which holds the clubs the account is an admin of.
- With no club nothing shows, not even a title. A failed read is not "no club": both pages say that the clubs didn't load, with Try again.
- They show on your own Home only, never on a player's page or in the preview, and nothing asks for them there.
- Home has a budget for its first download. So its read and its words are in `memberships.ts` and `your-clubs-copy.ts`, apart from `services.ts` and `copy.ts`. Import from those two in what Home shows.
