# Plan: Suggest the most even teams for four players (issue #916)

**Status:** done

## Goal

Four players at open play want a fair game. You pick the three others, press once, and see the three ways to split into two teams, the most even first, each with your team's estimated chance to win. It builds on Check your chance (`plans/match-chance/`, backend ADR 0146) and needs no backend change.

The maintainer approved this page and its words from mocks. The other mock put the answer on Check your chance. It was dropped, because it makes players choose teams before they can ask how to split.

## Steps

- [x] Move the match chance form into its own part, `player-form.svelte`, which both pages use
- [x] `fetchEvenTeams` and `byEvenness` in `even-teams.ts`, with tests
- [x] The page at `/players/[code]/insights/chance/teams`, and the link from Check your chance
- [x] A made-up chance per partner in the mocks, e2e, and `app/AGENTS.md`

## Decisions

- **Yours only, doubles only.** Another player's code, or `?preview=1`, goes to that player's Insights, and asks nothing. The format picker shows Singles turned off, as on Partners.
- **The link** is the last section on Check your chance, in Doubles. It shows only with the form, so never while estimates are off. Players picked there don't carry over yet.
- **Three requests, on a press.** They go out together, with you on `team` each time. A press costs three of the account's 120 requests a minute. Nothing asks again by itself.
- **Most even is closest to 50.** The order is the distance from 50 of the whole percent the backend sent. The same distance is equal, so 44% and 56% share a group. The text says "after rounding to a whole percent", because the backend rounds. The distance only orders the list and is never shown, and neither is the other team's chance (hard rule 2).
- **One 404 or 503 fails the whole answer.** Every request names all four players, so a 404 to one means that a player can't be shown any more, and the other answers hold that player's rating. The 404 wins over the 503.
- **Another failure leaves its pairing out.** The other chances show in the order picked, with no labels and without the line about 50%. Try again asks for all three, so ratings from two moments never mix.
- **Ratings can change between the answers.** Each answer has all four ratings. When they differ, the chances can't be compared, so none shows and no rating does either. No request failed, so the text says that a rating changed.
- **A player with no rating** gives the same message as on Check your chance, even when another request failed: no estimate can come for those four.
- **Nothing is kept.** The players and the answer are never in the address, the browser's storage or a log. The Privacy Policy's "Match predictions" item already covers this, so it doesn't change.
- **Simple view** gets no version, because it has no Insights. The page fits in the Simple layout.
- **`EstimateCheck`** is `ChanceCheck` made to take any question and answer, so a late answer, a player change and estimates being off work the same on both pages.

## Release

The page and its link stay hidden until the backend has `get_match_prediction` in production with `MATCH_PREDICTIONS_ENABLED` on, so this can merge before that. Like Check your chance, they also wait for the Privacy Policy version with the "Match predictions" item to be live.
