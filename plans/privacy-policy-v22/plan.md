# Plan: Privacy Policy version 22 (issue #771)

**Status:** done

Static text only, but the page makes legal promises to players. The steward signs off on the wording before merging.

## Goal

The section "Improving the rating engine" lists the scoring type and no longer promises more about deleted players than the method gives.

## Why version 22

Version 21 is live: on 2026-12-19 `https://openpb.org/privacy/` showed "Version 21 · Effective December 19, 2026". The backend still asks for 20, so it can go straight to 22 and players accept once (backend#690).

## What is true today

Checked on 2026-12-19.

- A match records its scoring type, `side_out` or `rally`, and the engine rates the two differently. The project owner decided to add it to the policy before any copy holds it (backend#485). The export itself is backend#704, not merged. No copy has been made.
- In that export a deleted player gets a new random code in every match. In a test with made-up data, one could still be followed through 20 of 25 matches by way of a regular partner. The project owner asked to remove "nobody can follow them".

## The text

"→" separates old from new.

Version line: "Version 21 · Effective December 19, 2026" → "Version 22 · Effective December 19, 2026"

Improving the rating engine, What it will hold: "the scores, the format (singles or doubles)," → "the scores, how the match was scored (side-out or rally scoring), the format (singles or doubles),"

Improving the rating engine, Deleted accounts: "A deleted player gets a new random code in every match, so nobody can follow them from one match to the next." → "A deleted player gets a new random code in every match."

## Files that change

- `site/public/privacy/index.html`: the text above.
- `plans/legal-pages/plan.md`: a "Privacy Policy Version 22" line after Version 21.
- `plans/privacy-policy-v22/plan.md`: this plan.

## Risks

- Players asked to accept a version they can't read. The backend must ask for 22 only once the text is live on openpb.org, which needs a deploy of the sites app after the merge.

## Proof

- `git diff origin/main -- site/public/privacy/index.html` against The text.
- `grep -nE "Version 21|nobody can follow" site/public/privacy/index.html` finds nothing. On the default branch it finds both.
- `pnpm build` in `site/` passes, and `grep -nP '\x{2014}'` on the changed files finds nothing.
- Serve `site/public/`, open `/privacy/` at 320 and 1280 wide in both themes, and check that nothing overflows.
