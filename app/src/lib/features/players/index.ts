/**
 * Players: the signed-in player's own OPEN code, their profile and settings, their ratings, and
 * other players' profiles.
 *
 * How to use it
 *
 * - `myCode` is the app-wide store. Call `myCode.load()` when a signed-in screen opens, except a
 *   player's pages, which only read (`pageOwner`), so viewing one never asks for the viewer's
 *   own details. It asks
 *   `GET me/player`. The backend usually creates the player when the email is verified (backend
 *   ADR 0094). When the account has none yet, it asks `GET me/signup-details` and never creates
 *   one by itself. Read `myCode.status` and `myCode.code`. `status === 'ready'` means `code` is
 *   set. `'confirm-details'` means details from sign-up wait for the player to check
 *   (`myCode.signupDetails`): `OwnCodeGate` shows them with "These are my details"
 *   (`myCode.confirmDetails()`, `POST me/player` with `{}`) and "Change details"
 *   (`myCode.changeDetails()`). `'needs-details'` means the backend needs the details: the gate
 *   shows its details form, filled in after Change details and empty otherwise, which calls
 *   `myCode.submitDetails()`. `'refused'` is the age refusal, and `'unverified'` an email that
 *   is not verified yet. `'mfa-required'` is a 403 `mfa_required`: the account needs
 *   two-factor, or this session has not passed it. The gate shows each of them, and for
 *   `'mfa-required'` offers the code prompt when two-factor is on, and the two-factor settings
 *   otherwise: when it is off, and while it is unknown or could not be read again.
 *   `'agreements-required'` is a 403 `agreements_required` (backend ADR 0082): the gate points to
 *   the notice above the page, and the root layout loads the code again after the accept.
 *   Anything else, including no answer (offline), is `'error'`. The code always comes from the backend: the player can't
 *   type it in or change it, and nothing is kept in the browser.
 * - Call `myCode.reset()` on every sign-in and sign-out, so the next account never sees the
 *   previous one's code. The root layout does, when the account changes and on sign out.
 * - `OwnCodeGate` finds the code and renders its `children` snippet with it, or the right
 *   fallback: loading, signed out with a Sign in button, an error with Try again, the details
 *   to check, the details form, the refusal, the unverified email with Try again, or the two-factor explanation. Props set each page's copy.
 *   Matches, record and profile all use it, so loading, error and retry behavior lives in one
 *   place.
 * - `CodeStrip` is the player's code on one line with Copy code, as `codeRow`, at the top of Home.
 * - `ShareProfile` is the "Share profile" button beside it, on Home only (frontend#898).
 * - `SharePlayerCard` is the button under the rating tiles, on Home only (frontend#922). Show it
 *   only where `canShareCard` allows it.
 * - `SettingsPage` is a page under Settings: a back link to Settings, then the title.
 * - `myCode.status === 'signed-out'` means nobody is signed in. The route guard owns that.
 * - Ratings: `fetchRatings(code)` reads `GET players/{code}/ratings` (backend#53) and returns
 *   `null` on its 404. `RatingsCard` shows what the backend sent: every rating with its
 *   reliability and a Demonstration label, each tile the `Card` component's content part (`CardContent`).
 *   Doubles is the first main tile and always shows (with "No Doubles rating yet" when empty).
 *   Singles follows only when the player has a singles rating. It shows only Singles and Doubles
 *   (maintainer rule, 2026-11-29), so with only breakdown ratings it shows the empty Doubles tile.
 *   It computes nothing about a
 *   rating, and never calls a number an OPEN rating. `MyRatings` loads the ratings for one code at a time, and
 *   drops late answers for an earlier code. `RatingsCard` takes an optional `name` (another
 *   player's display name): its loading, failure and empty lines then speak about that player,
 *   not "your" ratings. Without it, the Ratings tab and Home read as before.
 * - Another player's profile at `ROUTES.player` (`/players/[code]`, guarded).
 *   `fetchPlayerProfile(code)` reads `GET players/{code}` (`get_player`) with the code as typed,
 *   and returns the name, code, city, region, gender and age the backend sent,
 *   or `null` on its 404 (an unknown or malformed code, or an inactive account). A null city,
 *   region, gender or age means hidden or empty, and the page shows nothing for
 *   it. The page shows the gender and age as one line under the name, built by
 *   `divisionAndAgeText` ("Man · Age 42", or whichever is sent).
 *   `PlayerProfileView` loads the profile and the ratings at once, drops late answers for an
 *   earlier code, and keeps the ratings' own state.
 *   It stays loading until both have settled (a 404 or failure on the profile ends it early),
 *   so the page waits for both before it shows the profile, and a hidden player's ratings
 *   section never appears. `load` and `retry` resolve once the page settles (at once on a
 *   profile 404 or failure, even while the ratings still load), with `true` only while their run
 *   is current, and the page moves focus to the title after Try again only then.
 *   `PlayerProfile` is the page body: an `Avatar` with the profile's picture when the backend
 *   sends one, and the initials otherwise, the name as the title, the code, "City, Region", then
 *   `RatingsCard` with `name`. With a `viewer` code that is not the profile's, and a picture, it
 *   shows "Report picture" (`ReportPictureDialog`).
 *   A 404 on the profile shows `NotFound`, any other failure an alert with Try again, and a
 *   404 on the ratings leaves the ratings section out. Your own code shows the preview of
 *   what other players see, with `PreviewNote` above the header (see `pageOwner` below).
 *   `PlayerProfile` takes an optional `section` (`ProfileSection`: `load(code)`, which never
 *   rejects, and `cancel()`) and two snippets, each given the profile: `history`, shown right
 *   after Stats, and `children`, shown last, below whichever of Stats, `history`, Your record
 *   and Partners it was given. The page loads the section with the ratings, waits for it, and
 *   loads it again on Try again. The route passes the rating history and the match feed from
 *   `features/matches` this way, because that feature already imports this one: the rating
 *   history in `history`, so the chart sits right below Stats, and the matches in `children`.
 *   It also takes an optional `stats` (`PlayerStatsView`), loaded as one more section, so the
 *   page waits for it and Try again loads it again, and shows it as "Stats" (`FormatStats`)
 *   below the rating, above `history`, your record and `children`, whichever
 *   are given. A stats 404 leaves it out. With `pick` (a `FormatPick`) and
 *   `detail`, the format picker's row one sits above the chart the route passes in `history`,
 *   and Stats and the chart show the picked format, opening on Doubles (frontend#408). A profile
 *   has no picker: "Current ratings" always shows a Doubles tile (empty message when unrated), and
 *   a Singles tile only with a singles rating. A tile holds the format, the rating and the
 *   reliability mark, and nothing else. Each format's match count and when it was
 *   last played are in the section's info popover (`ratingTerms`), and the record is on
 *   Insights (frontend#562). The profile shows only Singles and Doubles (maintainer rule,
 *   2026-11-29): the tiles, the stats and the chart show only those. The
 *   profile shows reliability once, on the tiles, and the stats' mean ratings show none. Your
 *   own code has the same sections, as the preview.
 * - Rating history: `fetchRatingHistory(code, offset)` reads a page from
 *   `GET players/{code}/rating-history` (`list_player_rating_history`), newest first, and returns
 *   `null` on its 404 (an unknown code or an inactive account). Every signed-in player sees it
 *   (backend ADR 0097), without the doubles categories while the gender is hidden.
 * - One format picker (frontend#408). `FormatPick` holds the one format the Insights pages and a
 *   player's profile show: Singles or Doubles. It opens on Doubles, and any other known format
 *   in the address opens on Doubles too.
 *   `FormatPicker` draws it as one `Segmented`, "Format", which does not wrap.
 *   `query` keeps the pick in the address (`?format=`, empty for Doubles). `addressPick` in `routes/players/[code]/insights/`, for the
 *   Insights routes, opens on the address's format and replaces the address on each pick,
 *   so a reload keeps it. A profile has no picker.
 * - The Insights page is `/players/[code]/insights`, `PlayerProfile` with `detail`: the player's
 *   name as the title, the picker, the Rating history chart (no Chart or Table switch: a summary
 *   above the plot, the reliability strip, the See the numbers table, a disclosure built from the
 *   same changes, and a How this works link, frontend#787; its time range kept in `?range=` after
 *   `?format=`, on this page only), an
 *   "All changes" link in its header, the highest rating, the full Stats (with a "Partner stats" link in its header for Doubles). Partners and "Other changes" are not on it. The profile (Home and
 *   `/players/[code]`) links to it as "Insights" in the "Current ratings" header.
 *   `/players/[code]/insights/history` is "Rating history": the picker, then `EveryChange`, every
 *   change in the picked format, recounts and removals among the updates after a match, in the
 *   same change list. A row shows its change as sent ("Rating +0.04"), and on your own page a
 *   row for a match update opens that match. `/players/[code]/ratings` and `/ratings/history`
 *   redirect to Insights, keeping `?format=`. The backend cannot filter its history by format, so `FormatHistory` reads the whole
 *   history the chart reads (`RatingHistorySeries`, the latest 500 at most, with a line saying so
 *   when there were more) and keeps the picked format's changes in the order sent; a new pick
 *   starts on its first page. It fits `HistoryPage`, which `RatingHistory` lists with Newer and
 *   Older. `RatingHistory`'s optional `row` snippet draws a row in place of the plain one, given
 *   the change and the plain row. A plain row (a recount, a removal, or a match the viewer cannot open) has what
 *   happened as its title (`CHANGE_KINDS`: after a match, a recount, or removed by a recount),
 *   the date below it, a line on why, the numbers, and for a recount or a removal its Lucide
 *   icon (`refresh-cw`, `circle-minus`) where a match row has its chevron. A live update also
 *   carries its match's code (`match`) and its change (`delta`), as the backend sent them. The
 *   app works no change out.
 * - Rating history chart. `RatingHistorySeries` reads the whole history for a code: pages of 100
 *   (the backend's largest) until it has `count` or the backend sends an empty page, at most 5
 *   pages, with `truncated` when there were more. A page of rows the app does not know does not
 *   end the read (`RatingHistoryPage.sent`), and a change repeated across pages is kept once. It fits `ProfileSection`, drops late answers, and its `status` is `idle`,
 *   `loading`, `ready`, `hidden` (a 404) or `error` with `errorKind`. `rating-history-chart.ts`
 *   holds the pure helpers: the formats with a point to plot, one format's changes oldest first,
 *   the runs a `removed` change breaks the line into, the y axis (a drawing scale) and the signed
 *   change text. `RatingHistoryChart` is our own SVG line chart: the page's picked format
 *   (`format`; left out, the format of the newest change), the Demonstration label, a line when a
 *   recount removed the rating and a tooltip on hover and focus. A picked format with nothing to plot says "No Doubles
 *   rating changes yet." and so on, then "The chart starts with the first match that counts.". A point links to `/matches/{code}` only with `linkMatches` and a code, because the
 *   backend shows a match page only to its players. Linked points share one roving tab stop
 *   (arrow keys, Home and End), focus keeps its ring whatever the pointer does, and a click on the
 *   plot opens the match the tooltip shows. Unlinked points are not tab stops. It charts only Singles and Doubles
 *   (`mainFormatChanges`): the format it opens on and the Demonstration label read only those,
 *   and a history with nothing to plot there but points in the breakdown says "No Singles or
 *   Doubles rating changes yet." (or "in the latest 500." when the read stopped there). With no
 *   change at all it says "No rating changes yet.". Each empty state that says "yet" adds "The
 *   chart starts with the first match that counts." (`ChartUnlock`). It has no Chart or Table
 *   switch: a one-sentence summary sits above the plot, a strip under it shows the reliability
 *   level sent with each change (frontend#791), then the See the numbers table (a disclosure,
 *   closed at first, built from the same changes, newest first) and a How this works link to
 *   openpb.org (frontend#787). A time range (frontend#566, `chart-range.ts`) keeps only the changes recorded
 *   from a cutoff on (now less 12, 6, 3 or 1 calendar months): `range` is the page's pick and
 *   `onrange` shows a labelled "Time range" select above the chart, offering All time and each
 *   shorter range that keeps fewer plotted points than the next longer one, hidden when only All
 *   time is left. A pick that is not offered shows the shortest longer range. An empty range says
 *   "No Doubles rating changes in the last month." and so on, or "Nothing to chart in the last
 *   month." when it holds only a removal. `PlayerRatingHistory` is the profile's "Rating history" section,
 *   left out on a 404, linking points when `player` is your own code (`mine`). The profile route joins the series and the
 *   match feed with `combineSections`, so the page waits for both, and links points only on
 *   your own view (`pageOwner`).
 * - Whose page it is, and the preview (frontend#467, backend ADR 0098). `pageOwner({ code, asked })`
 *   says it for the profile and the three Insights pages: the code `myCode` knows, or one read of
 *   `GET me/player`, or on a preview one `view_as` read (`isOwnPlayer`). It never loads `myCode`,
 *   which could create a player just by viewing a profile. `preview` is your page as other players
 *   see it: pass `viewAs` with every player read, `owner` to `PlayerProfile`, which then waits and
 *   shows `PreviewNote`, and `query()` to every link to another page of the player. `yours` is your
 *   page as you see it, the only one that links to matches. `isPreview(url)` says whether
 *   the address has `?preview=1`.
 *
 * - Formats. `ratings.ts` holds the one order every list follows, `FORMAT_ORDER`: Doubles and
 *   Singles first (`MAIN_FORMATS`, the two main ratings, a maintainer rule of 2026-11-29), then
 *   the doubles breakdown (`BREAKDOWN_FORMATS`: mixed, women's and men's doubles). The app
 *   shows none of the breakdown, but reads and orders it as the backend sends it. Without a picked format, the chart opens
 *   (`defaultChartFormat`) on a format the player still holds a rating in, among the formats it
 *   offers, one whose newest change did not remove it: Singles or Doubles when one is current,
 *   else the current format with the newest change, and only when every rating was removed, the
 *   newest change's format. The chart offers only Singles and Doubles, so it can open on a
 *   removed singles rating while the player still holds mixed doubles.
 *   No copy calls any of them "official" or an OPEN rating.
 * - Stats (`stats.ts`, backend#359). `fetchPlayerStats(code)` reads `GET players/{code}/stats`
 *   (`get_player_stats`) and returns `null` on its 404 (an unknown code, an inactive account, or
 *   stats kept private by `stats_visibility`; the player always sees their own). `toPlayerStats`
 *   keeps every figure as sent, in `FORMAT_ORDER`, and leaves out a format the app doesn't know.
 *   The app adds up, averages and rounds nothing: `formatPercentage` and `formatAverage` only
 *   format a figure for display. A tied match counts as played but as neither a win nor a loss,
 *   so nothing assumes wins and losses add up to played. `PlayerStatsView` loads them for one
 *   code, fits `ProfileSection`, drops late answers, and its `status` is `idle`, `loading`,
 *   `ready`, `hidden` (a 404) or `error` with `errorKind`. `FormatStats` is "Stats": with `format`, that one format's block, or "No counted Mixed doubles
 *   matches yet." and so on, as the Ratings tab and a profile show it; without, a block per format with its Demonstration label,
 *   Played, Won, Lost, the share of points won and points per game won and lost, and for doubles
 *   the mean partner and opponent ratings, each with its reliability, when the backend sent
 *   them. A null figure is left out, never shown as 0. It fails with an alert and Try again,
 *   which puts focus on the section once the stats settle. The mean ratings
 *   show only when sent with their reliability, and show no reliability line. Both show Doubles
 *   and Singles only, never the breakdown (with only breakdown formats, they say "No counted
 *   Singles or Doubles matches yet."). Both take `view` (the loader) and an optional `name`
 *   (another player's display name) for their copy, and both are left out on a 404.
 * - How you play (`how-you-play.ts`, frontend#788). `fetchMyInsights(format)` reads `GET
 *   me/insights/summary`: the signed-in player's own matches, whichever page asks, so only your
 *   own Insights page and the player card on your own Home ask. `InsightsSummaryView` reads each
 *   format once for one player and drops late answers. `HowYouPlay` is the section, with a group
 *   per question: close games, comebacks and deciding games (frontend#918, each left out when the
 *   backend doesn't send it) and points, then streaks, variety of play, and Doubles beside Singles
 *   (`how-you-play-more.ts`, frontend#789), which reads the page's own `PlayerStatsView` and asks
 *   for nothing more.
 *   `sharer`, given only when `canShareCard` allows it, adds the share cards (`share-card.ts`,
 *   frontend#805) to close games, comebacks, deciding games and streaks.
 * - Results against your rating (`performance.ts`, frontend#798). `fetchMyPerformance(code, format)`
 *   reads `GET players/{code}/stats/performance`: each match of the last year against what the
 *   ratings predicted. The backend answers for the signed-in player's own code only, so only your
 *   own Insights page asks. `null` on a 404. `PerformanceView` reads each format once for one player
 *   and drops late answers (`OwnFormatView`, the base of every view on your own Insights that reads
 *   once per format). `ResultsAgainstRating` is the section.
 * - Highlights (`highlights.ts`, frontend#799). `fetchMyHighlights(format)` reads
 *   `GET me/insights/highlights`: upsets, best wins and results by rating gap. It answers for the
 *   signed-in player, whichever page asks, so only your own Insights page asks. `null` on a 404.
 *   `HighlightsView` reads each format once for one player. `Highlights` is the section.
 * - Match map (`match-map.ts`, frontend#920). `fetchMyMatchMap(format)` reads
 *   `GET me/insights/match-map`: the signed-in player's matches with the other team's rating before
 *   each, whichever page asks, so only your own Insights page asks. `null` on a 404. `MatchMapView`
 *   reads each format once for one player. `MatchMap` is the section, whose line comes from the
 *   page's own `RatingHistorySeries`.
 * - Your age group and division in "Where you stand" (`group-standing.ts`, frontend#1001).
 *   `fetchMyGroupStanding(format)` reads `GET me/insights/group-standing`: a standing or a reason
 *   for each, for the signed-in player, whichever page asks, so only your own Insights page asks.
 *   `null` on a 404. `GroupStandingView` reads each format once for one player. Pass it to
 *   `PlayerProfile` as `standing`.
 * - When you play (`activity.ts`, frontend#790). `fetchMyActivity()` reads `GET me/insights/activity`:
 *   the signed-in player's own days, whichever page asks, so only your own Insights page asks.
 *   `ActivityView` loads them for one player and drops late answers. `ActivityCalendar` is the
 *   section.
 * - Milestones (`milestones.ts`, frontend#919). `fetchMyMilestones()` reads `GET
 *   me/insights/milestones`: the steps the signed-in player reached, and the next one of each kind,
 *   whichever page asks, so only your own Insights page asks. `null` on a 404. `MilestonesView` loads
 *   them for one player and drops late answers. `Milestones` is the section, with a share card for
 *   each one reached when `sharer` is given.
 * - Opponents you meet most (`frequent-opponents.ts`, frontend#917). `fetchMyOpponents()` reads `GET
 *   me/insights/opponents`: the signed-in player's own record against each, whichever page asks, so
 *   only your own Insights page asks. `null` on a 404. `FrequentOpponentsView` loads them for one
 *   player and drops late answers. `FrequentOpponents` is the section, whose rows link to Compare.
 * - Highest rating (`highest-rating.ts`, frontend#365). `fetchPeakRatings(code)` reads `GET
 *   players/{code}/peak-ratings`: any player's highest rating of the last 12 months and lifetime
 *   high, in Singles and Doubles. `null` on a 404. The Insights page loads it with an
 *   `OwnInsightView` and gives it to `HighestRating`, the section. A preview must pass `viewAs`.
 * - Season recap (`season-recap.ts`, frontend#807). `fetchMySeasonRecap(year)` reads `GET
 *   me/insights/recap`: one calendar year of the signed-in player's own matches, whichever page asks,
 *   so only your own pages ask. `SeasonRecapView` loads one year for one player and drops late
 *   answers. `SeasonRecap` is the page's body: the year switcher, a tile for each figure, and the
 *   ratings around the year, each with its own card when `sharer` is given. `RecapOffer` finds the
 *   year your own Insights links to with `SeasonRecapLink`: the first ready one, or none.
 * - Month and event recaps (`month-recap.ts`, `event-recap.ts`, frontend#915), on the same parts:
 *   `recap.ts` has the words, `RecapView` and `FirstReady` load, and `recap-body.svelte` shows.
 *   `fetchMyMonthRecap` and `fetchMyEventRecap` read `GET me/insights/recap/month` and `GET
 *   me/insights/recap/events/{code}`, which answer for the signed-in player too. A month is its
 *   address form, such as `2026-09`. An event's recap has no ratings, and is `missing` on a 404.
 *   `MonthRecapOffer` finds the month for `MonthRecapLink`, and `EventRecapLink`, on the match page,
 *   asks by itself.
 * - Partners and head-to-head (`partner-stats.ts`, backend#416, #368). `fetchPartnerStats(code)`
 *   reads `GET players/{code}/stats/partners` (`list_player_partner_stats`): a record per
 *   partner in counted doubles matches of every format, in the backend's order, with every
 *   hidden partner merged into one "Deleted player" or "Inactive player" item with a null
 *   code, last.
 *   `fetchHeadToHead(code, opponent)` reads `GET players/{code}/stats/head-to-head/{opponent_code}`
 *   (`get_player_head_to_head`): `code`'s overall, singles and doubles record against `opponent`.
 *   Both return `null` on their 404, which the backend sends alike for an unknown code, an
 *   inactive account and a record the settings keep from the viewer. Nothing is added up.
 *   `PartnerStatsView` and `HeadToHeadView` fit `ProfileSection`, drop late answers and have the
 *   stats' states. `HeadToHeadView` asks its `viewer` for your code first and stays `idle`, with
 *   no request, without one and on your own profile; it keeps the code it read for in `viewer`.
 *   A viewer that rejects is a failure, with Try again: the route passes `ownPlayerCode`, which
 *   throws when `GET me/player` fails, where `viewerCode` gives null.
 *   `PlayerProfile` takes them as `partners` and `headToHead`, loads them with the other sections,
 *   and shows "Your record" (`HeadToHead`) on the compare page (`/players/[code]/compare`, reached by
 *   `CompareAction`, "Compare with you", on another player's profile) and "Partners"
 *   (`PartnerRecords`) on its own page. Your record's partner group needs `partners`.
 *   `HeadToHead` shows "You against {name}" (a Singles and a Doubles row, no Overall) and, once
 *   the partner list has loaded, "You with {name} as partner": your item in that list, looked up
 *   by your code. `PartnerRecords` links each partner to their profile (the item with no code is
 *   plain text) and shows the first 5, then Show all partners, which moves focus to the 6th. Both use
 *   `RecordFigures` (Wins, Losses, Played, which the stats use too) and fail with
 *   `StatsAlert` and Try again, which puts focus on the section, or on the page title when the
 *   retry comes back hidden. Neither carries a rating, so neither has a Demonstration label or a
 *   reliability, except your own Partners page: when the answer has them, `partner-results.ts` words and orders
 *   your results with each partner against what the ratings predicted (frontend#800), under one
 *   label once there is an average.
 * - `VisibilitySettings` (Settings > Profile visibility, at `/profile/privacy`) reads `GET me/player` and saves with
 *   `PATCH me/player` (backend#124). It reads it once `myCode` is ready, and shows nothing
 *   before that. If `me/player` answers a 404 or 405, it says the player can't change these in
 *   the app yet. The backend checks every change and decides who may make it.
 *   The name comes from sign-up and can't be changed (backend#354). The first switch shows the
 *   last name as an initial (`name_format`), with the name the backend built. It is on and
 *   locked while `name_format_locked` (13 to 17), and the backend refuses the full name then.
 *   A saved change shows the returned name through `myCode.showName`, so Home follows it.
 *   Profile details reads the name again each time it opens. `focusId` is the id of a switch to
 *   scroll to and focus, which the page takes from the address's `#`.
 * - `CommunityStats` (`/community-stats`, frontend#795) is static text: who community stats
 *   count, how to opt out, with a link to each switch, and when it takes effect. It reads nothing.
 *   Matches, rating history and current ratings have no switch: a fixed row says every
 *   signed-in player sees them (backend ADR 0097). Player search, City and region, Clubs,
 *   Gender, Appear in rankings and Profile picture are locked off before 18 (`lockedOff`), and
 *   the backend's refusal is shown if one gets through. Profile picture shows only when the
 *   player has a picture or may add one.
 * - `EmailSettings` is the Emails section on Settings: a switch for the recorded match email and
 *   one for the rating change email. It reads `GET me/player` itself, once, without waiting for
 *   `myCode`, and saves one choice at a time with `PATCH me/player`. It shows nothing for an
 *   account with no player. Key it on the account. `SavedChoices` holds the save it shares with
 *   `VisibilitySettings`.
 * - `ProfileDetails` (Profile > Profile details) reads `GET me/player` once `myCode` is ready,
 *   with `ProfileStore`, and lists every profile detail OPEN holds: the name, email
 *   (from `session.email`), birth month and year and gender, as text. Each says why it
 *   is fixed, and a "delete your account" line opens `DeleteAccountDialog`. An estimated rating
 *   shows too when there is one, and can only be removed (`RemoveEstimateDialog`). Where the player
 *   plays is the one form: sign-up's `LocationField`, saved with `PATCH me/player` sending only
 *   `city` and `region`. An answer that lands after a sign-out or an account switch changes
 *   nothing. The backend refuses a change to the fixed details (ADR 0062). When the player has
 *   a picture or may add one, the page starts with the Profile picture section
 *   (`ProfilePictureSection`), to add, crop, change or remove it.
 * - Data export (`data-export.ts`, backend ADR 0051). `YourData` (Settings > Copy of your data, at `/profile/data`)
 *   asks for a copy with `requestDataExport` (`POST me/export`) through `withReauth`, so the
 *   "Confirm it's you" prompt opens when the backend wants a recent reauthentication. The
 *   backend then emails the login address a link to `/account/export/{key}` that works once and
 *   lasts 24 hours. `DataExportDownload` is that page: it sends nothing on load, and its button
 *   calls `downloadDataExport` (`POST me/export/download`) and saves the file as the backend
 *   sent it with `saveDataExport`. A 404 is a used, expired or unknown link.
 *
 * - `ownPlace(known)` is the signed-in player's own region and city, for Rankings' area picker
 *   and the search by place on Players: what `myCode` holds (`myCode.city`, `myCode.region`, kept in step by Profile details with
 *   `myCode.showPlace`), or one read of `GET me/player` that never creates a player. A failed
 *   read rejects with its error; an account with no player is an empty place.
 *
 * - `kept-lists.ts` keeps a list of players that the player left, for Back and Forward, in memory
 *   only: `keepList` and `recallList` by a key in the history entry, for the same `listStamp` only.
 *   `noteOwnChange` moves the stamp after a change of the player's own that another feature sent.
 *   `mySettingsSaves` is the count in it, for a list that only some of those changes can make old.
 *   `forgetKeptLists` drops every one: the root layout calls it on a sign out and for another account.
 *
 * `services.ts` calls `me/player` (GET, POST and PATCH), another player's profile, the ratings,
 * the rating history, the stats, the partners and the head-to-head with the generated types.
 * Profile pictures (backend ADR 0107): `me/player` and `players/{code}` carry `picture` (the
 * `small` and `large` URLs, or null) and `me/player` carries `pictureUploadAllowed`;
 * `uploadMyPicture` sends a multipart `POST me/player/picture` (the file as `file`, named
 * `picture.jpg`) through the upload client, `removeMyPicture` sends `DELETE me/player/picture`,
 * and `reportPicture` sends a `PictureReportReason` to `POST players/{code}/picture/reports`.
 * `MySettings.pictureRelevant` says whether the picture setting matters (a picture, or an upload
 * allowed). `ProfileDetails` starts with `ProfilePictureSection` in the same case: it crops the
 * file in `PictureCropDialog` and saves or removes it through `ProfileStore`, which hands the
 * answer to `myCode.showPicture` for the account tab and menu. `PictureSection` and
 * `ReportPictureFormDialog` are the parts of the two that a club's picture shares, and
 * `pictureUpload` is the multipart body of both uploads.
 */
export { myCode } from './my-code.svelte.js';
export { default as CompareAction } from './compare-action.svelte';
export { default as ProfileHeader } from './profile-header.svelte';
export { ownPlace, type OwnPlace } from './own-place.js';
export { MyRatings } from './my-ratings.svelte.js';
export {
	PlayerProfileView,
	combineSections,
	ownPlayerCode,
	viewerCode,
	type PlayerProfileDeps
} from './player-profile.svelte.js';
export { initials } from './player-profile.svelte.js';
export { RatingHistorySeries } from './rating-history-series.svelte.js';
export { FormatHistory, type HistoryPage } from './format-history.svelte.js';
export {
	CHANGE_KINDS,
	FORMAT_LABELS,
	FORMAT_ORDER,
	LEVEL_MEANINGS,
	MAIN_FORMATS,
	RATING_TERMS,
	formatRating,
	formatRecordedAt
} from './ratings.js';
export { deltaClass, formatDelta } from './rating-history-chart.js';
export { RANGE_PARAM, parseRange, withRange, type ChartRange } from './chart-range.js';
export { ActivityView } from './activity-view.svelte.js';
export { default as ActivityCalendar } from './activity-calendar.svelte';
export { MilestonesView } from './milestones-view.svelte.js';
export { default as Milestones } from './milestones.svelte';
export { OwnInsightView } from './own-insight-view.svelte.js';
export { fetchPeakRatings } from './highest-rating-services.js';
export { default as HighestRating } from './highest-rating.svelte';
export { FrequentOpponentsView } from './frequent-opponents.svelte.js';
export { default as FrequentOpponents } from './frequent-opponents.svelte';
export { RecapOffer, SeasonRecapView } from './season-recap-view.svelte.js';
export { default as SeasonRecap } from './season-recap.svelte';
export { default as SeasonRecapLink } from './season-recap-link.svelte';
export { EventRecapView, MonthRecapOffer, MonthRecapView } from './recap-view.svelte.js';
export { default as MonthRecap } from './month-recap.svelte';
export { default as MonthRecapLink } from './month-recap-link.svelte';
export {
	MONTH_PAGE_NAME,
	MONTH_PARAM,
	monthQuery,
	parseRecapMonth,
	recapMonths
} from './month-recap.js';
export { default as EventRecap } from './event-recap.svelte';
export { default as EventRecapLink } from './event-recap-link.svelte';
export { EVENT_PAGE_NAME } from './event-recap.js';
export {
	RECAP_PAGE_NAME,
	YEAR_PARAM,
	parseRecapYear,
	recapQuery,
	recapYears
} from './season-recap.js';
export { PlayerStatsView, type StatsFetcher, type StatsStatus } from './stats.svelte.js';
export { InsightsSummaryView } from './insights-summary.svelte.js';
export { PerformanceView } from './performance-view.svelte.js';
export { default as ResultsAgainstRating } from './results-against-rating.svelte';
export { HighlightsView } from './highlights-view.svelte.js';
export { default as Highlights } from './highlights.svelte';
export { MatchMapView } from './match-map-view.svelte.js';
export { GroupStandingView } from './group-standing-view.svelte.js';
export { default as MatchMap } from './match-map.svelte';
export { default as HowYouPlay } from './how-you-play.svelte';
export {
	HeadToHeadView,
	PartnerStatsView,
	type HeadToHeadFetcher,
	type PartnerStatsFetcher
} from './partner-stats.svelte.js';
export {
	fetchMySettings,
	fetchPartnerStats,
	fetchPlayerProfile,
	fetchPlayerStats,
	fetchRatingHistory,
	fetchRatings,
	mySettingsSaves,
	noteOwnChange,
	pictureUpload,
	removeMyPicture,
	reportPicture,
	uploadMyPicture,
	type ReadOptions
} from './services.js';
export { default as PlayerProfile } from './player-profile.svelte';
export { default as PlayerRatingHistory } from './player-rating-history.svelte';
export { default as RatingHistory } from './rating-history.svelte';
export { default as RatingHistoryChart } from './rating-history-chart.svelte';
export { default as CodeStrip } from './code-strip.svelte';
export { default as ShareProfile } from './share-profile.svelte';
export { default as SharePlayerCard } from './share-player-card.svelte';
export { profileLink } from './share-profile.js';
export { default as OwnCodeGate } from './own-code-gate.svelte';
export { gateErrorText } from './gate-error.js';
export { default as SettingsPage } from './settings-page.svelte';
export { default as VisibilitySettings } from './visibility-settings.svelte';
export { default as CommunityStats } from './community-stats.svelte';
export { default as EmailSettings } from './email-settings.svelte';
export { default as ProfileDetails } from './profile-details.svelte';
export { default as RatingsCard } from './ratings-card.svelte';
export { default as FormatStats } from './format-stats.svelte';
export { default as PlayerDetail } from './player-detail.svelte';
export { default as YourData } from './your-data.svelte';
export { default as DataExportDownload } from './data-export-download.svelte';
export { SettingsStore, type SettingsDeps } from './settings-store.svelte.js';
export { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
export { FORMAT_PARAM, FormatPick, parseFormat } from './format-pick.svelte.js';
export { default as FormatPicker } from './format-picker.svelte';
export { default as EveryChange } from './every-change.svelte';
export { default as StatsAlert } from './stats-alert.svelte';
export { default as PartnerRecords } from './partner-records.svelte';
export type {
	HeadToHead,
	MyProfile,
	MySettings,
	PartnerStats,
	Picture,
	PictureOutcome,
	PictureReportReason,
	PlayerStats,
	ProfileSection,
	RatingChange,
	Visibility
} from './types.js';

export { default as PlayerRow, type PlayerRowRating } from './player-row.svelte';
export { playerTrail } from './profile-trail.js';
export { forgetKeptLists, keepList, listStamp, newListKey, recallList } from './kept-lists.js';
export { PICTURE_UNUSABLE, pictureThrottled, placeInput } from './profile-copy.js';
export { default as PictureSection } from './picture-section.svelte';
export { default as ReportPictureFormDialog } from './report-picture-form-dialog.svelte';
export { forgetPlayerName, hintPlayerName, playerNameHint } from './name-hint.js';
export { changeOwnPlayer, forgetOwnPlayerRead } from './own-player-read.js';
export { pageOwner, type PageOwner } from './page-owner.svelte.js';
export { isPreview } from './preview.js';

/** Share on a rating tile, whose code loads after Home shows (frontend#863). */
export const loadShareRatingDialog = () => import('./share-rating-dialog.svelte');
export { canShareCard } from './share-age.js';
