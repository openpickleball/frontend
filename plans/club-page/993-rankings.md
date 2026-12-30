# Plan: a club's rankings (issue #993, PR 7)

Risk tier: High. It changes what a player agrees to when they join a club (their rating shows too), it changes shared code that Players uses (`RankingFeed`), it adds a third use of the page's format in the address, and it has stateful UI that a unit test can't fully exercise.

Domain skills: `superpowers:test-driven-development` is invoked. None of the others apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The Django skills don't apply, because nothing in the backend changes. `frontend-design` and `impeccable` don't apply, because the section uses the app's existing patterns.

This is PR 7 of `plan.md` in this directory. The pull request says `Refs #993`. PRs 8 (Matches) and 10 (Your clubs) stay open.

## What the backend gives

`GET /api/v1/clubs/{code}/rankings` (`list_club_rankings`, backend#886, its ADR 0175) is in the app's schema already, so `pnpm api:gen` changes nothing. It takes `rating_format` (`singles` or `doubles`), `limit` and `offset`, and answers with `entries`, `has_more`, `demonstration` and `as_of`. An entry is the one of `GET rankings`. There is no `region`, `city` or `area_too_small`.

A player is listed only while their clubs show, they are in player search, they appear in rankings, and their rating is established. The answer is the same for every viewer. The ranking and the member list share one limit for each account: 30 reads a minute and 300 a day.

## Acceptance criteria

The section, on `/clubs/{code}`:

1. "Rankings" comes right before "Members". It lists the entries in the order sent, with the rank, the name, the rating and its reliability level. Each row links to the player's profile, and the player's own row has "You". The app sorts, ranks, counts and filters nothing.
2. A Doubles and Singles picker sits under the section's title and opens on Doubles. The pick is in the address as `?format=singles`, and Doubles leaves it out. A reload, Back and Forward keep it. A pick adds no history entry.
3. The other format is read only once it is picked. Going back to a format that has loaded reads nothing.
4. The section has one Pilot rating label, by its title, only while a rating shows and the backend says that it is a demonstration.
5. It loads, fails (with Try again) and shows "No Doubles rankings to show for this club." (or Singles) on its own, and hides nothing else on the page. After a 429 it says when to try again, from Retry-After.
6. Show more adds the next page while `has_more` is true, and moves focus to the first new row. When it fails, the rows stay.
7. After a join, a leave or a home club change, the picked format is read again and the other one is dropped. The rows stay until the answer is here.
8. Back brings the rankings back as the player left them, both formats, with no read, for the same account only, and not after a change to a setting or a membership.
9. No text says or hints that somebody is missing from the rankings, that the club has no rated members, or that anything here is an official or OPEN rating.

What the player is told:

10. Join says that they can also be in the club's rankings with their rating, only when their settings allow it. When the settings aren't known, it says that they decide this too.
11. Join asks again before it sends when the player would now be ranked and the question didn't say so, as it does today for the member list.
12. On Profile visibility, the notes at Clubs, Player search and Appear in rankings say that they decide the clubs' rankings too. A player aged 13 to 17 doesn't get the new words. The note at "Appear in rankings for my area" doesn't change.

All of it:

13. It works at 320px with 200% text, with the keyboard only, in both themes, in the standard and the Simple layout, with no axe or policy violation. The page scores 0.1 or less for layout shift with slow answers, whichever of the two lists comes first.
14. The rankings on Players behave as before.
15. A signed-out visitor's welcome is the same as before, and its address isn't changed by the page.
16. The size budgets of Sign in and Home hold with no limit raised.

## Files that change

Under `app/` unless said.

- **`features/rankings/`.** `rankings.ts` gets `toClubRankingPage`, with `areaTooSmall: false`, and `services.ts` gets `listClubRankings(club, format, offset)`. `RankingFeed` changes in two ways and keeps its behavior for Players:
  - It also keeps the whole error of a failed read (`error` and `moreError`), because the club's text needs the wait after a 429. `errorKind` and `moreErrorKind` stay.
  - `refresh()` reads the first page again with the rows as they are until the answer is here. While it is out, `kept` is null and `more()` does nothing. A newer `load`, `restore`, `refresh` or `cancel` drops its answer. When it fails, the section shows the error.
  - `index.ts` exports `listClubRankings`, `RANKING_DEPTH` (already) and the types that the club needs.
- **`features/clubs/club-rankings.svelte.ts`, new.** `ClubRankings` holds one `RankingFeed` for each format and shows one:
  - `show(format)` reads that format once, unless it has loaded or is out. A pick never cancels the other format's read, because its answer still counts toward the limit and is still wanted.
  - `changed()` refreshes the shown format and drops the other one, also one whose read is out.
  - `kept` has each format that has loaded, or is null when none has. `restore(kept)` and `cancel()`.
- **`features/clubs/components/club-rankings.svelte`, new.** The `Section`, `FormatPicker`, `PlayerRow`s, the failures, Show more, and "Rankings list at most the top 100 players." once the list ends at that depth. It follows `club-members.svelte` for focus and its alerts, not `StatsAlert`, whose "Wait a minute" is wrong after the day's limit.
- **`features/clubs/components/club-page.svelte`.** Takes `pick` (a `FormatPick`) and, for tests, `rankings` (the read). It puts the section before Members and calls `changed()` with the member list's `reload()`. The one snapshot keeps both lists under one key and one stamp, `{ members, rankings }`, each null when it can't be kept. A list with nothing kept is read. `keepScroll` waits for both.
- **`features/players/format-picker.svelte`.** Takes a `class`, so the section can drop the `mt-8` that is for a page's header.
- **The route, `routes/clubs/[code]/`.** `+page.ts` also returns `format`. The signed-in part of `+page.svelte` moves to a component of its own (`signed-in-page.svelte`), as `player-page.svelte` is on a player's page, because `addressPick` replaces the address. So it must not run for the welcome. `addressPick` is imported from the Insights route, as Community does.
- **`features/clubs/copy.ts` and `membership.svelte.ts`.** The texts below. What the join question said becomes `{ listed, ranked }` in place of one boolean, and null still means "it depends".
- **`features/players/settings.ts`** (and `privacy-settings.svelte` if the row needs it). The notes below.
- **Mocks.** `rankings.ts` shares its order, shared ranks, page size and depth between the two operations. `handlers/club-members.ts` gets the new route behind the same `overLimit` as the member list, with the 422s of `rankingQuery` for the format, `limit` and `offset`, and the 404 of the member list. Who is listed comes from `listedMembers` and the ranking setting. An area has no part in it, so there is no minimum of 5. The comment there that the app has neither changes.
- **Docs.** `app/AGENTS.md`: a club's page (what shows, the shared limit, the rule for the other format, and that the page has nothing about matches until that is built), the list of sections with a Pilot rating label, the item on two ways to narrow a page (this picker is under a section's title because frontend#993 asks for it there and there is only one thing to pick), and the notes on Clubs on Profile visibility. `plans/club-page/plan.md`: PR 7 ticked, the status line, and the decisions here. The comments in `features/clubs/index.ts` and `features/rankings/index.ts`.

## Texts

- Section: "Rankings". The list's name for a screen reader: "Doubles rankings" or "Singles rankings".
- Loading: "Loading the rankings…". Failed: `loadFailedText` with "the rankings", or "Too many requests. Try again {wait}.", or the hold's own text, as the members have. Show more failed: "More players didn't load."
- Empty: "No Doubles rankings to show for this club." and "No Singles rankings to show for this club."
- Join, both settings for the list on:
  - and appearing in rankings: "Every signed-in player can see your name in the club's list of members. If you're in OPEN's rankings, they can also see you in the club's rankings, with your rating."
  - and not in rankings: only the first sentence, as today.
- Join, not known: "Your settings for clubs, player search and rankings decide whether other players see you in the club's list of members and in its rankings."
- Join in every other case, and the line for a member who isn't listed: as today.
- Clubs, shown: today's text, then "If you also appear in rankings, you can be in each club's rankings, with your rating." Clubs, hidden: "You're in no club's list of members or rankings."
- Player search, for an adult: "It also decides whether you can be in your clubs' lists of members and their rankings."
- Appear in rankings, for an adult, before the line on community stats: "This covers your clubs' rankings too."

Where an existing test has one of the changed texts typed in, that test changes with it. Three more assertions change, because they list what the page or the load has: the section titles in `club-page.svelte.test.ts`, which also no longer forbids the word "ranking", and the load's answer in `club-visit.test.ts`, which now has `format`. Tests that render the club's page also give it a read of the rankings. `large-text` and `focus-clear-of-bars` wait for the Pilot rating label in place of a member's name.

## Order of work

1. The mocks, with their tests.
2. `RankingFeed` and `listClubRankings`, with the tests of Players' rankings unchanged and green.
3. `ClubRankings`.
4. The section, the page and the route, with the pick in the address.
5. Back and Forward, and the read after a change.
6. The words at Join, with asking again, and at the settings.
7. e2e, then the docs.

## Risks

- **The question at Join (riskiest).** It is what a player agrees to. If it leaves out the ranking, or the check before the send looks only at the member list, a player's rating shows in a club without being told. Criteria 10 and 11.
- **Rows from before a change that Back gives to the player after it.** `readFor` moves to the new stamp at the change, while the old rows still show. So `kept` has to be null while a refresh is out, and the other format has to be gone.
- **The page jumps.** Rankings is above Members, so when it lands last it pushes them down. The loading shapes hold some of the place. Never make one list wait for the other. Built: the first measure was 0.11 at 390px with nobody ranked, because three loading rows are taller than the empty text and the members jump up. So the section holds two rows, not more: at most 0.076 with nobody ranked, 0.046 with one and 0.004 with a full page, whichever list comes last.
- **The address.** `addressPick` replaces the address in an effect. On the welcome that would drop what else the address holds, so it runs only for a signed-in player. A replace also resets the snapshot's key, which has to keep working with two lists.
- **The limit.** A visit now takes two reads of 30 a minute, and PR 8 makes it three. This PR doesn't wait for a section to come into view. PR 8 decides that.
- **Players' rankings.** `RankingFeed` is theirs. The changes only add to it, and its existing tests don't change.
- **The release order.** Production's backend doesn't have the operation until the release planned for January 2, 2027. The next app release already has to come after that one (PRs #1014 to #1016). The Privacy Policy's words on a club's ranking are in version 32 (#986) already, so nothing has to be noted on frontend#778.

Left out on purpose: `as_of`, because Players doesn't show it. A line for a member who is listed but has left rankings, because they chose that and the club's rankings are the only place it shows. A switch of its own, which backend ADR 0175 decided against. Matches (PR 8) and Your clubs (PR 10).

## Proof

| Criterion | Test |
| --- | --- |
| 1, 4, 5, 6 | Component tests of the section for each state, `services.test.ts` for the request, and `e2e/club-rankings.spec.ts` |
| 2, 3 | `club-rankings.test.ts` for the reads, and the e2e for the address, a reload, Back, and the number of requests |
| 7, 8 | `ranking-feed-refresh.test.ts` (`refresh`, `kept` meanwhile, late answers), `club-rankings.test.ts`, a page test for a change followed by leaving the page before the answer, and the e2e for Back |
| 9 | The new texts join the check in `member-copy.test.ts`, with "no rated", "official" and "OPEN rating" added for them |
| 10, 11 | `member-copy.test.ts` and `membership.test.ts`: ranking turned on in another tab, turned off, and not known |
| 12 | `settings.test.ts` and `privacy-rankings.svelte.test.ts`, for an adult and for ages 13 to 17 |
| 13 | The club's page in `large-text`, `steady-loading` (each list last), `read-once`, `focus-clear-of-bars` and `a11y`, with ratings on it |
| 14 | The existing tests in `features/rankings` and Players' e2e, unchanged |
| 15 | `club-welcome.spec.ts`, with a query in the address that stays |
| 16 | `pnpm check:size` |

The live drive, with the mocks, in both themes at 320px and 1280px: both formats, an empty one, more than 25 ranked members, a failed first page and a failed Show more, a 429 with its wait, join and leave with the list open, Back after a pick and after a change, ranking turned on in another tab before Join, a player aged 13 to 17, a club that OPEN took down as its admin, 200% text, and Simple view.

Measured on the default branch (84d30294): no planned test says that two inputs behave alike there. The absences in criterion 9 are about new texts. The texts that change were read there in `features/clubs/copy.ts` (`whoSees`) and `features/players/settings.ts` (`CLUBS_SHOWN`, `SEARCH_CLUBS`, `RANKING_ROWS`), and none of them mentions a club's rankings, so their tests start red.

Baseline there: `pnpm check` has no errors, `pnpm test` passes 1224 files and 12888 tests, and `pnpm check:size` gives Sign in 201.9 KB of 203 and Home 227.6 KB of 228. So Home has 0.4 KB left: if it goes over, make something smaller.

Approved by Brad on 2026-12-30, at High tier.

## Found while building

- A pick replaces the address, and SvelteKit then sends the page a new `params` with the same code. The effect in `ClubPage` that reads the club ran again for it, so the page went back to "Loading the club" and a player on a keyboard lost their place. The effect now follows a derived value, which changes only with the code (`e2e/club-pick-keeps-page.spec.ts`).
- The effect that shows the picked format also followed `navigating`. So after a failed read, the start and the end of any navigation asked for the ranking again with no press, which spends the shared limit after a 429. `navigating` now only holds back the first read, and after that only a pick asks (`club-rankings-leaving.svelte.test.ts`).
- `RANKING_ROWS[].community` is now `adult`, because those notes also hold the words about a club's rankings, which a player aged 13 to 17 doesn't get.
- `RankingFeed.refreshing` is public: a list whose new read is out is never kept for Back.
