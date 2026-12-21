# Plan: Ask players if they played the same teams again (issue #783)

**Status:** in progress

Risk tier: High. Raised for a changed API contract, altered behavior (a 409 and an offline resend no longer end the same way), async work (the offline queue, retries), and many files.

Domain skills: superpowers:test-driven-development, invoke. frontend-design and impeccable, not applicable: the question uses the existing Alert and Button, with no new design. vercel-react and expo skills, not applicable: the app is Svelte. Django skills, not applicable: the backend is only read.

## Goal

Two teams often play twice in one day. Backend ADR 0148 (backend#712, `separate_from` and `another_match`) can record both, but only when the player says so. The app asks, and never says it for the player.

Plan approval: given by the owner in advance for this run. Merge hold: until production serves `separate_from` (an older backend answers 422 to the unknown field).

## Words

- An *earlier report* is a match that is not voided, has the same two teams (in either order, players in any order) and the same date, and that players reported themselves (`isSelfReported`). Only an earlier report can be named.
- *Named* codes are the ones in `separate_from`. At most 10.

## Acceptance criteria

1. Before a new match is sent, online or from the offline queue, the app reads the player's matches on that date. If there is an earlier report that is not named yet, whatever its scores, nothing is sent and the player is asked "Did you play these teams again?", with each earlier report and its scores, up to as many as the match can still name (`askCap`).
2. A 409 `duplicate_match` with an `existing_code` asks the same question when that match is an earlier report, is not already named, and fewer than 10 are named. Otherwise (an organizer's or app's match, one the player can't open, no code, already named, or 10 named) the app says the match is already recorded, with no "Yes".
3. "Yes, we played again" sends the match with the shown codes added to those already named. With more than 10, the ones with the same scores come first. A new 409 with another code asks again. A code is never added without this press.
4. "No, it's the same match" sends nothing and opens the match already there: the one with the same scores, else the newest. On the form, the kept draft goes. In the queue, No first reads the day's matches again. If OPEN has other matches now than the question showed, nothing is deleted and the question asks about those, or shows the voided notice when there are none. Otherwise, or when that read fails, the waiting match is deleted from the device.
5. Named codes stay with the form for the same two teams and date only, so a retry sends the same list. They are dropped when a team or the date changes. A match the form queues carries them, and every resend from the queue sends exactly the stored list.
6. A double tap sends one match. A retry or an offline resend after a first try that did arrive records nothing more: it ends in the question or the refusal.
7. In the queue, a match that needs an answer stays on the device, is never sent by itself (also when its earlier matches were voided since and OPEN has no other report of those teams that day: the notice says so and offers "Record this match" and "Delete"; a correction's new match is asked about instead), and the notice in the app asks the question the next time the app is open, on every page that shows the notice. It survives a reload. A match that is already recorded and can't be another one stays too, says so, links to that match when its code is known, and offers Delete.
8. If the read before sending fails, nothing is sent. With no connection the match is queued, as before. Any other failure reads as a failed send, and a queued match waits for the next try.
9. Before the viewer's team confirms, a match with `another_match` true says "Reported as another match between these teams on this day, not the same one sent twice.", above Confirm, with a link to each earlier report when there is one (its scores in the link text). A failed read leaves out only the links. It does not show once the viewer's team has confirmed, or on a disputed or voided match.
10. The upload form explains two matches on one day: list both; `matchNumber`, the optional last column, a whole number from 1 to 999999, different for each match of the same two teams on one day, needed only when the scores are the same; uploading the same file again adds nothing; a wrong score is corrected on OPEN, never with a new number; and, in plain words, what the report's `invalid_match_number`, `match_number_used` and the `duplicate_match` hints mean. The report shows the backend's messages for them. The template link is the published template.
11. Corrections, settles and an organizer's own adds never send `separate_from` and never ask.
12. The question logic is in `src/lib/features/same-teams/`, apart from any page's markup, and `RecordForm` (state) holds the question, so #761 can reuse both.
13. `site/AGENTS.md` (and the matching line in `app/AGENTS.md`) say that policy wording is collected on #778 and changed by one weekly PR. No file under `site/public/` changes.

## Design

**`src/lib/domain/repeat-match.ts`** (pure, unit and property tested): `MAX_SEPARATE_FROM = 10`; `sameTeams(a, b)` on two pairs of code lists, order-free, false when a code is null; `sameScores(...)`, which compares games from the same team's side; `isEarlierReport(match, lineup)`; `orderEarlier(earlier, own)` for the order (same scores first, then the newest, so the first is the one No opens) and `withNamed(named, shown)` for the cap.

**`src/lib/features/same-teams/`** imports api, domain and ui only, so `offline`, `record-match` and `matches` can all import it without a cycle:

- `earlier.ts`: `findEarlierReports({ teamA, teamB, playedOn, format }, { api })`. `GET me/matches` with `format`, `limit=100` and every `show` value but `voided`. The list is newest date first, so stop at the first older date, the end, or 10 pages. A refusal that is not about the session, two-factor, the agreements, CSRF, throttling or the connection is rethrown as kind `server`, so a queued match waits instead of being refused.
- `send.ts`: `sendReport(body, { api })` resolves to `{ kind: 'recorded', created }` (the API's answer, unmapped) or `{ kind: 'ask', earlier: Match[] }`, and throws the `AppError` otherwise. It reads first, then posts, then on a named 409 reads that match with `GET matches/{code}`. Once 10 are named it doesn't read first: an 11th could never be named, so the question would never end. A 404 there means it can't be named: the 409 is thrown. This is the only code that posts a player's own new match. Its `ask` names no more matches than the match can still name (`askCap`), so Yes names every match the player was shown; the record form, the queue and Simple view all get that from here. The caller passes `stillMine`, asked after the read and right before the post: when the player signed out or the account changed, the result is `stopped` and nothing is sent. `submitMatch` compares the session with the one at the press, so #761 gets it too, and the queue compares its `run`. The form then shows and queues nothing.
- `copy.ts` and `components/same-teams-question.svelte`: the question, the earlier matches with their scores from the player's side and where each stands (waiting for confirmation, confirmed, disputed), Yes and No. Props only: `earlier` (matches, or a code alone for one that could not be read), `own`, `busy`, `onyes`, `onno`, and `children` for the waiting match's own line in the queue notice. It also names the two teams. Focusable from outside.
- `index.ts` documents how a page uses it.

**Record form.** `checkedBody` gives `separate_from` to new matches only (`MatchSubmitIn`). `submitMatch(draft, own, { api, separateFrom })` resolves to `{ match }`, `{ ask }`, or `{ stopped }` (the player signed out or the account changed before the post). `RecordForm` gets `question` (null unless it belongs to the values now in the form: editing anything hides it, and an edit made while the send was out gives a failure notice that says the match was not recorded), `named`, `answerAgain(...)` (adds the codes and sends) and `sameMatchCode` for No. `sending` covers the read and the post. `RecordMatchForm` draws the question where the failure notice is, moves focus to it, and calls a new `onsame(code)`. `/record` then drops the fixed queue copy, as after recording, and opens the match.

**Offline queue.** `MatchBody` becomes `MatchSubmitIn` with `separate_from` optional: it is missing in an item stored by an older version, which reads as an empty list. `SendOutcome` loses `duplicate` and gains `ask`. `Problem` gains kind `again` with `earlier: MatchCode[]` (codes only, no scores), and `duplicate` may carry the code of the match to open. `store.ts` reads both back with checked codes. A stored question with no valid code waits to be sent again, so the match is never dropped. `queue.asking` lists the matches that need an answer, apart from `refused`. `SentMatch.duplicate` and its toast go. Two tabs share the store, so a match is changed only from what is stored now: `QueueStore.update(id, change)` reads and writes in one transaction. An answer to a send is stored only when the match is still there as it was sent. `queue.playedAgain(id, shown)` and `queue.sameMatch(id, shown)` carry the codes the question showed. When the stored question asks about others or is gone, nothing changes and the notice shows what is asked now. Yes stores the longer list with no problem, then flushes. Stored before sent, so a resend has the same list. The notice loads the earlier matches to show their scores, and still works with links alone when that read fails (`components/queue-question.svelte`). The question follows what that read finds that the match doesn't name yet (same scores first). When some of the asked matches are gone (voided since) and nothing is new, it asks about the rest only. When the read finds a report the question didn't show, such as the new match a correction made, it asks about what was found, since the player hasn't seen it. Only when the read finds no report at all does the match stay and is never sent by itself (`queue.stillThere` marks the question `gone`): the notice says the earlier match was voided and offers "Record this match" (`recordGone`, sends it naming nothing new) and "Delete" (`deleteGone`), through `QueueStore.update` with the same stale-tab checks. A read that finds none is believed once for each question in a visit: when "Record this match" asks the same again, the read was behind and the question stays. "No, it's the same match" reads the earlier matches again first: when OPEN has other matches now than the question showed (one voided, or corrected into a new one), nothing is deleted, and the question follows what OPEN has now (asks about those, or shows the voided state when there are none). One pure helper, `askNow` in `domain/repeat-match.ts`, says what a question asks about after a read, for the notice's read and for No alike, so a read with more reports than the match can name (the first ones of which are the question) changes nothing. A question asks about at most `askCap`: the room the match has left to name, or the whole limit once it has none. When No's read changes the question in place, focus goes to the question, so the player hears what it asks about now before answering again. When that read fails, No deletes as the player said. Decision A (frontend#783, https://github.com/openpickleball/frontend/issues/783#issuecomment-7893146087); the two locked tests rewritten for it are in commit 040e1857. When a match leaves the question this way and had focus, focus moves to the notice's heading. The read before a send is one of the root layout's background reads (`EARLIER_READ`), so one the agreements hold refuses doesn't load the page again.

**Match page.** `Match.anotherMatch` from `another_match`. `StatusPanel` takes the note; `MatchView` reads the earlier ones with `findEarlierReports`, leaving out the match itself and any created after it, and drops a late answer for another match or account.

**Upload form.** The help is a closed row under the template link, "Two matches of the same teams on one day", so an organizer who doesn't need it still reaches the file field at once. It doesn't say that the template has the column, which is true only once partner-docs publishes it, and says that the same file adds nothing unless a match was corrected or voided since.

**Mocks** follow backend ADR 0148 for a player's report: `separate_from` is validated (list of text, at most 10), a code that does not fit has no effect, an exact report that is not named is a 409, an unnamed report with other scores holds both, `another_match` is true when a fitting report was named. The CSV mock takes the optional 23rd column and answers with the backend's exact messages (`apps/matches/results_files.py`, `csv_format.py` at backend `origin/main`).

## Files that change

- `app/src/lib/api/schema/open.json` and `generated/open.d.ts`, from backend `origin/main`. It also brings `rating_change_emails`, Club Events and the withdrawal of a verification request, which nothing here uses: only the mocks' types follow.
- New: `domain/repeat-match.ts`, `features/same-teams/`, with tests.
- `domain/models.ts`, `domain/mappers.ts`; `features/record-match/{service,form.svelte,index}.ts`, `components/record-form.svelte`; `features/offline/{send,types,store,queue.svelte,copy,index}.ts`, `components/queue-notice.svelte`; `features/matches/components/{status-panel,match-view}.svelte`; `features/matches/{status,settle}.ts` (a hold no longer claims other scores: a report named while it is disputed can have the same ones); `features/organizer/copy.ts`, `components/upload-form.svelte`; `routes/record/+page.svelte`, `routes/+layout.svelte`; `mocks/`.
- e2e: `record.spec.ts`, `offline.spec.ts`, `matches.spec.ts`, `organizer-results-files.spec.ts`. `e2e-live/happy-path.spec.ts` answers the question, which a second run on one day gets.
- `app/README.md`, `app/AGENTS.md`, `site/AGENTS.md`, `plans/offline-match-queue/plan.md` (one dated note that a named 409 no longer counts as sent).

## Order of work

1. Schema and types, mocks' types. Commit.
2. Domain helpers, then mocks for `separate_from`. Commit.
3. `features/same-teams/`. Commit.
4. Record form and `/record`. Commit.
5. Offline queue, notice, layout. Commit.
6. The note on the match page. Commit.
7. Upload help and the CSV mock. Commit.
8. e2e, docs. Commit. Full gate.

## Risks

- One more read before each new match. It is one request for almost every player. It fails closed on purpose: a match sent blind can put two matches on hold.
- The queue used to drop a match on a named 409. Now a resend whose first try arrived asks a question about the player's own match. The issue asks for this, since the app can't tell the two cases apart.
- Existing tests that say "409 counts as sent", or that count requests, change because the behavior does. No other test may be loosened.
- The read and the post are not one step, so another player's report can arrive in between. The backend then refuses or holds it, as today.
- Two matches waiting in one queue for the same teams: the first is sent, then the second finds it and asks.
- The published template (partner.openpb.org) has no `matchNumber` column until partner-docs follows the backend release.

Not done on purpose: no tag on match rows (Confirm is only on the match page), no change to the Privacy Policy (wording goes to #778), no Simple view (#761).

## Proof

Decision A rewrote two locked tests (commit 040e1857). At the merge base, without this feature, both fail. The scratch worktree was removed after.

```
# a scratch worktree outside the repo, at the merge base 5813f0aa, with only the two
# rewritten test files from 040e1857 copied in
git worktree add --detach <scratch directory> 5813f0aa
npx vitest run --project browser src/lib/features/offline/components/queue-notice-earlier-gone.svelte.test.ts src/lib/features/offline/components/queue-notice-sent-focus.svelte.test.ts
 FAIL  |browser (chromium)| src/lib/features/offline/components/queue-notice-earlier-gone.svelte.test.ts > keeps the match and lets the player choose when none of them is there any more
 FAIL  |browser (chromium)| src/lib/features/offline/components/queue-notice-earlier-gone.svelte.test.ts > asks only about the ones that are still there, and Yes names only those
 FAIL  |browser (chromium)| src/lib/features/offline/components/queue-notice-earlier-gone.svelte.test.ts > looks again only once when the send still finds a match that the read does not
AssertionError: Target cannot be null or undefined.
 FAIL  |browser (chromium)| src/lib/features/offline/components/queue-notice-sent-focus.svelte.test.ts > moves focus to the main area when the match the player answered for is sent
TimeoutError: locator.click: Timeout 14873ms exceeded.
```


Unit and component tests per criterion (1 to 11), with the API at the fetch level for `sendReport`, a property test for `sameTeams` and the cap, queue tests over the memory store, and e2e for: same scores twice online; other scores twice online; offline then back online with a match already there, answered Yes and answered No; an organizer's match with no Yes; the note before confirming; the upload help and the report's answers. Axe runs on the question.

Live drive: the same paths in `pnpm dev` with `PUBLIC_API_MOCK=all` at 320px and desktop, in both themes, with failure and edge paths.

Measured on `origin/main` before any change: `pnpm test` in `app/`: 758 files, 7559 tests passed. No "behave alike" or "phrase absent" test is planned against the old behavior.
