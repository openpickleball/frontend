# Plan: Privacy Policy version 30 (issue #778)

**Status:** done

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging.

## Goal

Cover a player's recaps of a month and of an event, and the pictures made from them. Backend `main` (backend#832) and frontend `main` (#958) both have them, so the releases of Saturday, December 26, 2026 ship them. Version 29 covers only the recap of a year. openpb.org showed version 29 on 2026-12-25, so this is a new version and not a change to 29.

## Sign-off

Brad's decisions on 2026-12-25, after pull request #966 was open:

- **The wording is signed off** as it is at e194c8e2.
- **Version 30 is an exception to the limit of one version a week.** It goes out with the releases of Saturday, December 26, 2026.

## Acceptance criteria

1. The page says that OPEN can work out a recap of a year, a month or an event, what each holds, and that only the player can ask for it.
2. It says what a picture from each recap will show, and that an event's name is on it only if the player turns that on.
3. Each changed statement is true of `main` in both repositories.
4. The page shows "Version 30 · Effective January 23, 2027". The Terms page is unchanged.
5. Nothing else on the page changes.
6. `plans/legal-pages/plan.md` records the version.

## Sources

Checked on 2026-12-25 against backend `main` at e2522d77 and frontend `main` at 4af6a193.

| Text | Source |
| --- | --- |
| Recaps of a month and an event | #778 comment of 2026-12-24 21:03 UTC, backend#782 (PR 832), `apps/insights/recap.py`: ratings from 5 matches in a year and 3 in a month, none for an event |
| Pictures from them | #778 comment of 2026-12-24 23:45 UTC, #915 (PR 958), `recap.ts`, `month-recap.ts`, `event-recap.ts`, `share-card-dialog.svelte` |

The Terms need no change. No cookie, storage name or third-party script is added.

The picture text is as collected. The recap text differs from what was collected: it keeps version 29's wording, which says when the ratings show, and adds the month, the event and the event's name.

## The text

**1. Version line.** Old: "Version 29 · Effective January 16, 2027". New:

> Version 30 · Effective January 23, 2027

**2. What OPEN records, Stats, the paragraph on the recap.** Old:

> OPEN can also work out a recap of one calendar year of your matches, singles and doubles together: how many matches and days you played, your longest run of wins, your close games, and how many of your doubles matches were with your most frequent partner. It never says who that partner is. From 5 matches, the recap also shows your singles and doubles ratings from around that year, if OPEN has ones that still fit your matches. Only you can ask OPEN for your recap.

New:

> OPEN can also work out a recap of your matches in one calendar year, one calendar month, or one event, singles and doubles together: how many matches and days you played, your longest run of wins, your close games, and how many of your doubles matches were with your most frequent partner. It never says who that partner is. From 5 matches in a year, or 3 in a month, the recap also shows your singles and doubles ratings from around that time, if OPEN has ones that still fit your matches. The recap of an event shows the event's name, and no ratings. Only you can ask OPEN for your recaps.

**3. Sharing a picture of your ratings and stats, first paragraph, the end.** Old:

> Once the app shows your recap of a year, you will also be able to make pictures from it in the same way, if you are 18 or older. A picture will show one figure from your year, such as how many matches you played or how often you played with your most frequent partner, or your ratings in one format around that year, with how reliable each one is. It will never name your partner.

New:

> Once the app shows your recap of a year, a month, or an event, you will also be able to make pictures from it in the same way, if you are 18 or older. A picture will show one figure from that recap, such as how many matches you played or how often you played with your most frequent partner. For a year or a month, it can instead show your ratings in one format around that time, with how reliable each one is. It will show an event's name only if you turn that on. An event's name can show where you were, and people who were there may be able to work out who your partner was. It will never name your partner.

**4. Who can see what, Stats.** Old: "and your recap of a year: only you can ask OPEN for these." New:

> and your recaps of a year, a month, or an event: only you can ask OPEN for these.

## Order with Saturday's releases

The steps are in #954's description, with 30 in place of 29:

1. The backend's defaults move from 25 and 8 to `PRIVACY_POLICY_VERSION` 30 and `TERMS_OF_SERVICE_VERSION` 9 before its release, so players accept once.
2. That release goes live, and builds the app from frontend `main`.
3. This merges, and `open-sites` is deployed right away.
4. "Agreement versions" is run by hand on backend `main`.
5. The app release is tagged on frontend `main`, which then includes this merge.

This is the one merge to frontend `main` before that tag.

## Not done

- Sign-in with Google (#766) and Facebook (#767). Both stay off until a published version names them.
- Everything version 29's plan lists under Not done.

## Proof

- Criteria 1, 2, 4 and 5: `git diff origin/main -- site/public` against The text, and nothing in it but these four changes.
- Criterion 3: each statement against its source.
- `pnpm build` in `site/` passes, and no added line has an em dash.
- In a browser: `/privacy/` at 320 and 1280 wide, and at 320 with the root font size at 200%, in black and ivory with reduced motion. Nothing scrolls sideways.
