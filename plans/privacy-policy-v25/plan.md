# Plan: Privacy Policy version 25 and Terms version 8 (issue #778, Part 2)

**Status:** done

Risk tier: Medium. Static text only, but both pages make legal promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging.

Domain skills: humanizer, invoke on the new text. chrome-devtools-mcp, invoke for the live drive. impeccable and frontend-design, not applicable because no layout, token or pattern changes. Authentication, API, data, payments and email skills, not applicable because no code changes.

## Goal

The Privacy Policy and the Terms say what the pilot notice says in public: one reset before the pilot opens, no legal entity, no legal review, and control that passes to the board. Part 1 (#780) did the home page and the signup screen.

## Why versions 25 and 8

On 2026-12-20 openpb.org showed Privacy Policy version 24 and Terms version 7. Backend `main` still asks players to accept 22 and 6 (`config/settings.py`), so it can go straight to 25 and 8, and players accept once (openpickleball/backend#690).

## Acceptance criteria

1. Both pages say that OPEN is not a company or a registered nonprofit, and that the interim steward controls the accounts where the data is kept.
2. Both say that volunteers wrote them and that no lawyer has reviewed them.
3. Both say that when the board is seated, control of OPEN's services and accounts, and the data in them, passes to the board or a legal entity it controls, with a link to `GOVERNANCE.md`.
4. Both say that everything recorded before one reset, which comes before the pilot opens, is erased, accounts included, with a link to the pilot notice. Every line that calls the Ledger permanent, or says match results stay after a player leaves, agrees with that.
5. The Privacy Policy shows version 25 and the Terms version 8, each with the date of the pull request.
6. `site/AGENTS.md` says to change the reset wording on both pages when the reset is done, which is before the pilot opens. `plans/legal-pages/plan.md` records both versions.
7. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present. New links to GitHub open in a new tab, with the hidden "(opens in a new tab)".

## What is true today

Checked on 2026-12-20.

- `PILOT.md` and `GOVERNANCE.md` ("Current status: founding phase") on `openpickleball/.github` main say all of it: who holds the data, who wrote the policies, the reset, and what passes to the board.
- The reset is openpickleball/backend#711. It recreates the database, and clears the cache, queued tasks and stored pictures. It is finished before the opening date is posted.
- Copies outside the database age out as the policy already says: backups within 30 days, server logs and error reports after 30 days, Resend's copies of email within 30 days.
- The reset doesn't cover the forms. Tally holds those answers, and backend#711 doesn't list them.

## The text

"GOVERNANCE" below links `https://github.com/openpickleball/.github/blob/main/GOVERNANCE.md#current-status-founding-phase`, and "PILOT" links `https://github.com/openpickleball/.github/blob/main/PILOT.md`.

### Privacy Policy

Version line: "Version 25 · Effective December 20, 2026".

The short version, a new last item: "We will reset OPEN once before its pilot opens. The reset erases all accounts and matches. See [One reset before the pilot opens](#pilot-reset)."

Who we are, three new paragraphs after the first:

> OPEN is not a company or a registered nonprofit, so no organization stands behind it yet. The interim steward controls the hosting and other service accounts where your data is kept. "Services we use" below names the companies that handle data for us.
>
> When the board is seated, control of OPEN's services, the accounts they run on, and the data in them passes to the board or a legal entity it controls. [OPEN's governance rules](GOVERNANCE) say more.
>
> Volunteers wrote this policy. No lawyer has reviewed it.

How long we keep it, a new `h3` with `id="pilot-reset"`, "One reset before the pilot opens", after the list and before Deleting your account:

> OPEN plans a small pilot with a few leagues and apps. Before it opens, we will reset OPEN once. The reset erases everything recorded before it: all accounts, player profiles, matches, ratings, organizers, clubs and events, and the records of changes to them. To keep using OPEN after the reset, you will need to sign up again.
>
> The reset also erases what the rest of this policy says we keep, such as the Ledger, OPEN's record of matches. From the day the pilot opens, matches in the Ledger are permanent. [The pilot notice](PILOT) explains the pilot and says where we will post the opening date.
>
> If you want to keep your data, [get a copy](#data-copy) now. The reset will be finished before we post the opening date. Copies in our backups and in sent email age out within 30 days after the reset, and server logs and error reports from before it do too. The reset doesn't cover what you sent through a form run by Tally.

The "Getting a copy of your data" heading gets `id="data-copy"`.

Deleting your account, What stays: "the Ledger, OPEN's permanent record of matches, as it is." → "the Ledger, OPEN's record of matches, as it is." After the next sentence ("That means matches, who played, ... and ratings with their history."), a new one: "The Ledger is permanent from the day the pilot opens (see "One reset before the pilot opens" above)." It goes there so that "That means" still explains what stays.

### Terms of Service

Version line: "Version 8 · Effective December 20, 2026".

What OPEN is, three new paragraphs after the first:

> OPEN is not a company or a registered nonprofit, so no organization stands behind it yet. The interim steward controls the hosting and other service accounts where OPEN's data is kept.
>
> When the board is seated, control of OPEN's services, the accounts they run on, and the data in them passes to the board or a legal entity it controls. [OPEN's governance rules](GOVERNANCE) say more.
>
> Volunteers wrote these terms. No lawyer has reviewed them.

A new `h2` with `id="pilot-reset"`, "One reset before the pilot opens", between Your account and Matches:

> OPEN plans a small pilot with a few leagues and apps. Before it opens, we will reset OPEN once. The reset erases everything recorded before it, including all accounts, matches and ratings. To keep using OPEN after the reset, you will need to sign up again.
>
> From the day the pilot opens, matches in the Ledger, OPEN's record of matches, are permanent. [The pilot notice](PILOT) explains the pilot, and the [Privacy Policy](/privacy/#pilot-reset) says more about the reset.

Your information, a new last sentence: "The one exception is the [reset before the pilot opens](#pilot-reset)."

Ending your use, after "The Privacy Policy explains what stays.": "The [reset before the pilot opens](#pilot-reset) erases that too."

## Files that change

- `site/public/privacy/index.html`, `site/public/terms/index.html`: the text above.
- `site/AGENTS.md`: the sentence "When the pilot opens, change every line on the home page and on the app's signup screen 1 ..." is followed by one that says to change the reset wording on both legal pages earlier, when the reset is done, with a new version of each.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 25 and Terms Version 8" line after version 24.
- `plans/privacy-policy-v25/plan.md`: this plan.

## Order of work

1. Both pages, in one commit.
2. The docs, in one commit, with this plan's status set to done.

## Risks

- A false public promise is the main one, so each line is checked against `PILOT.md`, `GOVERNANCE.md` and the sources above.
- Players could be asked to accept versions they can't read. Merging doesn't publish the site. By the owner's decision, this merges only after the backend release that asks for 25 and 8 is in production, so `open-sites` has to be deployed right after the merge.
- The effective date follows the day the text goes live. The reviewer updates it if that is later than 2026-12-20.
- Both pages promise an email before a change that matters to a player takes effect, and nothing sends one. As of 2026-12-12 OPEN had no real players. The steward confirms that at sign-off, or emails the players first.
- A player who signs up after the reset would read that their account will be erased. So the reset wording changes when the reset is done, not at the opening. Issue #778 says once the pilot opens, which is later.
- Not done: no change to the rest of the policies, no promise about who owns the forms' answers after the handover, and no governing law clause (still waiting for a legal entity).

## Proof

- Criteria 1 to 5: `git diff origin/main -- site/public` against The text, and each statement against `PILOT.md` and `GOVERNANCE.md`.
- Criterion 4: every line that matches `grep -nE "permanent|Ledger|for good"` on both pages agrees with the reset.
- Criterion 7: `grep -nP '\x{2014}'` on the added lines finds nothing.
- `pnpm build` in `site/` passes.
- Live drive: serve `site/public/`, open both pages at 320 and 1280 wide, in black and ivory, and with reduced motion. Nothing overflows, every new in-page link lands on its heading, and both GitHub links answer 200 and open in a new tab.

Measured on `origin/main` at 6e18a163: `grep -nE "company|nonprofit|lawyer|pilot|erase|permanent"` on the two pages finds no mention of the pilot, the reset, a legal entity or legal review, and "permanent" once, in What stays.
