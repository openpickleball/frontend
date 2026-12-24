# Plan: Show the opponents a player meets most (issue #917)

**Status:** done

Risk tier: Medium. Low, raised one tier for a new API operation with a refreshed schema that also changes an operation the mocks serve, and one more for states and layout a unit test cannot fully exercise (320px, large text, both themes, focus). Below High: it only reads, and it changes no auth, data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- dataviz: not applicable, because this is a list of names and counts, with no chart.
- frontend-design, impeccable: not applicable, because the section uses the existing row, section and tokens.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this is an autonomous backlog run. Brad has not reviewed this plan or the wording. The choices under Decisions are open to Brad's review on the pull request.

Merge hold: none. A backend production deploy builds the app from this repository's `main`, so the section can go live together with the operation. Until the operation is there, the section hides (see Decisions).

## Background

- `GET /api/v1/me/insights/opponents` (`get_my_frequent_opponents`, backend#783, merged as backend `08419641`) takes no parameter and answers for the signed-in player. It gives `state`, `minimum` (3), `needed`, and `opponents`, each with `opponent` (`code` or null, `display_name`), `last_met_on` or null, and `overall`, `singles` and `doubles` (`matches_played`, `wins`, `losses`). The definitions are in the backend's `docs/insights/README.md`, "Frequent opponents".
- At most 10 by name, then one merged item with a null code for every opponent whose account is inactive or deleted. The merged item can cover several players and has no date.
- The list is empty unless `state` is `ready`. `needed` counts matches against the opponent met most. `empty` also covers a player whose only matches are 1 or 2 against hidden players.
- The head-to-head view is Compare (`/players/[code]/compare`), which shows one format at a time from `?format=`.
- The snapshot in `src/lib/api/schema/open.json` is the backend's document at `99343606`. It has no opponents, milestones, comebacks or deciding games, so it needs a refresh to `08419641`. That makes `comebacks` and `deciding_games` required on `InsightsSummaryOut`, which the mock's summary must then send.
- `services.ts` is in Home's first download, which is at 227.0 of 228 KB.

## Decisions

- **Title: "Opponents you meet most".** The issue calls the section "Rivals". The backend's glossary (`CONTEXT.md`, "Frequent Opponent") came later and says to avoid "rival", because nothing is judged or ranked, and the issue asks for copy that is friendly and blames nobody.
- **Where:** your own Insights only (`owner.yours`), after When you play and before Season recap. Like When you play it counts singles and doubles together, so it does not follow the format pick. Never on another player's page or in the preview, and nothing is asked for there.
- **Rows** are the shared `PlayerRow`, in the order sent, with Played, Won and Lost from `overall` as sent. Nothing is added up. A match with equal games won is neither a win nor a loss, so the figures need not add up.
  - The note under the name says how the matches split and when you last met: "3 in Doubles, 1 in Singles. Last met 8 Jun 2026." With one format: "All in Doubles. Last met 8 Jun 2026." Compare shows one format at a time, so the split explains why its numbers can be smaller.
  - The merged item has no link, no chevron and no date. Its note is "Opponents whose accounts are no longer active, counted together." It has no split, because the note is already long.
  - No label ranks or judges an opponent, and nothing about ratings shows, so there is no Demonstration label.
- **Link:** a row opens Compare in the picked format when you met in it, and in the other format when you did not, so a link never lands on "You haven't played against Robin yet." `?format=` is left out for Doubles, as everywhere.
- **The first 5 show**, then "Show all opponents" with focus on the first added row, as Partners does.
- **Intro:** "Singles and doubles are counted together. Pick a player to compare your record." With only the merged item listed, the second sentence is left out.
- **Last line:** "Pending, disputed, voided and on hold matches are left out.", as in How you play. It does not say "matches that count", for the same reason as there.
- **Empty and sparse** use `ChartUnlock` with no action (How you play already has Record a match on this page):
  - Empty: "No opponent to show yet." and "An opponent shows here after 3 matches against them.", with `minimum` as sent. Never "you have not played yet".
  - Sparse: "No opponent to show yet." and "Play 2 more matches against the opponent you have met most, and they show here.", with `needed` as sent ("1 more match").
- **Loading and errors:** its own loading line ("Loading your opponents…") and `StatsAlert` with Try again ("Your opponents didn't load.", "Your opponents need a connection."), apart from the rest of the page, so a failure here never hides another section.
- **A 404 hides the section**, with no word about why. The operation itself never answers 404, so it means a backend without it. After Try again gets a 404, focus goes to the page title.
- **The read lives in a module of its own**, not in `services.ts`, to keep it out of Home's first download. The size budget does not change.
- **Schema:** refreshed to backend `08419641`, which also brings the operations for #918 and #919. The mock's summary sends correct `comebacks` and `deciding_games`, because the type requires them. The app doesn't map or show them here: that is #918. No milestones mock: that is #919.
- **Privacy Policy:** the wording for this list is already collected on frontend#778. Nothing is stored in the browser.

## Acceptance criteria

1. Your own Insights lists the most frequent opponents in the order sent, with the record against each and the date you last met.
2. Each named opponent links to Compare, in a format you met in. The merged item has its usual label and no link, no date, and isn't worded as one person.
3. The copy is friendly, blames nobody, never says "rival", and never says that you have not played.
4. Loading, empty, sparse, full, error and hidden (404) states each have a component test.
5. The section never shows, and the app never asks, on another player's page or in the preview.
6. A 404 or a failure of this read leaves the rest of Insights as it was.
7. No sideways scroll and nothing clipped at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. The rows and Show all opponents work by keyboard, and axe finds nothing.
8. The app never adds up or works out a figure, and says nothing about mixed, men's or women's doubles.
9. The schema snapshot equals the backend's `openapi/openapi.json` at `08419641`, and `pnpm api:gen` leaves no diff.
10. Home and Sign in stay within the unchanged size budget, and Home's first download does not grow.
11. `app/AGENTS.md` describes the section. The full gate passes.

## Files that change

All under `app/` unless noted.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: the refresh.
- `src/lib/mocks/handlers/insights-summary.ts` and `src/lib/mocks/insights-summary.test.ts`: comebacks and deciding games, after `apps/insights/personal.py`. `countedMatches` and `shown` are exported already.
- New `src/lib/mocks/handlers/opponents.ts`, registered in `handlers/index.ts`, with `src/lib/mocks/opponents.test.ts`: after `apps/insights/opponents.py` and `opponent_records` in `apps/ratings/records.py`. Its figures agree with the mock's head-to-head. A doubles match with two hidden opponents counts once.
- New `src/lib/features/players/frequent-opponents.svelte.ts`: `fetchMyOpponents` and `FrequentOpponentsView` (idle, loading, ready, hidden, error; a later load wins; `retry`, `cancel`), after `activity-view.svelte.ts`. New `frequent-opponents.ts`: the words and the link's format. Tests for both.
- New `src/lib/features/players/frequent-opponents.svelte` with a component test. Rename one of the three files if the names clash for imports.
- `src/lib/features/players/types.ts`: the answer's types. `partner-stats.ts` and `services.ts`: `toHeadToHead` takes an answer without the player's own code, and `nullOn404` is exported, so the read reuses both.
- `src/lib/features/players/player-row.svelte`: an optional `href`, the player's profile without it, with a test.
- `src/lib/features/players/index.ts`: the exports and the header comment.
- `src/routes/players/[code]/insights/+page.svelte`: the view and the section.
- New `e2e/frequent-opponents.spec.ts`. `e2e/large-text.spec.ts`: its Insights check waits for the section. `e2e/insights.spec.ts`, `e2e/match-chance.spec.ts` and `e2e/season-recap.spec.ts`: their lists of section titles get the new one.
- `AGENTS.md`: the Insights bullet (and Compare's, on how it is reached).
- This plan.

## Order of work

1. The schema refresh and the mock's summary, test first, in one commit, so every commit type-checks.
2. The mock of the operation, test first.
3. The read, the view and the words, test first.
4. `PlayerRow`'s `href`, then the section, state by state.
5. The route, e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- `PlayerRow` may be in Home's download. Measure `pnpm check:size` before and after.
- "Pending, disputed, voided and on hold matches are left out." now shows a third time on the page, and names of players show in more places, so an existing locator can become ambiguous. Run the whole suite, and narrow a locator without changing what it checks.
- The late section moves what is under it (Season recap, Community). It is far below the first screen, and When you play does the same.
- #918 and #919 change the same page and bullets. Keep edits to shared files to a few lines.

## Proof

- Criteria 1 to 4, 6, 8: unit and component tests.
- Criteria 2, 5, 6, 7: `e2e/frequent-opponents.spec.ts`, with the network checked on another player's page and in the preview, and the operation answering 404 and 500.
- Criterion 9: compare the snapshot with the backend file as parsed JSON, then `pnpm api:gen` and `git diff`.
- Criterion 10: `pnpm check:size` on `origin/main` and on the branch.
- Live drive on the mock dev server: ready, more than 5, the merged item, sparse, empty, 404 and a failure with Try again, at 320, 375 and 1280px in both themes and at 200% text, by keyboard, and each link's Compare page against the row's numbers.
- Measured on `4ca9aea0`: `grep -rniE "rival|meet most|met most" app/src app/e2e` finds only the word "arrival" in a comment and a test name, so no existing text or locator clashes with the title.
