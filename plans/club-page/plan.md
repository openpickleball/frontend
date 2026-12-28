# Club page

**Status:** planned

## Goal

Any signed-in player can open a club's page at `/clubs/{code}`, join the club and share it (frontend#993).

## The pull request that adds this plan

Risk tier: Low. It adds one document and changes no code. Domain skills: none apply. The humanizer skill is not needed, because `AGENTS.md` has the writing rules.

- It writes this file against frontend#993 and backend#884 to #888 as they stand on December 27, 2026, and against the code on `main`.
- It breaks the work into pull requests, each with its backend needs, order, states, privacy rules, Simple view, accessibility and tests.
- It records what is decided and lists the open questions, each with options and a recommendation, and says what changes with each answer.
- Gaps found in a backend issue become a comment there.
- Proof: every claim about the code or a backend issue is checked against it, every item of frontend#993 has a place here, `git diff` touches only this file, and CI passes.
