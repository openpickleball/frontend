# Plan: Keep "Report this club" open when the club is read again (issue #1017)

Risk tier: Medium. The change is one line of logic and component tests can fully exercise it, but it alters existing behavior and touches answers that are still out.

Domain skills:

- superpowers:test-driven-development: invoke.
- impeccable, frontend-design: not applicable because nothing visible is designed or restyled.
- context7 (Svelte docs): not applicable because `$derived` and `$effect.pre` are already used in this file.
- django, django-allauth, brevo, expo, claude-api: not applicable because the change is in the Svelte app only.

## Problem

`ReportSection` closes its dialog and drops the answer that is out in an `$effect.pre` that reads `about`. `ReportClub` passes `about={club.club}`, so the effect depends on the whole club object. After Set as home club, Remove as home club, a join or a leave, `ClubView` reads the club again and has a new object. The effect then runs although the code is the same.

The match page passes `match.code` from a match object that a new read also replaces, so "Report this organizer" goes through the same code.

## Acceptance criteria

1. With "Report this club" open and a reason picked, a new read of the same club leaves the dialog open, the reason picked and focus inside the dialog.
2. A report that is out while the same club is read again still ends as usual: a 201 closes the dialog, shows the thanks and changes the section's text, and a failure shows its error in the dialog.
3. Criteria 1 and 2 hold for any new read of the same club. Home club, join and leave all use the same read.
4. Another club, or another match, still closes the dialog and drops the old answer.
5. "Report this organizer" behaves as before for another match, and its existing tests pass unchanged. A new read of the same match leaves its dialog open too.

## Files that change

- `app/src/lib/features/organizer-reports/components/report-section.svelte`: a `$derived` of `about`, which the effect reads instead of the prop. A derived value passes on a change only when the string differs. A comment says why.
- `app/src/lib/features/clubs/components/club-page-report-reread.svelte.test.ts`: new, for criteria 1 to 4.
- `app/src/lib/features/matches/components/match-view-report-reread.svelte.test.ts`: new, for criterion 5.
- `app/AGENTS.md`: one sentence in the item on a club's page.
- `plans/club-page/plan.md`: no change. It links a file only from the step that the file plans, and this is a fix after its step.

## Order of work

1. Write both test files and see them fail for the expected reason. Commit them red and freeze them.
2. Add the `$derived` and use it in the effect. See the tests pass.
3. Run the full gate, then the live drive.
4. Docs.

## Risks

- The effect could stop running for another club or match. The tests for criterion 4 and `report-organizer-stale-answer` and `report-organizer-late-answer` cover it.
- A club that a new read finds taken down still loses its report section, because the page takes the section away. That is right and stays.
- Riskiest step: the tests. A test must wait until the new read has landed before it checks that the dialog is open, or it passes without the fix.

Not done on purpose: no change to `ClubView`, which rightly replaces the club, and no `{#key}` in the callers, which would put the same rule in two places.

## Proof

- Criteria 1 to 3: `club-page-report-reread`, on the whole `ClubPage`, with the home club's answer held until the dialog is open and a reason is picked. One case each for the open dialog, a 201 and a failure. A case that gives `ReportClub` a new object with the same code and another `is_member` stands for a join and a leave.
- Criterion 4: the same file, with another club's code. For a match, the two existing tests named above.
- Criterion 5: `match-view-report-reread`, which puts a new copy of the same match in `matchCache` while the dialog is open.
- Live drive, with the mocks and the home club's answer delayed by 2.5 seconds, in the standard and the Simple layout: the issue's steps leave the dialog open with its reason. Then a report sent before the new read lands gets its thanks. Then a move to another club shows no dialog.

The case for a join and a leave was corrected after it was frozen. The user approved that on 2026-12-30. Its matcher, `toHaveTextContent`, compared the dialog's whole text with the club's name, so the case could never pass, with or without the fix. It is `toMatchTextContent` now. On `main` at 12b1e774 the corrected file has 4 cases that fail and 2 that pass, and this case fails because the dialog closed: expected `data-state="open"`, received `data-state="closed"`.

Measured on `main` at 12b1e774 with a throwaway test, `pnpm exec vitest run src/lib/features/clubs/components/zz-probe.svelte.test.ts`, removed after:

| Case | `main` | With the `$derived` |
| --- | --- | --- |
| Home club read again, dialog and reason stay | fails, no dialog | passes |
| Report out, then a 201: thanks | fails, no toast | passes |
| Report out, then no connection: error | fails, no alert | passes |
| Same code in a new object, dialog stays | fails, no dialog | passes |
| Another club closes the dialog | passes | passes |

The match page has the same problem. Without the `$derived`, both cases in `match-view-report-reread` fail: the dialog goes when a new copy of the match lands, and a report that is out ends with no toast. With it, both pass.
