# Show a deleted player as "Deleted player" (issue #711)

**Status:** done

Risk tier: Medium. It changes text the app already shows and the mapper every match goes through, across many files. No API, storage or permission changes.

## Goal

The app and openpb.org called a player with a closed account "Private player". No player can hide their name, so that read like a setting that doesn't exist. The backend (openpickleball/backend#683, ADR 0139, in v0.2.0) now sends one of two names with a null `code`:

- "Deleted player": the account was deleted.
- "Inactive player": the account is turned off but not deleted.

The app shows the name the API sends.

## Acceptance criteria

1. `toPlayer` keeps `display_name` as sent when `code` is null. The null code, never the name, tells that a player is hidden. `PRIVATE_PLAYER_NAME` is gone from `domain/`.
2. Match rows, the scoreboard, partner records and the profile's match feed show "Deleted player" or "Inactive player", as sent, with no link.
3. The delete account dialog says 'you show as "Deleted player"'.
4. The mocks send "Deleted player" for a player whose account was deleted and "Inactive player" for one whose account is only inactive. The merged partner item is "Deleted player" when every merged partner's account was deleted, else "Inactive player".
5. The notes on the correction pages don't say "private player" or "private account" either. That reads like the same setting.
   - `event-match-copy.ts`: "This match has a deleted or inactive player, so the app can't fill in their place." The rest stays.
   - `settle.ts` (two notes) and `correct-view.svelte`: "A player in this match has a deleted or inactive account, so the app can't name them in a correction." The rest stays.
6. The home page says: 'Your matches stay, shown as "Deleted player", so your past opponents' ratings stay right.'
7. No "private player" or "private account" in any case is left in `app/` or in `site/public/`. `pnpm api:gen` gives no diff.

## Files that change

- `app/src/lib/domain/mappers.ts`, `models.ts`: the mapper and its comments. Say in the header that the backend decides the name and hides the real one.
- `app/src/lib/mocks/player-matches.ts`: `DELETED_PLAYER_NAME`, `INACTIVE_PLAYER_NAME` and one helper that picks the name for a hidden player, used by `matchOut` and by `handlers/player-stats.ts`. In the mocks, a deletion sets the player's `accountEmail` to null, so that is the sign of a deleted account. A code with no player in the store gets "Inactive player", the neutral name.
- `app/src/lib/mocks/accounts.ts`, `fixtures.ts`: comments. Saul's account is inactive, not deleted.
- Copy: `delete-account-dialog.svelte`, `event-match-copy.ts`, `settle.ts`, `correct-view.svelte`. Rename `PRIVATE_PLAYER_NOTE` to `HIDDEN_PLAYER_NOTE` and `VOID_PRIVATE_PLAYER_NOTE` to `VOID_HIDDEN_PLAYER_NOTE`, with their imports.
- Comments in `features/matches/` (`format.ts`, `status.ts`, `scoreboard.svelte`), `features/players/` (`index.ts`, `types.ts`, `player-row.svelte`, `partner-records.svelte`) and `features/record-match/` (`draft.ts`, `index.ts`). Say "hidden player" for either kind.
- Tests that assert the old text. The helper `privatePlayer` in `features/matches/testing.ts` becomes `deletedPlayer`.
- `app/e2e/players.spec.ts`: five checks allowed "private player" through a lookahead. They become plain `private`, which is stricter. `app/e2e/matches.spec.ts`: comments and a test title.
- `app/AGENTS.md`: the two lines that name the private player.
- `site/public/privacy/index.html`, `site/public/terms/index.html`: both names, with a new version of each and an entry in `plans/legal-pages/plan.md`.
- `site/public/index.html`, and the same line in `plans/expanded-home-page/plan.md`. Older plans stay as they were written.

The API snapshot and the generated types already have the backend's new descriptions (c7be72a2), so they don't change.

## Order of work

1. Tests first for the mapper (both names kept, code null) and the mocks (an inactive account, a deleted account, and partner items with only deleted, only inactive and both). See them fail.
2. The mapper and the mocks.
3. Copy, with the tests that assert it, then names and comments.
4. `AGENTS.md`, the home page line and its plan.

## Risks

- The mapper no longer guards against a real name arriving with a null code. The backend decides who is hidden and has tests for it (hard rule 6). A fixed name in the app would be wrong for one of the two kinds.
- A pattern that looks for "Private player" in a test could pass without checking anything. Each changed assertion must name the new text.
- #778 edits other lines of the home page.

## Proof

- Criterion 1: `mappers.test.ts`. Criterion 2: the component tests of the match row, scoreboard, player row and partner records, and a live look at 320px and desktop. Criterion 3: the dialog's test. Criterion 4: `player-stats.test.ts`, `delete-account.test.ts`, `integration.test.ts`. Criterion 5: the correction pages' tests. Criterion 7: a search, and `pnpm api:gen`.
- A live drive on the mocks: sign in, see "Inactive player" in a match row, on a match page and in Partners. Read the delete dialog. Read the home page line in both themes.

## Decisions

- 2026-12-18 (issue #711): two names, and the app shows the one it gets.
- The Privacy Policy and the Terms said "Private player" too. The wording was first meant for #779, so players would accept one new policy version, but that merged first as version 23. It is here instead, as policy version 24 and Terms version 7. The backend's `PRIVACY_POLICY_VERSION` moves to 24 and `TERMS_OF_SERVICE_VERSION` to 7 once the text is live (openpickleball/backend#690).
- The order at release: merge, deploy openpb.org, then release the app the same day.
