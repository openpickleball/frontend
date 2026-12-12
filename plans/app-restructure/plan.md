# App restructure

**Status:** active

## Goal

Fewer pages and nav entries. Home becomes the player's own profile: what needs them, who they are, their ratings and their recent matches. Matches holds the full match list and how each match moved the player's rating. Settings holds everything the player changes about their account, including their profile details. Recording a match stays, but as a button rather than a tab, because most matches come from leagues, tournaments and events.

This builds on the design pass in frontend#430.

## Principles

1. Rating history and the match list are one page: Matches. A match page says how much that match moved the player's rating.
2. Ratings and match content live mostly on Home, which becomes the profile page. Detail pages can stay, without their own nav entries.
3. Needs you and Notifications are one section on Home.
4. Recording a match is a button on Home and an entry in the phone Menu, not a tab.
5. Profile and Settings become Settings, because Home is the profile.

## Proposed map

| Area | Today | Proposed |
| --- | --- | --- |
| Side nav | Home, Notifications, Record a match, Matches, Ratings, Rankings, Players, [Events], Profile, Settings | Home, Record a match, Players, [Events], Settings |
| Phone tab bar | Home, Record, Matches, Ratings, Menu | Home, Players, Menu |
| Phone Menu | Rankings, Players, [Events], Profile, Settings | Record a match, [Events], Settings, help links |
| Bell and theme | Phone top bar; desktop side nav entry and side nav bottom | Phone: top bar. From `lg`: the bell on the logo row of the side nav, and the theme toggle in the side nav foot |
| Side nav foot | Send feedback row, Sign out, Theme | Sign out on the left; feedback and theme icon buttons on the right, identical in style |

The Decisions below supersede the page notes in this section where they differ.

- **Home (`/`):** Needs you (matches waiting on the player, then unread notifications), who you are (name, place, division, code with Copy, a link to the public profile), Ratings (Singles and Doubles, current rating, stats, chart), 5 recent matches with "All matches", and a Record a match button.
- **Needs you and Notifications:** the data stays two sources. Needs you is live match state and leaves when acted on. Notifications are an event log with read state. Home shows both in one section and leaves out a notification about a match already listed above. `/notifications` stays as "All updates", linked from that section, with no nav entry. The bell and the side nav entry go. Home's nav item shows the Needs you count, or a dot when only notifications are unread.
- **Matches (`/matches`):** the full list with its filters. Each row shows the player's rating change, and rating changes that did not come from a match get their own rows. `/ratings/history` redirects to the player's own Ratings and stats page (2026-12-06).
- **Match page:** shows the player's rating change for that match.
- **Players (`/players`):** Search and Rankings as two views. `/rankings` keeps working.
- **Settings (`/settings`):** Account gains a Profile details row. Every settings page keeps its address.
- **Record a match (`/record`):** reached from Home, the phone Menu, the top of the side nav, the Matches empty state, and a `shortcuts` entry in `static/manifest.webmanifest`.
- **Redirects:** `/ratings` (keeping `?format=`), `/profile/ratings` and `/profile` go to `/`. `/ratings/history` goes to the player's own Ratings and stats page (frontend#477).

No backend email or notification links to `/ratings`, `/profile` or `/notifications`, and the manifest's `start_url` is `/`, so the redirects only cover bookmarks.

## Steps

- [x] Mocks for the whole map, reviewed by the maintainer on 2026-12-05
- [x] Post the agreed map on frontend#430
- [x] PR 1 (frontend#461), Home as the profile: Home renders `PlayerProfile` for the player, plus the code with Copy, "See your public profile", "Edit details", 5 recent matches with "All matches" and a quiet Record a match link. Needs you leaves Home.
- [x] PR 2 (frontend#462, merged as #465), Notifications: the "{n} matches need your attention" row at the top of `/notifications`
- [x] PR 3 (frontend#463), nav: the new side nav, tab bar and Menu, the bell on the side nav's logo row from `lg`, Sign out with feedback and theme icon buttons in the side nav foot, the bell count or dot, Profile details in Settings > Account, redirects for `/profile`, `/profile/ratings` and `/ratings`, and a manifest shortcut to Record a match. After PR 1.
- [x] PR 4 (frontend#464), Players with Rankings: Search | Rankings, `/rankings` opens the Rankings view. After PR 3.
- [x] PR 5 (frontend#477), the Ratings and stats page and the shorter profile
- [ ] Later, Matches with rating history and the change on the match page, after backend#465 and backend#500

## Decisions

- 2026-12-05: the maintainer set the five principles above. Placement may change once the mocks are reviewed.
- 2026-12-05, from the mocks: Home is the public profile layout (`PlayerProfile`) plus the code with Copy, "See your public profile" and "Edit details". Needs you leaves Home. Matches has no nav item: Home shows 5 recent matches and "All matches". Record a match is a plain side nav item right under Home, a phone Menu entry and a quiet link on Home. Phone tab bar: Home, Players, Menu.
- 2026-12-05: Notifications is one page behind the bell, with no nav item. At the top, only while the Needs you count is 1 or more, one row reads "{n} matches need your attention" and opens `/matches?show=needs-you`. Below it, the notifications list, each row opening its own match. Notifications are events with read state, so they can't give the live count.
- 2026-12-05: the bell has no nav item. On phones it is in the top bar with the theme toggle. From `lg`, the bell sits alone at the right end of the side nav's logo row, so it is at the top on both sizes. The side nav foot has Sign out on the left and two icon buttons on the right, feedback then theme, in one style (ghost icon button, same size, icon size and colour), their right edge in line with the bell. The Send feedback row goes. A slim top-right bar (tried first) and the bell beside the theme toggle by the logo were mocked and dropped. Side nav: Home, Record a match, Players, [Events], Settings.
- 2026-12-05: Rankings lives inside Players as a second view (Search | Rankings), with no nav entry of its own. `/rankings` keeps working and opens that view.
- 2026-12-05, PR 3: Rankings keeps a side nav and Menu item until PR 4 moves it into Players, so it stays reachable. The layout reads the player's code with `myCode.peek()`, read only, so the bell counts on every page. the side nav's Matches pages mark no item, which is the simplest rule. `isCurrent` marks Home on `/`, `/notifications`, `/profile` and `/profile/ratings`, Players on `/players*`, Rankings on `/rankings`, and Settings on `/profile/details` as well as the other settings pages. The bell shows the Needs you count, or a dot when only notifications are unread, and its name says both. The `/profile`, `/profile/ratings` and `/ratings` pages are gone, and their `+page.ts` files redirect to `/`.
- 2026-12-05, PR 4: Players has two views in one address: `/players` (Search) and `/players?view=rankings`, with the ranking's `format` and `area` after it. Each view change is a history entry, so Back returns to the other view. The page has one h1, "Players", and the Segmented control sits under it. `/rankings` redirects (308) to the Rankings view, keeping `format` and `area`. Rankings loses its side nav and Menu item, and Players is current on both views. The player page's back link says "Rankings" after the Rankings view.
- 2026-12-06, the Ratings and stats page (frontend#477): `/players/[code]/ratings` is a page for any player with the full detail: Rating history, Stats, Partners, and on your own page "Other changes" (rating changes that did not come from a live update after a match). It is reached from a "Ratings and stats" link on the profile, keeps the picked format in `?format=`, and has the same privacy as the public profile. Its back link is Home on your own page and the player's profile on another's. Home is current on your own, Players on another player's. `/ratings/history` redirects to your own page, and Home's "Every change" link is gone.
- 2026-12-06, the shorter profile: Home and the public profile keep identity, the picker, the rating tile, a quick line "Played N · Won N · Lost N" (backend numbers only, no computed win share), the "Ratings and stats" link and the recent matches. The full stats, Partners and the chart moved to the Ratings and stats page. (Since 2026-12-12 the tiles show only the rating and its reliability: see `plans/round-reliability/`.)
- 2026-12-05, Head-to-head moves from the public profile to that player's Ratings and stats page, after Partners. It is left out on the player's own page.
- 2026-12-06, rating change on rows: each match row shows the player's rating change, and rating changes that did not come from a match get their own rows (frontend#476).
- 2026-12-06, the match page waits for backend#500 before it shows the player's rating change.
- 2026-12-06, the "why" explanation of a rating change waits for backend#501.
- 2026-12-06, there is no Record a match link on Home: the side nav, the phone Menu, the Matches empty state and the manifest shortcut reach it.
- 2026-12-06, the passkey offer moves out of Home to a step on the sign-in page (frontend#475, see `plans/passkeys/plan.md`). Home and Notifications show nothing for it, and the bell has no dot for it.
- Provisional: wait for backend#465 rather than joining rating history to matches in the app.
