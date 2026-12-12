# A round reliability mark, and less in each rating tile

Status: done

Issue: frontend#562. Branch `issue-562-round-reliability`.

Risk: medium. It changes a shared component that every rating uses, and takes lines off Home and every profile. The project owner chose the design on 2026-12-12.

## Goal

A rating tile says two things: the rating, and how much to trust it.

## Design

### The mark

- `ReliabilityMeter` becomes a small ring in three equal parts, with one, two or three filled for New, Building and Reliable, and the level's name beside it. It replaces the three bars everywhere, with the same props.
- The fill keeps today's colors (`warning` for New and Building, `confirmed` for Reliable) and `line` for the empty parts. The number of filled parts and the word carry the meaning without color.
- It stays one image named "Reliability: Building". The ring is hidden from assistive technology. It shows the level the backend sent and never works one out (hard rule 2).
- An inline SVG with our tokens. There are no arbitrary Tailwind values (`app/AGENTS.md`, Reuse before you build).

### The tile

- A tile in "Current ratings" holds the format's name, the rating, and the mark right next to the rating, on the same line where it fits. Tiles stack on a phone, so it fits there too. With larger text it may wrap under the rating, and nothing is cut.
- A tile with no rating still says "No Doubles rating yet", and nothing else.
- The record line (Played, Won, Lost) goes, and the match count moves from the tile to the info popover. The Stats section on Insights has the record.
- The match count, last played and the reliability from an external rating go into the info popover by the section title, each naming its format, and only where the backend sent them. The popover keeps its explanation of the levels, and its button is named "About these ratings".

### Elsewhere

- Player rows (rankings and search) get the ring through `ReliabilityMeter`, in the space they have.
- The rating chart's tooltip and table use `ReliabilityMeter` in place of the bare word, where the chart shows reliability today. Where it shows none, it still shows none.
- The Demonstration label does not change: one per section.

## Acceptance criteria

1. Each tile shows the format, the rating and the ring with its word, and nothing else. A tile with no rating shows only its format and "No ... rating yet".
2. The ring fills one, two or three parts for New, Building and Reliable, and its accessible name is "Reliability: " and the level.
3. The match count, last played and the external reliability are in the info popover, in that order, for each format the backend sent them for, and nowhere when it sent none.
4. Rankings, search results, and the chart's tooltip and table show the same mark wherever they show reliability today.
5. The record is still on Insights, and the Insights link shows in the same cases as before.
6. Nothing overflows or is cut at 320px, the ring reads in both themes, and its parts can be told apart without color.
7. On a short phone (320x480, 667x375) the info popover stays on the screen, and touch and the keyboard can reach all of its text. The chart's tooltip stays on a 320px screen beside any point.

## Files that change

- `app/src/lib/ui/reliability-meter/`: the mark and its test.
- `app/src/lib/features/players/ratings-card.svelte`, `player-profile.svelte`, `ratings.ts` (popover terms), `player-row.svelte` if its layout needs it, and `rating-history-chart.svelte`.
- `record-line.svelte`, and the `under` and `hasRecord` props, are removed if nothing else uses them. The stats read stays if the Insights link or another section needs it.
- `app/src/lib/ui/info-popover/info-popover.svelte`: a cap at the room it has, with scrolling.
- Their tests, and the e2e specs that read tiles.
- Pointers here from `plans/home-ratings-profile/`, `plans/app-restructure/` and `plans/profile-insights/`.
- `app/AGENTS.md`: the lines on Home's tiles and on `ReliabilityMeter`.

## Order of work

1. Failing tests for the mark, the tile, the popover and the chart. Commit them red.
2. The mark, then the tile and popover, then the chart.
3. Existing tests that pin what this plan removes or moves change in the red commit. The PR lists them.

## Risks

- The popover now holds facts about a player, not only definitions. Its old name, "What does reliability mean?", no longer fit what is in it, so it is now "About these ratings".
- A chart tooltip is one live region or label in places. The mark must not be read twice there.
- Every e2e that looks for "Played" on Home.

## Not in this PR

- Explaining what would raise reliability (frontend#576).
- The doubles breakdown tiles' own layout beyond what the shared tile gives them.

## Proof

- The new tests failed first for the missing ring, the extra lines in the tile, the popover name and the bare word in the chart. They pass with the change.
- Gate: format, lint, type check, 4968 unit and component tests, both builds, the build check and 466 e2e tests pass. One e2e run failed in "changes the gender and age group with the keyboard" (`e2e/profile.spec.ts`), which this change does not touch: the test reloads the page before the last save has answered.
- Driven on the mock build at Pixel 7, 320px and 1280x720, in both themes: Home, another player's profile with two ratings and with none, all three levels, the popover with and without last played and an external reliability, rankings, search, Insights and Rating history. Nothing is cut and no page scrolls sideways. One, two and three parts can be told apart at 20px, in grayscale too.
- The chart's tooltip and table show no reliability on any page today (`reliability={false}` on Insights), so the mark there was checked in the component, and in a temporary build with it turned on, in both themes.
- The ratings popover with two external reliabilities has 528px of text. At 320x480 and 667x375 it ended at 658px, off the screen. It now ends at 464px and 359px, 16px inside the screen, and scrolls to its last line.
- Beside a point near the middle at 320px, the tooltip ran off the screen (5px past the left edge in the app, up to 31px in the component test). It now wraps and stays on the screen.
- With the match count added, the longest text (a four-digit count, a date and "100 out of 100" for both formats) is still 528px. It scrolls to its last line at 320x480 and fits whole on a Pixel 7, in both themes.
- At 320px, the Doubles search row needs 190px of its 196px. With the old 12px gaps it needed 198px, and the new test fails.

## Decisions

- 2026-12-12: the project owner chose the ring with the level's name visible over the ring alone, so players understand it without opening anything.
- 2026-12-12: the project owner chose to take the record line off the tiles, since Insights has it, and to move last played and the external reliability into the info popover.
- 2026-12-12: the popover's button is "About these ratings", because last played is not about what reliability means. Each format is a term in it, with its facts below.
- 2026-12-12: tiles stack below 448px of room. In two columns on a Pixel 7, "New" fit beside its rating and "Building" wrapped under it, so the tiles did not line up.
- 2026-12-12: the gap between the parts of a player row went from 12px to 8px, so "Doubles", its rating and the mark fit on one line at 320px.
- 2026-12-12: the project owner chose to put the match count in the popover, as the first fact of each format. The Privacy Policy says "With each rating you see how many matches you played in that format and when you last played", and this keeps it true. The tiles do not change. The tests of the popover's exact text changed with it, with the owner's approval.
- 2026-12-12, review: the cap is on `InfoPopover` only, so the other popovers do not change. It still scrolls the page to make room by the height of all its text. The popover is a tab stop, because Safari's keyboard cannot reach a scrolling box that is not one.
- 2026-12-12, review: the tiles' three-column class is gone. The two-column container rule always won over it.
