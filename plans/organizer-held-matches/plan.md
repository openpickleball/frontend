# List held matches an organizer member can vouch for (issue #472)

**Status:** done

**Risk tier:** Medium. It changes what two toasts say and adds a list to a stateful page, over more than a few files. It adds no permission, no data change and no new API call: the backend still decides who may vouch.

**Domain skills:** none apply. The app is Svelte 5 with shadcn-svelte, and `app/AGENTS.md` has its UI rules. The Django, React, Expo and email skills are for other stacks.

## Goal

A held match of an organizer's Event, in which a member did not play, is reachable only from a notification today. When this is finished, the Events page (`/organizer`) has a "Held matches" section with those matches, and nothing in the settle flow says that a held match counts.

## Acceptance criteria

1. `/organizer` has a "Held matches" section after "Disputes to settle" and "Disputed voids to settle", and before "Your organizers". It is there only when the list has a match or failed to load. A member with two-factor off gets no section and no request.
2. The section lists only Event matches the member did not play in (`match.event` and no `viewerSide`), from `GET me/matches/holds`. The held matches they can vouch for as a player stay in Needs you until their team vouches, unless disputed. A held Event match they played in, unless it is from a trial, is in neither list: they can't vouch for it, so it is "On hold" (or "Disputed") in their Matches.
3. Rows are the existing match rows. Each opens its match page, where the existing vouch button and dialog are. A row is tagged "Needs your vouch" until the organizer has vouched, then "On hold". A disputed match stays "Disputed", as the backend's order of states has it. The match page has the same tag for the member, instead of "Confirmed" for a match on hold.
4. More than 20 are paged with Newer and Older in the page, and the count covers only the listed matches. A failed load has Try again. It works at 320px and with the keyboard only, and has no axe violation.
5. After a dispute is settled as confirmed, the toast says that the match counts only when the holds list, read after the settle, does not have it. When it does, the toast says it is on hold and names Held matches. When that read fails or stops before the end of the list, the toast says neither. Leaving for the Events page does not wait for that read.
6. The same holds for the correction that settles a dispute. The backend flags a correction against every match with the same teams and date (`insert_draft`, `_near_matches`), so a correction can land on hold: `CORRECTED_TOAST` has the same problem.
7. The texts shown before settling don't promise that the match counts: the Confirm choice, the correction page's intro and the note under its submit button.
8. The mock keeps a hold when a dispute is settled as confirmed, puts a correction with the same date as a held match on hold, lists an Event's holds for a member who may settle it, and lets that member vouch. It drops the hold when a dispute is voided, as today.
9. A member who did not play is not offered "report this organizer" on their own organizer's held match.

## Files that change

All under `app/src/lib/` unless said.

- `features/matches/services.ts`: `listOrganizerHolds(offset)`. It asks nothing and is empty when `mayListOrganizerDisputes()` says no. Otherwise it reads the holds list in full (pages of `HOLDS_PAGE`, at most `HOLDS_MAX_PAGES`, like `findHold`), keeps the matches of criterion 2 once each, and gives the asked page of `PAGE_SIZE` with the count of what it kept. Filtering one backend page at a time would leave short or empty pages and a wrong count. Also `standingAfterSettle(code)`: `'counts' | 'held' | 'unknown'`, from the same read as `findHold`, never throws. It is `unknown` when that read fails or stops at its page cap.
- `features/matches/format.ts`: `matchTag(match, hold?)` and `rowLabel(match, you, hold?)`. The hold matters only when `viewerState` is null and the status is pending or confirmed.
- `features/matches/components/match-row.svelte`: an optional `hold`. `match-view.svelte`: passes its hold to `matchTag`, and shows `ReportOrganizer` only to a player of the match.
- `features/matches/components/disputed-voids.svelte`: becomes `match-list-section.svelte` (`MatchListSection`), the same section for any list that hides when empty, with `loading`, `pages` and `pastTheEnd` texts and an optional `row` snippet. Its three uses and its test follow the name. `paged-match-list.svelte` takes `pastTheEnd` (default `DISPUTES_PAST_THE_END`) and `row`, and passes `row` to `MatchList`, which already takes it.
- `features/matches/components/organizer-disputes.svelte`: the new section, under Disputed voids. Each row gets its hold from `matchCache.holdOf`.
- `features/matches/settle.ts`: the section's texts, the toasts by standing, `OUTCOME_MEANS.confirmed`, `CORRECT_TEXT`. `features/record-match/form.svelte.ts`: `SETTLE_SUBMIT_NOTE`.
- `features/matches/settle-toast.ts` (new): `toastStanding(code, words)`, the toast after the read, which both pages share. `components/settle-section.svelte` and `settle-view.svelte` call it.
- `features/matches/needs-you.svelte.ts`: its comment that points to this issue.
- `mocks/match-workflow.ts`, `mocks/player-matches.ts`, `mocks/store.ts`: criterion 8. `MockHold.vouched` also takes `'organizer'`, the one level an Event match has.
- `app/e2e/organizer-held-matches.spec.ts` (new), and `app/AGENTS.md` for what becomes untrue.

## Texts

- Title: "Held matches". Intro: "Each of these has the same teams and date as another match, but other scores. None of them counts before both matches are vouched for. Open a match to see what it needs."
- Loading: "Loading held matches…". Past the end: "There are no held matches on this page".
- Settled: "Dispute settled. The match counts." / "Dispute settled. The match is on hold, so it doesn't count yet. See Held matches." / "Dispute settled. The score is confirmed."
- Corrected: "Correction saved. The corrected match counts." / "Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches." / "Correction saved."
- Confirm choice: "The match counts, unless it's on hold."
- Correction intro: "Fix the date, the scoring or the games. The corrected match replaces this one, and counts unless it's on hold."
- Submit note: "This voids the disputed match and records the corrected one with a new match code. The corrected match is confirmed, and counts unless it's on hold."

## Order of work

- [x] Mock: keep the hold on settle (failing test first), hold a correction, list and vouch for an Event's holds.
- [x] Toasts and texts of criteria 5 to 7 (failing tests first).
- [x] `listOrganizerHolds`, the tag, the shared section and the section on Events.
- [x] `ReportOrganizer` only for players (failing test first).
- [x] e2e, then `app/AGENTS.md`.

## Risks

- The riskiest step is the toast after a read. The settle page is gone by then, and another account may be signed in. Compare `session.email` before and after each wait, and say nothing for another account. The toast must come once.
- The holds read of the toast and the one of the new section run together and both write the cache. Both are from after the settle, so either order is right.
- A vouched match stays in the list until the other match is vouched for too, so the tag has to show the difference.
- `matchTag` is used by every list. Without a hold its answer must not change.

## Decisions

- Vouch stays on the match page, not in the row: the whole row is a link, and Disputes to settle works the same way.
- No mock fixture has a held Event match. The e2e test edits the mock state, as `void-disputes.spec.ts` does, so the other tests' lists and counts stay. Its 320px and axe check signs in as Larkspur's admin: the manager's Events page also has the notice of an unverified organizer, whose "See request" button axe refuses (its accessible name leaves out the button's text). That is older than this change and stays as it is.
- Not done: a tag for a held match in an Event's own match list, which the API has no hold field for, and a breadcrumb trail through Events for a match opened from there.

## Proof

| Criterion | Test                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1, 3, 4   | `organizer-held-matches.svelte.test.ts`, and the e2e spec: keyboard only from the row to the vouch, 320px and axe in both themes    |
| 2, 4      | `organizer-holds.test.ts` for `listOrganizerHolds`: the filter, the count, a second backend page, two-factor off, an account change |
| 3         | `format.test.ts`, a match page component test                                                                                       |
| 5, 6      | component tests for each standing, an account change during the read, and the mock's e2e path for a held dispute                    |
| 7         | `settle.test.ts` and the existing dialog and form tests, with the new texts                                                         |
| 8         | `mocks/organizer-disputes.test.ts` or a new mock test beside it                                                                     |
| 9         | a match page component test: a member who did not play, and a player who is a member                                                |

The live drive must show the section with a match, the vouch from the row to its toast, the tag after it, a settle of a held dispute, and a page with no held match.

Read on `main` at cb03494b: `settled()` ignores the match it is given and always says "The match counts.", and the mock's `resolveDispute` deletes the hold, so no test could show it. `matchTag` gives "Confirmed" for a confirmed match with no `viewerState`, held or not.
