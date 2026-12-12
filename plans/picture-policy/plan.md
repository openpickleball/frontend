# Say profile pictures are on in the Privacy Policy

Status: in progress

Issue: frontend#595. Branch `issue-595-picture-policy`.

Risk: medium. It changes a legal text that is live. The steward signs off on the wording by merging the PR.

## Goal

The Privacy Policy says profile pictures are not turned on. Production has them on: the live setting `PROFILE_PICTURES_ENABLED` was `"true"` on 2026-12-12, the same as the backend's `.do/production.yaml`. The project owner chose to keep them on and correct the policy.

## What changes

- `site/public/privacy/index.html`: Version 16, with the date it is written as the effective date. Every line that says pictures are off, or "once profile pictures are turned on", describes them in the present tense: the Profile pictures section, the notices list, who sees your data, what is deleted with an account, and what a data copy holds.
- Each sentence is checked against the backend: ADR 0107, `docs/privacy/personal-data-inventory.md` and the code. A sentence that was right about the plan and is wrong about what was built is corrected, not only its tense.
- Anything about pictures that the code does and the policy should say but doesn't is added in one short sentence. Anything the backend leaves undecided is left out and reported.
- `app/AGENTS.md`: the line that says the backend keeps pictures off for now.
- The Terms do not mention pictures and do not change. If the policy now needs the Terms to say something, report it instead of writing it.

## Acceptance criteria

1. No text on the site or in `app/AGENTS.md` says pictures are off, planned or coming.
2. Every sentence about pictures is true of the backend's `main`, with a source for each recorded under Proof.
3. The policy agrees with itself: the Profile pictures section, the notices, who sees what, partners, deletion and the data copy.
4. The version is 16 and the date is current. No other section changes.
5. The page has no overflow at 320px and reads in both themes.

## Not in this PR

- Recording the new decision on the abuse imagery condition (openpickleball/backend#169). Only the project owner can make it.
- The backend's default policy versions, and the developer site's privacy page.

## Proof

Filled in by the work.

## Decisions

- 2026-12-12: the project owner chose to keep profile pictures on in production and correct the policy, over turning them off.
