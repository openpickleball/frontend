# A round reliability mark, and less in each rating tile

Status: in progress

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

- A tile in "Current ratings" holds the format's name, the rating, and the mark right next to the rating, on the same line where it fits. At 320px it may wrap under the rating, and nothing is cut.
- A tile with no rating still says "No Doubles rating yet", and nothing else.
- The record line (Played, Won, Lost) and the matches-played line go. The Stats section on Insights has the record.
- Last played and the reliability from an external rating go into the info popover by the section title, each naming its format, and only where the backend sent them. The popover keeps its explanation of the levels.

### Elsewhere

- Player rows (rankings and search) get the ring through `ReliabilityMeter`, in the space they have.
- The rating chart's tooltip and table use `ReliabilityMeter` in place of the bare word, where the chart shows reliability today. Where it shows none, it still shows none.
- The Demonstration label does not change: one per section.

## Acceptance criteria

1. Each tile shows the format, the rating and the ring with its word, and nothing else. A tile with no rating shows only its format and "No ... rating yet".
2. The ring fills one, two or three parts for New, Building and Reliable, and its accessible name is "Reliability: " and the level.
3. Last played and the external reliability are in the info popover for each format the backend sent them for, and nowhere when it sent none.
4. Rankings, search results, and the chart's tooltip and table show the same mark wherever they show reliability today.
5. The record is still on Insights, and the Insights link shows in the same cases as before.
6. Nothing overflows or is cut at 320px, the ring reads in both themes, and its parts can be told apart without color.

## Files that change

- `app/src/lib/ui/reliability-meter/`: the mark and its test.
- `app/src/lib/features/players/ratings-card.svelte`, `player-profile.svelte`, `ratings.ts` (popover terms), `player-row.svelte` if its layout needs it, and `rating-history-chart.svelte`.
- `record-line.svelte`, and the `under` and `hasRecord` props, are removed if nothing else uses them. The stats read stays if the Insights link or another section needs it.
- Their tests, and the e2e specs that read tiles.
- `app/AGENTS.md`: the lines on Home's tiles and on `ReliabilityMeter`.

## Order of work

1. Failing tests for the mark, the tile, the popover and the chart. Commit them red.
2. The mark, then the tile and popover, then the chart.
3. Existing tests that pin what this plan removes or moves change in the red commit. The PR lists them.

## Risks

- The popover now holds facts about a player, not only definitions. Its name, "What does reliability mean?", has to still fit what is in it.
- A chart tooltip is one live region or label in places. The mark must not be read twice there.
- Every e2e that looks for "Played" on Home.

## Not in this PR

- Explaining what would raise reliability (frontend#576).
- The doubles breakdown tiles' own layout beyond what the shared tile gives them.

## Proof

Filled in by the work.

## Decisions

- 2026-12-12: the project owner chose the ring with the level's name visible over the ring alone, so players understand it without opening anything.
- 2026-12-12: the project owner chose to take the record line off the tiles, since Insights has it, and to move last played and the external reliability into the info popover.
