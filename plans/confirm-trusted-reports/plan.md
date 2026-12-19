# Plan: Ask the other team to confirm a report an organizer or app already confirmed (issue #719)

**Status:** done

Risk tier: Medium. It changes what existing screens say about a confirmed match and spans the domain rule, the match page and the mocks. Unit, component and e2e tests can exercise all of it, and the backend decides every state. No auth, schema or migration change.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: not applicable because no new control or layout is added. The e2e test runs axe on the new panel.
- frontend-design, impeccable: not applicable because the status panel, its Confirm button and the tags are reused as they are.
- vercel-react, expo, django skills: not applicable because the app is SvelteKit and the backend is only read.

## Goal

A player can report a match with no Event. When an organizer or an app then sends the same result, the report becomes `confirmed`, but it is rated only once a player on each team confirms it. The app asks the team that has not confirmed to do so.

## What the backend does (backend#647, merged in backend#664)

- Such a match has `status` `confirmed` and `viewer_state` `needs-you` for a player whose team has no confirmation. It is in `GET me/matches?show=needs-you` and in `GET me/matches/awaiting-confirmation`.
- Only a self-reported match is like this. `MatchOut` says that `event`, `club` and `sent_by_app` are all null only for a match the players reported themselves.
- `POST matches/{code}/confirm` records the confirmation. The status stays `confirmed`, and `viewer_state` becomes `confirmed`. While the match is held it is `needs-you` until the team vouches, then `on-hold`. The confirmation that completes both teams gets the match rated.
- For the team that did confirm, `viewer_state` is `confirmed` when the match is not held. Nothing changes for them.
- The fields exist in today's schema snapshot. backend#664 changed descriptions only, so the snapshot and the generated types stay as they are.

## Acceptance criteria

1. A match in `show=needs-you` with status `confirmed` appears under Needs you, tagged "Needs your confirmation" (today it says "Needs your vouch"), and opening it offers a working Confirm score button.
2. Its match page explains, in the status panel, that the match is rated once each team confirms it.
3. After the player confirms a match that is not held, the page shows the match as Confirmed with no panel, and it leaves Needs you and the bell count at once.
4. The app follows the backend's state: a confirmed match whose `viewer_state` is not `needs-you` looks as it does today. A backend older than backend#664 sends `needs-you` for a confirmed match only when it is held and waits for a vouch. If that is a self-reported match the team has not confirmed, the app now asks for the confirmation too, which the rating does need. Nothing else changes with such a backend. A confirmed Event, Club or app match held for a vouch still says "Needs your vouch" and offers no Confirm.
5. After a confirm, a vouch or a withdrawn dispute, the match page's toast doesn't say that the match counts while a self-reported match still lacks a team's confirmation, or while the match is held.
6. The "A match was recorded" notification, which the backend also sends for such a report, no longer says that the match counts without the players confirming it.
7. The mocks follow backend#664: the state, both lists, the confirm, and no rating change until both teams confirmed.

## Files that change

All under `app/`:

- `src/lib/domain/models.ts` (and `index.ts` if exports are listed there), `models.test.ts`:
  - `isSelfReported(match)`: `event`, `club` and `sentByApp` are all null.
  - `needsViewerConfirmation(match)`: the viewer played, their side has not confirmed, and the match is pending (as today), or it is confirmed, self-reported and its `viewerState` is `needs-you`. Its `Pick` gets the fields it now reads.
  - `awaitsTeams(match)`: confirmed and self-reported, with `confirmedBySide` known and not both true.
- `src/lib/features/matches/format.ts`, `format.test.ts`: `matchTag` follows the new rule without a code change. Its comment changes.
- `src/lib/features/matches/status.ts`, `status.test.ts`:
  - the `confirmed` case of `statusCopy`: when `needsViewerConfirmation`, title "Is this the right score?", actions `['confirm']`. Text when the other side confirmed: "The other team confirmed this score, and the match is rated once your team does too." Otherwise: "The match is rated once a player on each team confirms this score." Dispute stays in "Something wrong?" under Details, as on every confirmed match.
  - `heldCopy`: a held confirmed report that `needsViewerConfirmation` adds "It is also rated only once a player on each team confirms the score." after the hold's sentence, vouched or not. A held pending match keeps its text.
  - `panelIsQuiet` is false while `needsViewerConfirmation`. Its comment changes.
- `src/lib/features/matches/index.ts`: its comment on the awaiting confirmation list and on the tag covers a confirmed report too.
- `src/lib/features/matches/components/match-view.svelte` and a component test: the confirm toast says "Confirmed. The match now counts." only when the answer is confirmed, its `viewerState` is `confirmed`, it is not `awaitsTeams`, and no hold is known. Otherwise "Confirmed. Thanks for checking the score." The vouch and withdraw toasts also stop saying that a match which `awaitsTeams` counts.
- `src/lib/features/matches/trusted-report.test.ts`: the test that reproduces the defect (the wrong tag, the missing panel and Confirm), committed red before the fix. `trusted-report-held.test.ts` does the same for the held panel, which offered Confirm and did not say why.
- `src/lib/features/matches/needs-you.test.ts`, `components/match-row.svelte.test.ts`: the list and the row. The row test for a vouch had a confirmed match with no confirmation on either team, which now asks for one, so its match has both.
- `src/lib/features/notifications/copy.ts` and `src/pwa/push.test.ts`: `match_recorded` text becomes "Open it to check the score, and to see if it still needs your confirmation."
- `src/lib/mocks/player-matches.ts`: one shared rule for "awaits this team's confirmation" (pending, or confirmed with no Event, Club or app, and no confirm on the team) used by `inMyState` and `listAwaitingConfirmation`. `myMatchOut` sends no rating change for a confirmed self-reported match until both teams confirmed. Comments follow.
- `src/lib/mocks/fixtures.ts`: no change. Every confirmed seed match without an Event or an app has both confirmations.
- `src/lib/mocks/browser.ts`, `store.ts`: `window.__openMock.confirmReport(code)`, which confirms a pending report as an organizer's repeat does (status `confirmed`, `match_recorded` to its players). `confirmRepeated` in `match-workflow.ts` does it, and `event-matches.ts` uses it too, so there is one copy.
- `src/lib/mocks/my-matches.test.ts`: the mock rules.
- `e2e/matches.spec.ts`: the flow below.
- `AGENTS.md`: the line that says a confirmed match asks nothing of the player. `README.md`: the mock helper.

## Order of work

1. Mocks, test first: the state, the lists, the confirm, the rating change, then `confirmReport`.
2. Domain rules, test first.
3. Tag, panel and toasts, test first.
4. Notification text.
5. e2e, docs, the full gate.

## Risks

- `viewer_state` `needs-you` on a confirmed match can also mean a vouch. The rule needs all three of self-reported, own team not confirmed and `needs-you`. A held self-reported match that needs both gets "Needs your confirmation" first, as a held pending one does, and its panel offers Confirm and the vouch, and says what each is for.
- A confirm on a held match answers `needs-you` or `on-hold`, so the toast must not say that it counts.
- Seed matches with one team's confirmation would move to Needs you. The seed counts in e2e catch that.

Not done: the organizer's settle toast, which ignores a hold (noted on #472). Also, the team that already confirmed still sees Confirmed, because that is what the backend reports for them. No API schema refresh, because no type changes.

## Proof

- Criterion 1: `format.test.ts`, the row test, `my-matches.test.ts`, e2e.
- Criterion 2: `status.test.ts`, `trusted-report-held.test.ts`, the match page component test, e2e.
- Criterion 3: `needs-you.test.ts`, the component test, e2e.
- Criterion 4: `models.test.ts`, `format.test.ts`, `status.test.ts` (an older backend's `confirmed` state; an Event, a Club and an app match held for a vouch).
- Criterion 5: component tests for the confirm, vouch and withdraw toasts.
- Criterion 6: `push.test.ts`.
- Criterion 7: `my-matches.test.ts`.
- e2e: confirm a seeded report that waits on Tamsin with `confirmReport`, see it under Needs you with its tag, open it, read the explanation, run axe, confirm, then see Confirmed, no panel and a lower bell count.
- Live drive: the same flow in the browser against the mocks at 320px, plus a failed confirm (`failNext`), which keeps the panel and shows the reason.

Measured on `main` with a throwaway test for a self-reported `confirmed` match in `needs-you` with only the other team confirmed: the tag is "Needs your vouch", the panel copy is "This score is confirmed, and it counts in your match history." with no actions, and `panelIsQuiet` is true, so the page shows no panel.

## Decisions

- The panel says "rated", not "counts", because the match is already confirmed and in both histories. The rating is what still waits.
- `confirm` is the only action in the panel. Dispute keeps its one place for confirmed matches.
