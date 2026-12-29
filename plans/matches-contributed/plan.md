# Show players how many matches they've contributed

**Status:** done

Plan for issue #913. Risk tier: Medium. It adds one line of text beside the thanks, but it depends on two reads that can be late, fail or be for another account. Component tests in a real browser cover both views.

Domain skills: context7 is not applicable, because no new library API is used. Impeccable and frontend-design are not applicable, because it is one line of text in parts that exist. Backend skills are not applicable, because nothing in the backend changes.

## Goal

A player who has just sent a match sees that their matches are part of something bigger: "Not counting this one, you've played in 12 of the 3,430+ matches improving OPEN." It shows by itself once OPEN has 1,000 matches. Until then nothing changes for players.

## Acceptance criteria

1. Standard view: after a match is sent, the toast says "Match submitted. Thanks for helping build OPEN." as today, with the line as its description.
2. Simple view: the "Match sent" page says the line right after the thanks, in the same paragraph, so it is part of the h1's accessible description.
3. The line shows only when `matches_total.count` from `GET status/network` is 1,000 or more and the player has at least one match that counts.
4. The total is printed as sent, with a thousands separator and a plus ("3,430+"), never without the plus.
5. The player's number is `matches_played` of `singles` plus `doubles` from `GET players/{code}/stats`, for their own code. No other key is added, because the category stats are already in doubles.
6. Nothing waits for the numbers. If they are not here when the match was sent, or a read failed, the thanks shows alone, and the line never appears later. No error shows.
7. Below 1,000, or with no total, the player's stats are not asked for.
8. A number read for one player never shows for another.
9. No goal, streak, badge or comparison with a named player. No text says that the match just sent counts.
10. The line does not show for a match saved on the device, a refused match, "it's the same match", a correction, a confirmation, a settle or an organizer's match.
11. At 320 x 568 with 200% text, the toast with the line keeps its text inside its shape and on the screen, and the Simple page doesn't scroll sideways. The toast with the line stays for 10 seconds.
12. Nothing is kept in the browser's storage.

## Files that change

- `app/src/lib/features/record-match/contribution.ts` (new). `index.ts` exports only `readContribution` and `contributionToast`, which other folders use:
  - `CONTRIBUTION_MINIMUM = 1000`.
  - `contributionLine(own: number, total: number | null): string | null`, the rule and the words in one place.
  - `contributionToast(line)`: the toast's options, with the line as the description for 10 seconds, in `text-sm! leading-tight!`. The record page and the narrow test share it, so the test can't drift from the page.
  - `readContribution(code, { api })`: reads the total first, then, only at the minimum or above, the stats. It resolves to the line or null, and never rejects.
- `app/src/routes/record/+page.svelte`: starts the read once when the page has the player's code (`myCode.code`), keeps the line with the code it was read for, drops it when the code changes, and uses it in `recorded` as the toast's description, whose size this toast sets for itself (`contributionToast`). It hands Simple view the same line, so there is one read for both views.
- `app/src/lib/features/simple-view/simple-record.svelte`: takes the line as an optional prop and fixes its value when the match ends as `sent`, so it never changes on the page.
- `app/src/lib/mocks/`: a handler for `GET status/network`. Its total comes from the mock state, null at first as in production, so `window.__openMock.edit` can set it.
- Tests, below. Docs: the paragraph about the thanks in `app/AGENTS.md`.

Not changed: `SimpleDone`, `ui/sonner/sonner.svelte`, `withThanks`, the root layout, the offline queue, the backend, openpb.org and the Privacy Policy (no new storage name, third party or personal data).

## Order of work

- [x] `contribution.ts` and its tests.
- [x] The mock handler and its test.
- [x] The standard toast.
- [x] Simple view.
- [x] The narrow layout tests and the e2e test.
- [x] Docs.

## Risks

- **A long toast at large text.** This is the riskiest step. Measure it first at 320 x 568 and 200%. If it doesn't fit, stop and ask: don't shorten the words alone.
- **The player's own match looks missed.** "Not counting this one" says why the number did not go up. It promises nothing about this match.
- **An extra request on each visit to Record.** One small public read, which the browser may keep for five minutes. The second read starts only from 1,000 matches.
- **A read for another account.** The line is kept with its code, and the stats are asked for by code, so an answer is always about that player.
- **Stubs that don't expect the new reads.** The record page's tests need a stand-in for the read. A test must never reach a real address.

## Decisions

- **The threshold needs no switch.** The total the backend sends decides. Today it is null.
- **"You've played in", not "you've contributed".** The number holds matches that others recorded, too.
- **The stats, not `GET me/insights/summary`.** Both use the backend's `Match.objects.counted()`, the same rule as the total, but the stats have both formats in one answer. Singles and doubles can't overlap, so adding them is a plain count and no rating.
- **The numbers are read while the player fills in the form.** So the thanks never waits, and the toast never changes after a screen reader has started on it.
- **Matches that waited offline get the thanks without the line.** That toast comes from the root layout, on any page, for one or more matches, and would need reads of its own at a moment when the connection has just come back. The Simple page for a match kept on the device leaves it out too.
- **The line in the toast is smaller than the thanks.** Measured at 320 x 568 with 200% text: at the title's size (16px at normal text) the toast is 590px tall and its top 102px run off the screen. At 14px with tight lines (`text-sm leading-tight`) it is 451px and fits. The user chose the smaller line on 2026-12-28, over other words or no line. It is set on this toast only, so no other toast changes, and Simple view keeps its large text.
- **The total is as sent, to the nearest 10 below.** Rounding it again to 3,400 would be a number of ours.

## Proof

Run heavy suites split: `pnpm test --project <node project>` and the browser project apart, or with `--shard`, at the same time but no more than two at once.

- `record-match/contribution.test.ts`: 999 cannot be sent, so 990 (no line), 1,000 (line), null, no matches that count, singles only, doubles only, both with category stats, a failed total, a failed stats read, a 404, and no stats request below 1,000. 3, 4, 5, 6, 7.
- `routes/record/page-contribution.svelte.test.ts`: with the line, without it, a read still out when the match is sent (and the toast unchanged after it lands), another player's code, a saved match and the same match. 1, 6, 8, 10.
- `simple-view/simple-record-contribution.svelte.test.ts`: the paragraph, the h1's description, a line that lands after the ending, and a match kept on the device. 2, 6, 10.
- `routes/toaster-thanks.svelte.test.ts` and `simple-record-thanks-narrow.svelte.test.ts`: the longest line, with "1,234 of the 1,234,560+", at 320 x 568 with 200% text. 11.
- `mocks/network-status.test.ts`: null at first, and the edited total.
- `e2e/record.spec.ts`: one test with an edited total, and the tests of today unchanged, which prove that nothing shows below the minimum. 1, 3.
- Every existing test of the thanks passes with its assertions unchanged. 6, 10.
- Live drive with `PUBLIC_API_MOCK=all`: both views, both themes, below and above the minimum, a slow and a failed read, at 390px and at 320px with 200% text.

Measured on `main`: `grep -rniE "not counting this|improving OPEN" app/src app/e2e app/e2e-pwa site/public` finds nothing.
Measured on production, 2026-12-28: `GET status/network` sends `matches_total: { count: null, below_threshold: true }`.
