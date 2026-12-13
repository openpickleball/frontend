# Use the API's answer for disputes, and name the app that sent a match

Status: done

Issues: frontend#626 and frontend#548, in one PR because both read new `MatchOut` fields on the same screens. Branch `issue-626-dispute-answers`.

Risk: high. It changes existing behavior on the match page across many files, and follows a new version of the API contract. The backend still decides every dispute and withdrawal (hard rule 6).

Needs a backend release: `v0.1.3` sends none of `can_dispute`, `can_withdraw_dispute` and `sent_by_app`. Release the backend before the app. An app ahead of its backend offers no Dispute and no Withdraw, and nothing crashes.

## Goal

The app offers Dispute and Withdraw my dispute only when the API says the player can do it. A match that an app sent with no Event says which app sent it.

## What the backend says

Read from the backend's `main` (`apps/matches/schemas.py`, `apps/matches/workflow.py`).

- `can_dispute`: the viewer played, the match is not voided, and the viewer has no dispute row on it, withdrawn and settled ones included. It can be true on a match another player disputes.
- `can_withdraw_dispute`: the match is disputed, and the viewer's own dispute is open in the current disputed period. A period starts each time the match becomes disputed, and a dispute from an earlier period is settled.
- `sent_by_app`: `{ name }` for a match with no Event that an app sent, otherwise null. `name` is text the app's owner chose, and can be empty.
- A player can't correct a match an app sent: `correct_match` answers 404 (`can_correct_as_player`), as for an Event or a Club.

## Acceptance criteria

1. A player who disputed a match, withdrew and then confirmed it is offered neither Dispute nor Withdraw my dispute, on a pending and on a confirmed match.
2. A player whose dispute the organizer settled, on a match another player has disputed since, is offered neither, and no text says their dispute is open. That holds on a held match too.
3. A player with an open dispute sees that they disputed the match, and can withdraw it.
4. Dispute shows only where the app offers it today (a pending match that waits on the player's team, and a confirmed match), and there only when `can_dispute` is true. Advice to dispute, on the correction page, follows the same rule.
5. The messages for a refused or repeated action stay. A dispute that changed nothing still says the player used their one dispute.
6. A fresh read that changes either answer counts as a change of the match ("This match changed").
7. `void_dispute` is not read (frontend#603).
8. A match with `sent_by_app` shows "Sent by" and the app's name, in Details on the match page and in every match row that shows an Event's name today. With an empty or blank name it says "Sent by an app". It never says "organized by".
9. The name is plain text. A long one is cut short and never makes a 320px page scroll sideways.
10. An Event match, and a match a player recorded, look as they do today.
11. A match an app sent offers no Correct the score, promises no correction after a dispute, and its correction page says why.
12. The mocks answer all three fields by the backend's rules.

## Files that change

All under `app/`.

- `src/lib/api/schema/open.json`, `src/lib/api/generated/open.d.ts`: synced from the backend's `main` with `pnpm api:pull` and `pnpm api:gen`, never by hand. It also brings partner webhook operations and a `format` filter on `list_my_matches`. This change uses neither.
- `src/lib/domain/models.ts`, `mappers.ts`: `Match` gets `canDispute`, `canWithdrawDispute` and `sentByApp: { name: string } | null`. Missing fields read as false, false and null, as `win_by` is handled for an older backend. Tests: `mappers.test.ts`, `mappers-older-backend.test.ts`, `win-by-cap.test.ts`.
- `src/lib/features/matches/status.ts`: the rules below. Test: `status.test.ts`.
- `src/lib/features/matches/components/match-view.svelte`: a dispute went through when the answer's `canWithdrawDispute` is true. `changed()` compares both answers, and so does the read after a refused action (`refresh()`), because a refused withdrawal can leave the match disputed with only the answer changed.
- `src/lib/features/matches/components/correct-view.svelte`: the reason for a match an app sent, and dispute advice only when Dispute is offered.
- `src/lib/features/matches/components/match-extras.svelte`, `match-row.svelte`, `player-match-row.svelte`, `match-details.svelte`, and one helper in `format.ts` for the name to show. `match-list.svelte`: its rows may be narrower than their text, or a long name on one line widens the page.
- `src/lib/features/matches/testing.ts`, `src/lib/features/organizer/event-match-testing.ts` and other tests that build a `Match`.
- `src/lib/mocks/store.ts`, `fixtures.ts` and their tests.
- `e2e/matches.spec.ts`.
- Comments that describe the old rule (`features/matches/index.ts`, `status.ts`, `models.ts`, `cache.svelte.ts`), `app/AGENTS.md`, and `plans/dispute-confirmed-match/plan.md` where it says `MatchOut` can't tell a direct match apart.

## Design

### Disputes

- `canDisputeConfirmed`: confirmed and `canDispute`.
- The pending panel offers Dispute next to Confirm only with `canDispute`. The line "You withdrew your dispute, so you can't dispute this match again." stays for a latest decision of `withdraw`.
- A disputed match: with `canWithdrawDispute`, "You disputed this match" and Withdraw my dispute. Otherwise no button, and the withdrawn line for a latest decision of `withdraw`, else "A player disputed this match". `heldCopy` picks its sentence the same way. Share one helper, so the two can't differ.
- On a disputed match the app offers no new place to dispute, though `can_dispute` can be true there. The issue asks to narrow what is offered, not to add a control.

### The sending app

- Details: one row, label "Sent by", value the name or "An app", in the cell style of Event, and cut short after a few lines (`line-clamp`).
- Rows: "Sent by {name}" where the Event's name goes, on one line with `truncate`, without the map pin, which marks a place.
- The organizer's own list shows Event matches only, so it shows no app.
- `playersMayCorrect` is false with `sentByApp`. The correction page gets its own note next to `CORRECT_CLUB_NOTE`, with the same dispute advice. A confirmed match an app sent keeps the reason that it is confirmed, as an Event match does, with no promise of a correction after a dispute.

### Mocks

- `MockMatch` remembers where the current disputed period starts in `decisions`. It is set when a dispute makes the match disputed and removed when the match leaves that status. One helper gives the players with an open dispute, and `matchOut` and `withdrawDispute` both use it. Fixtures without it count every dispute not withdrawn, as today.
- `MockMatch` gets an optional `sentByApp`. `correctMatch` answers 404 for such a match. Give one older confirmed fixture match, which no test names, a made-up app. Keep the number of matches.

## Order of work

1. Sync the schema, and make the mocks, mapper and test builders compile.
2. Mocks: the disputed period and both answers, tests first.
3. Disputes: a red test for each of the two cases in the issue, then the rules.
4. The sending app (frontend#548) in its own commits, tests first.
5. e2e tests, comments and docs.

## Risks

- A test builder that leaves both answers false hides buttons that old tests expect. `viewerMatch` should work them out from its decision and status by default, with overrides, and production code must not get that logic.
- The mocks could agree with the app and not with the backend. Follow the backend's two functions, not the app's old rule.
- The sync can bring a new enum value or required field that other code handles exhaustively. `pnpm check` shows it. At planning time only the two new fields broke the type check.
- A backend older than the fields: `sent_by_app` is undefined there, and reading its name directly would break every match page.

## Not in this change

- Disputing an organizer's void (frontend#603).
- The openpb.org copy part of frontend#548, which has its own issue, frontend#639, since a merge under `site/` goes live at once.
- The `format` filter and partner webhooks from the sync.

## Proof

- 1, 2, 3: `dispute-answers.test.ts` (the two cases from the issue, written red first), `status.test.ts`, `match-view` component tests, `mocks/fixtures.test.ts` for both sequences played through the mock's own actions, and an e2e test of dispute, withdraw, confirm, reload.
- 4, 11: `status.test.ts`, `correct-view.svelte.test.ts`.
- 5, 6: `match-view-dispute-answer.svelte.test.ts` and `match-view.svelte.test.ts`.
- 8, 9, 10: `match-row`, `player-match-row` and match details component tests, with an empty and a blank name. A very long name is in the last two, and in an e2e test at 320px for the row on Matches.
- 12: `mocks/fixtures.test.ts`, `mappers.test.ts`, `mappers-older-backend.test.ts`.
- By hand, with mocks on: both dispute cases, an open dispute and its withdrawal, a refused withdrawal, a match an app sent and an Event match, at 320px and from `lg`, in both themes and with a keyboard.
- Measured on `main` at 60e8288d: 5830 unit tests pass. In both cases from the issue the old code offers the action, because it reads only `viewerDecision` (`canDisputeConfirmed`, `statusCopy`). The red tests record it.

## Decisions

- Missing answers read as false. Keeping the old rule as a fallback would keep the bug and a second copy of a backend rule.
- Correct the score is hidden for a match an app sent. The app could not tell one apart before, and the API always refuses that correction.
