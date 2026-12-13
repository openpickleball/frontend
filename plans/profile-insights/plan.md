# Profile and Insights

**Status:** done

## Goal

A player's profile (Home and `/players/[code]`) is short and calm: the name, a Singles tile and a Doubles tile with each format's record, the recent matches. The detail moves to Insights, a page of its own with the format picker, the rating chart, Stats and the lists behind them. Players is one page for search and rankings. The work follows #430, from the maintainer's feedback on 2026-12-05, and builds on `plans/home-ratings-profile/`.

## Steps

- [x] #484 Drop the format picker from profiles and tidy match rows
- [x] #485 Turn Ratings and stats into Insights with an Every change page
- [x] #486 Move Partners to its own page under Insights
- [x] #487 Show rankings and search on one Players page
- [x] #504 Tidy the Insights headings and Every change rows (follow-up to #485)

## Decisions

- 2026-12-12, maintainer (#555): Head-to-head comes off Insights. A "Compare with you" button under the header of another player's profile opens its own page, `/players/[code]/compare`: a back link to the profile, the compact header with a "Compare" label, the format picker in `?format=`, and "Your record" (You against {name}, and for Doubles You with {name} as partner). The word "head-to-head" is no longer shown anywhere in the app. Only the Insights chart, Stats and the "Partner stats" link remain. Decided from mocks.
- 2026-12-11, maintainer (#563): Doubles leads wherever formats appear (tiles, the format pickers on Insights, Rating history and rankings, their defaults, and the order of stats and search ratings). The order is fixed, Doubles then Singles, for every player. On Home and a profile, "Current ratings" shows the Singles tile only when the player has a singles rating, and a player with no rating at all gets one Doubles tile with "No Doubles rating yet". The pickers on Insights and Rating history always keep Singles, even for a player with no singles rating: picking it shows the format's own empty state. This replaces the two 2026-12-06 decisions below that say both tiles always show.
- 2026-12-07, follow-up to #485 (#504): on Insights the Stats block drops its format heading ("Singles" or "Doubles"), because the format picker above already names the format. Its Demonstration label moves next to the Stats title, as Head-to-head already does with its picked format. Stats with no picked format keeps its format headings. On Every change each row drops "Rating after: X · Reliability: N out of 100" (and "Rating removed" with it). The row still shows "Rating +0.04" as the backend sent it, and no rating is worked out in the frontend.
- 2026-12-06, maintainer, approved from mocks built in real code: a profile has no format picker. "Current ratings" always shows a Singles tile and a Doubles tile. Each tile ends with that format's "Played N · Won N · Lost N", taken from the backend stats as sent and never added up (`RecordLine`). The "Ratings and stats" link becomes "Insights". This replaces the #408 rule that a profile has row one of the picker (`plans/home-ratings-profile/`). The link still opens `/players/[code]/ratings`, and the picker stays on that page until #485. (Since 2026-12-12 the tiles show only the rating and its reliability: see `plans/round-reliability/`.)
- 2026-12-06, review: both tiles always show once the ratings have loaded. A format with no rating says "No Singles rating yet" or "No Doubles rating yet" in its tile, and that tile still ends with the format's record when the stats have one. With no rating at all, the line "Ratings come from confirmed matches." follows the two tiles. Loading, a failure and a 404 still show their own line and no tiles. When the stats are there, the record replaces the tile's own "N matches" line, so the same count is not shown twice.
- 2026-12-06, maintainer: player names in a match row (`PlayerMatchRow`) are plain text. On Home the whole row opens the match, with a chevron, like a row on Matches. On a public profile a row is not a link, because only the match's players can open the match page.
- 2026-12-06, maintainer: on the match page the names on the scoreboard link to the players' profiles. A private player has no code, so no link.
- 2026-12-06, review: the scoreboard is read once by a screen reader. The drawn board is the accessible one: it has the roles of a table (`table`, `row`, `columnheader`, `rowheader`, `cell`), so a team's names (the links), the "Won 2–1" tag and the points are read together. The hidden table and the hidden result sentence are gone, because links inside a visually hidden copy would be tab stops nobody can see. The drawn "G1" labels are hidden from screen readers and the column header says "Game 1" instead.
- 2026-12-06, maintainer: `/matches` has a "Home" back link above its title, like other pages.
- 2026-12-06, maintainer, approved from mocks (#487): on the Players page a query of 3 or more characters hides the format and area pickers and the rankings, because search does not filter by format or area. Clearing the box brings them back on the same picks.
- 2026-12-06, maintainer, approved from mocks (#485): Ratings and stats is Insights, at `/players/[code]/insights`. `/players/[code]/ratings` and `/ratings/history` redirect there, keeping `?format=`. The page follows one picker: the rating chart alone (no Chart or Table switch), an "Every change" link, Stats, then Head-to-head in the picked format, with no repeated format heading. "Other changes" and Partners leave it (Partners move in #486). `/players/[code]/insights/history` is "Every change": every change in the picked format, recounts mixed in, each row showing the change as sent ("Rating +0.04"). On your own page a match update opens its match.
