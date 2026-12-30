# Plan: a club's matches (issue #993, PR 8)

Risk tier: High. It changes what a player is told before they join a club and at their privacy settings (who sees where and when they play), it widens a row that Home and every profile use, and it has stateful UI (Show more, Back, a shared limit) that a unit test can't fully exercise.

Domain skills: `superpowers:test-driven-development` is invoked. None of the others apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The Django skills don't apply, because nothing in the backend changes. `frontend-design` and `impeccable` don't apply, because the section uses the app's existing patterns.

This is PR 8 of `plan.md` in this directory. The pull request says `Refs #993`. PR 10 (Your clubs) stays open.

## What the backend gives

`GET /api/v1/clubs/{code}/matches` (`list_club_matches`, backend#887 and backend#905, its ADRs 0176 and 0177) is in the app's schema already, and it is the same there as on the backend's `main` on 2026-12-30. So `pnpm api:gen` changes nothing. It takes `limit` (1 to 5, 5 when left out) and `offset`, and answers with `items` and `count`. An item is `ClubMatchOut`: `code`, `format`, `played_on`, `best_of`, `scoring_type`, `game_target`, `win_by`, `score_cap`, `team_a`, `team_b`, `games` and `event_name`. It has no status, organizer, Event code, rating change or anything about the viewer.

What decides the design:

- It lists confirmed matches that name the club, and those that name no club and were played in an Event in the club's list of Events. A match on hold is left out.
- Every player in a listed match shows their clubs, is 18 or older and has an active account. One who doesn't takes the match out. **Player search doesn't matter, and nobody in it has to be a member of the club.** So a join or a leave changes nothing in this list.
- The answer is the same for everybody, a player in the match and a club's admin included.
- It shares the limit of the rankings and the members: 30 reads a minute and 300 a day for each account.
- An unknown club and one that OPEN took down give a 404, except for the club's own admins.

## Acceptance criteria

The section, on `/clubs/{code}`:

1. "Matches" comes right after "Members" and before the report. It lists the matches in the order sent. The app sorts, counts and filters nothing.
2. Each row has the format and date, both teams with their names, the points by game and the Event's name when there is one. It lists team A first and has no Won or Lost, no team in bold or muted, no status, no rating line, no "Sent by" and no "You". It is not a link.
3. The line "Only confirmed matches where every player shows their clubs are listed here." (Decision 7a) is always there, at every club and in every state of the section.
4. It loads, fails (with Try again) and shows "No matches to show for this club." on its own, and hides nothing else on the page. After a 429 it says when to try again, from Retry-After, and nothing is sent by itself.
5. Show more adds the next page while more follow, and moves focus to the first new row. When it fails, the rows stay. A match that comes twice, because the list moved, shows once.
6. A join, a leave and a home club change don't read the matches again, and their rows stay.
7. Back brings the matches back as the player left them, with no read and at the same place on the page, for the same account only, and not after a change to a setting.
8. No text says or hints that a match was left out of this club's list, that nobody has played there, or that a player's settings are why a list is short or empty. Criterion 3's line is the one exception that Brad accepted.

What the player is told:

9. Join says that matches at the club can show there with the player's name, when their clubs show, also when they aren't in player search. It says that this is so whether they join or not. With hidden clubs, and from 13 to 17, it says that they won't be in the matches. When the settings aren't known, it says that they decide this too.
10. Join asks again before it sends when the player's clubs show now and the question didn't say so.
11. On Profile visibility, the note at Clubs says that it decides about clubs' lists of matches, that every player in the match has to show their clubs, and that it covers clubs the player isn't in. The note at Player search says that it doesn't decide about them. A player aged 13 to 17 doesn't get the new words. No other note changes.

All of it:

12. It works at 320px with 200% text, with the keyboard only, in both themes, in the standard and the Simple layout, with no axe or policy violation. The page scores 0.1 or less for layout shift with slow answers, whichever of the three lists comes last.
13. Match rows on Home, on a player's profile and on an Event's page look and read as before.
14. The size budgets of Sign in and Home hold with no limit raised.

## Choices

- **It loads with the page, like the other two lists.** One visit then takes three of the 30 reads a minute, so ten clubs a minute and 100 a day. Loading it only once it comes into view would save a read for a player who never scrolls down. But it adds an observer, a fourth state, and a section that is empty for a moment for somebody who jumps to its heading. Change this if players meet the limit.
- **A row type of its own, not a made-up `Match`.** The answer has no viewer, status or organizer, so filling a `Match` would invent them.
- **The rows are not links,** the player's own included, because only a match's players can open its page and the answer doesn't say who the viewer is (Design notes in `plan.md`).
- **The count is not shown.** Nothing asks for it, and `count` is used only for Show more.

## Files that change

Under `app/` unless said.

- **`features/matches/`.**
  - `format.ts` or `domain/models.ts`: a `RowMatch` type, what a row needs with no viewer: `Pick<Match, 'code' | 'format' | 'playedOn' | 'bestOf' | 'teamA' | 'teamB' | 'games'>` and `eventName: string | null`. The smallest type that compiles is right.
  - `player-match-row.svelte`: draws a `RowMatch` too. Take its props as a union, so that a row with no viewer can't be given `href`, `organizer` or `player`. What it draws for a `Match` doesn't change by one character. If the union makes the component harder to read, move the scoreboard (`body`, with the two teams and the net) to a component that both rows use.
  - `match-list.svelte`: generic over the match, as it needs only `code` for a custom `row`.
  - `index.ts` exports `MatchList` (already), the row and the type.
- **`features/clubs/services.ts`.** `clubMatches(club, offset, { api, signal })` gives `{ items: RowMatch[], count }`. It sends no `limit`. The mapping from `ClubMatchOut` is here or in a file beside it, not in `domain/mappers.ts`, so that Home doesn't download it. It uses the domain's own helpers for players and games: export them if they aren't.
- **`features/clubs/club-matches.svelte.ts`, new.** `ClubMatches`: `load()`, `retry()`, `more()`, `cancel()`, `kept` and `restore()`. It is `ClubMembers` without the search: the same run number and `AbortController`, the same block after a 429, and the same drop of repeats. Take the part that both need out only if that leaves less code in both.
- **`features/clubs/components/club-matches.svelte`, new.** The `Section`, the line of criterion 3, the rows, the failures and Show more. It follows `club-members.svelte` for focus and its alerts.
- **`features/clubs/components/club-page.svelte`.** A `matches` read for tests. The section after Members. The snapshot keeps `{ members, rankings, matches }` under its one key and stamp, each null when it can't be kept, and `keepScroll` waits for all three. `Membership`'s `changed` doesn't touch the matches, with a comment that says why.
- **`features/clubs/copy.ts` and `membership.svelte.ts`.** The texts below. `Seen` gets `inMatches`: the player's clubs show.
- **`features/players/settings.ts`.** The notes below.
- **Mocks.** `clubs.ts` or a file beside it gets the rule: confirmed, not held, names the club, or names no club and has an Event at it whose organizer the club allows, and every player shows their clubs, is active and is 18 or older. Newest first by the date played, then by the time recorded. `handlers/club-members.ts` gets the route behind the same `overLimit`, with the 422s for `limit` (1 to 5) and `offset`, and the 404 of the member list. Its comment that the app doesn't have the matches goes. The mock's Event matches carry the club's name today, so they are found by it. Prefer the fixtures there are. If none is listed at `GRANTED_CLUB`, add matches in the tests through `window.__openMock.edit` (a helper in `e2e/club-members.ts`) and not in `fixtures.ts`, because other tests count those.
- **Docs.** `app/AGENTS.md`: a new item for a club's matches, and the items on a club's page ("The page has nothing about matches"), its rankings and its members (the shared limit), and Clubs on Profile visibility ("one switch for every club"). `plans/club-page/plan.md`: PR 8 ticked, the status line, the table of what the backend gives, the Layers note and the decisions here. The comment in `features/clubs/index.ts`.

## Texts

- Section: "Matches". The list's name for a screen reader: "Matches at this club".
- The line: "Only confirmed matches where every player shows their clubs are listed here."
- Loading: "Loading the matches…". Failed: `loadFailedText` with "the matches", or "Too many requests. Try again {wait}.", or the hold's own text, as the members have. Show more failed: "More matches didn't load."
- Empty: "No matches to show for this club."
- Join, a new line after the one about members, when the player's clubs show (in player search or not): "Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not."
- Join, clubs hidden: "Your clubs are hidden, so you won't be in the club's list of members or its matches."
- Join, aged 13 to 17: "You won't be in the club's list of members or its matches. You can show your clubs from age 18."
- Join, not in player search: today's line about the members, then the new line.
- Join, not known: "Your settings for clubs, player search and rankings decide whether other players see you in the club's list of members, its rankings and its matches."
- A member who isn't listed, with clubs hidden: "You're a member. Your clubs are hidden, so you're not in the club's list of members."
- A member who isn't listed, not in player search: "You're a member. You're not in player search, so you're not in the club's list of members."
- Clubs, shown, for an adult: today's text, then "Your confirmed matches can be in clubs' lists of matches, also at clubs you're not in, if every player in them shows their clubs."
- Clubs, hidden: "You're in no club's list of members, rankings or matches." It stays the same for every age, as today, because it is true for each.
- Player search, for an adult: today's text, then "It doesn't change clubs' lists of matches."

Existing tests that have one of the changed texts typed in change with it: `member-copy.test.ts`, `membership.test.ts`, `settings.test.ts`, `settings-pages.svelte.test.ts` and the e2e specs for joining. So does a test that lists the page's sections. Tests that render the club's page also give it a read of the matches. No other existing assertion changes.

## Order of work

1. The mocks, with their tests.
2. The row and the list for a match with no viewer, with every existing test of them unchanged and green.
3. `clubMatches` and `ClubMatches`.
4. The section and the page, with Back and Forward.
5. The words at Join, with asking again, and at the settings.
6. e2e, then the docs.

## Risks

- **The words (riskiest).** Who can see where and when a player plays is what they agree to here. Joining doesn't decide about matches, the Clubs setting does. So the text must not suggest that not joining, or leaving player search, keeps a match off the page. Criteria 9 to 11.
- **`PlayerMatchRow` is on Home and on every profile.** Its existing tests don't change, and criterion 13 is checked in the browser too.
- **Home has 0.3 KB left in its budget.** The row and the settings text may be in its download. If it goes over, make something smaller. Never raise the limit.
- **The page jumps.** Matches is below the two other lists, so it is pushed down when they come. The report is below it. Measure as PR 7 did, with each list last and with none, one and five matches, and hold two rows while it loads unless the measure says otherwise.
- **The limit is nearer.** Three reads for each visit. A test that opens a club many times in a minute can now get a 429 from the mock.
- **Kept rows after a change.** The matches are kept under the page's new stamp after a join, which is right only because a membership has no part in the list. A change on Profile visibility moves that stamp from outside. But a join after it gives the page the new stamp with no read of the matches, so the page's stamp alone can't tell that they are old. The matches have a stamp of their own for that (see "Found while building").
- **The release order.** Production's backend doesn't have the operation until the release planned for January 2, 2027. The next app release already has to come after that one (PRs #1014 to #1016 and #1021). The Privacy Policy's words on a club's matches are in version 32 (#986) already, so nothing has to be noted on frontend#778.

Left out on purpose: a link from the player's own row, the scoring rules of a match, a picker for the format, the club's Events, and Your clubs (PR 10).

## Proof

| Criterion | Test |
| --- | --- |
| 1, 3, 4, 5 | Component tests of the section for each state, `club-matches.test.ts` for paging, repeats, late answers and the 429, a service test for the request, and `e2e/club-matches.spec.ts` |
| 2 | A component test of the row with no viewer: no link, result, weight, tag, rating or app line. The Event's name with and without one |
| 6 | A page test for a join, a leave and a home club change that counts the reads |
| 7 | The e2e for Back with a second page, and after a change on Profile visibility. A page test for a snapshot with only some of the lists |
| 8 | The new texts join the checks in `member-copy.test.ts` |
| 9, 10 | `member-copy.test.ts` for each combination of settings, and `membership.test.ts`: clubs turned on in another tab, with player search on and off |
| 11 | `settings.test.ts`, for an adult and for ages 13 to 17 |
| 12 | The club's page in `large-text`, `steady-loading` (each list last), `read-once`, `focus-clear-of-bars` and `a11y`, with matches on it |
| 13 | The existing tests of `PlayerMatchRow`, `PlayerMatches`, `MatchList` and `EventMatches`, unchanged |
| 14 | `pnpm check:size` |

The live drive, with the mocks, in both themes at 320px and 1280px: several pages of matches, one, and none, singles and doubles, with an Event with a long name and with none, a failed first page and a failed Show more, a 429 with its wait, join and leave with the list open, Back after Show more, Clubs turned on in another tab before Join, a player aged 13 to 17, a club that OPEN took down as its admin, 200% text, Simple view, and the match rows on Home and on another player's profile.

Measured on the default branch (a69ecfde): no planned test says that two inputs behave alike there. The absences in criterion 8 are about new texts. The texts that change were read there in `features/clubs/copy.ts` (`whoSees`) and `features/players/settings.ts` (`CLUBS_SHOWN`, `CLUBS_RANKED`, `SEARCH_CLUBS`), and none of them mentions a club's matches, so their tests start red.

Baseline there: `pnpm check` has no errors, `pnpm test` passes 1230 files and 12972 tests, and `pnpm check:size` gives Sign in 202.0 KB of 203 and Home 227.7 KB of 228.

Approved by Brad on 2026-12-30, at High tier, with the words at Join as above and the matches loading with the page.

## Found while building

- The row is a component of its own, `NeutralMatchRow`, and not a union in `PlayerMatchRow`, whose tag, rating line and link all read a `Match`. The scoreboard that both draw moved to `row-scoreboard.svelte`.
- `MatchList` stays as it is. Made generic, it no longer passed the type check in its own test, which must not change. The section uses `ItemGroup`, as the two other lists on the page do.
- The fixtures have one match that the club lists (Larkspur Winter League, October 25), so a test that needs none, or more, changes the mock state.
- The mocks drop a saved state with fewer matches than the fixtures have, so the e2e helper `setClubMatches` moves the fixture's match away from the club and doesn't delete it.
- Home went 0.3 KB over its budget. The club's read now maps a match with `toPlayed` in `lib/domain/mappers.ts`, the part of `toMatch` that every list of matches sends, and no longer with a copy of it. That takes Home back under the limit, which stays as it is.
- One stamp counted both the settings saves and the changes of clubs, and the matches depend only on the first. A save that landed while the page was open was forgotten after a join, so a later Back showed matches from before it. `ClubMatches` now takes a stamp of its own, `settingsStamp`, right before it asks for the first page (also on Try again) and when its rows come back, and its `kept` is null once that has moved. Show more doesn't take a new one, because the rows before it are still old. `listStamp` counts both, as before. The count of club changes is in `features/clubs/services.ts` and is subtracted there, so Home doesn't download it.
- "You're not in the list" had two lists to mean once the page had Matches, so the note for a member who isn't listed names the list of members.
