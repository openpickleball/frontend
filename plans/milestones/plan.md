# Plan: Show the milestones a player has reached (issue #919)

**Status:** done

Risk tier: Medium. Low, raised for layout, themes, keyboard and a drawn picture that a unit test cannot fully exercise. It mostly adds. It only reads, and it changes no auth, stored data or outward message.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string, without changing a string fixed below unless it is wrong (then edit this plan).
- context7: invoke only for a library API the repo does not already use.
- dataviz: not applicable, because this is a list of words and counts, with no chart.
- frontend-design, impeccable: not applicable, because the section, group, dialog and card already exist.
- Django, allauth, Celery, ninja, Expo and email skills: not applicable, nothing outside `app/` and `plans/` changes.

Approval: this is an autonomous run. Brad has not reviewed this plan or the wording. The choices under Decisions are open to Brad's review on the pull request.

Merge hold: none. A backend production deploy builds the app from this repository's `main`, and production doesn't have the operation yet, so the section hides on a 404.

## Background

- `GET /api/v1/me/insights/milestones` (`get_my_milestones`, backend#785, merged in backend#798) takes no parameter and answers for the signed-in player, singles and doubles together. It is in the schema snapshot already. Its rules are in the backend's `apps/insights/milestones.py` and `docs/insights/README.md`, "Milestones".
- `state` is `empty` or `ready` (`minimum` is 1), `reached` is newest first (`kind`, `target`, `reached_on`), and `upcoming` is closest first (`kind`, `target`, `count`, `needed`), at most one of each kind. A kind is left out of `upcoming` once its last step is reached.
- The steps can change, so the app never lists them.
- For `win_streak`, `count` is the run the player is on now, 0 when their newest match is not a win. It is not their best run.
- Nothing is stored. A milestone can go away, move to another date or appear when a match is voided or recorded late, and the answer doesn't say that it happened.
- The backend's glossary says to avoid "badge", "achievement", "level" and "points", because nothing is awarded or ranked.
- `services.ts` is in Home's first download, which is at about 226.7 of 228 KB.

## Decisions

- **Where:** a section "Milestones" on your own Insights only (`owner.yours`), after When you play and before Opponents you meet most. It doesn't follow the format pick. It never shows, and nothing is asked for, on another player's page or in the preview.
- **Order:** an intro, "Singles and doubles are counted together.", then a group "Latest", then a group "Next" (`ChartGroup`, which draws the group label), then the notes.
- **Latest:** the first 3 of `reached` in the order sent, each with its name and its date ("8 Nov 2026"), then "Show all milestones" when there are more, with focus on the first added row, as Opponents you meet most does. A row is no link, because the answer doesn't say which match it was.
- **Row markup:** a plain `ul` and `p` inside `Item`, not `ItemGroup` and `ItemDescription`. The app's start file lists the files of every page, so those two would add 8 bytes to Home and Sign in, which may not grow.
- **Names:** "10 matches", "3 wins in a row", "5 different partners", "10 different opponents". With a target of 1: "1 match", "1 win", "1 partner", "1 opponent".
- **Next:** the first entry of `upcoming` only, with the name and a line: "4 so far, 6 to go." For wins in a row: "Your run now is 2 wins, 1 to go." With a count of 0: "5 to go.", and for wins in a row "3 wins to go." The numbers are `count` and `needed` as sent. Nothing says "best run", and nothing says that a run ended. With an empty `upcoming` the group is left out, with no word about it.
- **`reached` empty while `upcoming` isn't:** only possible if the steps change. Latest says "None yet.".
- **A kind the app doesn't know** (a newer backend) is dropped from both lists as the answer is read, because the app has no words for it.
- **Notes, last:** "A milestone can change or go away when a match is voided or added later." then the shared `HOW_YOU_PLAY_NOTE` ("Pending, disputed, voided and on hold matches are left out."), in one paragraph. There is no other word, color or toast about a milestone that went away or moved, because the app can't know that it did.
- **Empty** (`ChartUnlock`, no action, because How you play already has Record a match on this page): "No milestones yet." and "Your first one shows here after 1 match that counts.", with `minimum` as sent.
- **Sparse:** the API never sends it, because the minimum is 1. The type allows it, so it has words, and a test with a made-up answer: "No milestones yet." and "Play 2 more matches that count, and your first one shows here.", with `needed` as sent. The state a player with little data really gets, one match with one milestone and the next one, has a test of its own.
- **Loading and errors:** a loading line ("Loading your milestones…") and `StatsAlert` with Try again ("Your milestones didn't load.", "Your milestones need a connection."), apart from the rest of the page.
- **A 404 hides the section**, with no word about why, as in Opponents you meet most. After Try again gets a 404, focus goes to the page title.
- **Share card:** each reached milestone's row has its own Share icon button, as each figure on Season recap does, so nothing is picked for the player. Only with a `sharer`, so from 18. It opens the one `ShareCardDialog`.
  - Title: "Share your milestone: 10 matches". File: `open-milestone-matches-10.png` (`win_streak` is `win-streak`).
  - Picture (`statSpec`): "Milestone", "10", "matches" ("wins in a row", "different partners", "different opponents"). No date, because the Privacy Policy's text on pictures doesn't mention one, and no format, because both are counted.
  - Share text: "I reached a milestone on OPEN: 10 matches."
  - It counts matches, so there is no ring, level or Demonstration label. It names nobody else.
  - The card's function is in `milestones.ts`, as the recap's are in `season-recap.ts`, so Home downloads nothing for it.
- **The view:** `FrequentOpponentsView` already does all this one needs. Its body moves to a generic base class, `OwnInsightView<T>`, that both views extend, so there is no third copy. Its behavior and its tests don't change.
- **Privacy Policy:** the wording for milestones is already collected on frontend#778 (2026-12-24), and version 28 covers pictures of a player's other stats. Nothing is stored in the browser.

## Acceptance criteria

1. Your own Insights shows the latest milestones, in the order sent with the date of each, and the next one with how far away it is.
2. Every number is as sent. The app lists no steps. The words for wins in a row say that the count is the run now.
3. A milestone that goes away, moves or appears after a voided match causes no error and no alarm.
4. Loading, empty, sparse, few (one match), full, error and hidden (404) states each have a component test.
5. Each reached milestone has a share card in the one share dialog, only from 18, that names nobody else. The name is off until turned on, and nothing is sent until Share is pressed.
6. The section and its cards never show, and the app never asks, on another player's page or in the preview.
7. A 404 or a failure of this read leaves the rest of Insights as it was.
8. No sideways scroll and nothing clipped at 320, 375 and 1280px in both themes, nor at 320 and 390px with 200% text. The share dialog's title stays clear of Close there for the longest name. Everything works by keyboard, has names and roles for a screen reader, and axe finds nothing.
9. Home and Sign in stay within the unchanged size budget, and neither grows.
10. `app/AGENTS.md` describes the section and the card. The full gate passes.

## Files that change

All under `app/` unless noted.

- New `src/lib/mocks/handlers/milestones.ts`, registered in `handlers/index.ts`, with `src/lib/mocks/milestones.test.ts`: after `apps/insights/milestones.py`, from `countedMatches`, `summaryMatch` and `shown`. No player gives the empty answer.
- `src/lib/features/players/types.ts`: the answer's types.
- New `src/lib/features/players/own-insight-view.svelte.ts` (`OwnInsightView<T>`), and `frequent-opponents.svelte.ts` built on it.
- New `src/lib/features/players/milestones-view.svelte.ts`: `fetchMyMilestones` and `MilestonesView`, with a test.
- New `src/lib/features/players/milestones.ts`: the words and `milestoneCard`, with a test.
- New `src/lib/features/players/milestones.svelte`, with a component test, with a sharer and without. New `src/lib/features/players/milestones-testing.ts`: the made-up answers the tests share.
- `src/lib/features/players/share-card-dialog.svelte.test.ts` (the drawn pictures) and `share-card-dialog-title.svelte.test.ts` (the longest title).
- `src/lib/features/players/index.ts`: the exports and the header comment.
- `src/routes/players/[code]/insights/+page.svelte`: the view and the section.
- New `e2e/milestones.spec.ts`. `e2e/large-text.spec.ts` waits for the section, and its count of share buttons changes. `e2e/insights.spec.ts`, `e2e/match-chance.spec.ts`, `e2e/season-recap.spec.ts` and `e2e/frequent-opponents.spec.ts`: their lists of section titles get the new one. `e2e/share-stats.spec.ts`: locators that count every share button on the page.
- `AGENTS.md`: the Share card and Insights bullets.
- This plan.

## Order of work

1. The mock, test first.
2. `OwnInsightView`, with the opponents' tests unchanged and green.
3. The read, the view, the words and the card, test first.
4. The section, state by state.
5. The route, e2e, `AGENTS.md`, the full gate, the live drive.

## Risks

- More "Share your ..." buttons on Insights, and the left-out note once more, can make an existing locator ambiguous. Run the whole suite, and narrow a locator without weakening what it checks.
- `share-card.ts` and `services.ts` can be in Home's download. Measure `pnpm check:size` before and after.
- Dialog titles are longer than any so far: check them at 320px with 200% text.

## Proof

- Criteria 1 to 5: unit and component tests. Criterion 3 also in e2e: void a match in the mock's state, open the page again, and the milestone is gone, with no alert and the rest as before.
- Criteria 5 to 8: `e2e/milestones.spec.ts`, with the network checked on another player's page and in the preview, the operation answering 404 and 500, and a saved and a shared card.
- Criterion 9: `pnpm check:size` on `origin/main` and on the branch.
- Live drive on the mock dev server: ready, few, empty, 404, a failure with Try again, a voided match, a card saved, an under-18 account, at 320, 375 and 1280px in both themes and at 200% text, by keyboard.
