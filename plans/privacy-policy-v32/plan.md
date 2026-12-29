# Plan: Privacy Policy version 32 (issue #778)

**Status:** active

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging.

## Goal

Bring the policy up to date with backend v0.3.0 and the app that shipped with it, both live since December 27, 2026. Collect in one version everything noted on #778 since version 31.

## Sign-off

**Brad has not signed off on this wording as a whole.** It is a draft for them to read. On December 28, 2026 they chose to add the four texts of that date below.

## This version is the only one that week

At most one new version of the Privacy Policy and Terms is published a week. Until this merges, new wording is added to this pull request, with a line under Changes since the first draft. After it merges, new wording is noted on #778 for the next version.

## What changes

The text itself is in the diff of `site/public/privacy/index.html`.

| What | Source on #778 | Where in the policy |
| --- | --- | --- |
| Search by region and city | 2026-12-27, backend#384 | City and region; Your choices |
| Estimated rating | 2026-12-27, backend#862 | What you give us; session; signup details; How long; Deleting; Copy |
| What the engine worked out for each match: comparisons, partners, upsets, best wins, match map, why a rating changed | 2026-12-25 and 26, backend#55, #731, #732, #786, #501 | What OPEN records; Stats; Your record with each partner; Deleting; Copy |
| Peak ratings | 2026-12-26, backend#174 | What OPEN records; Ratings; Partner apps |
| What would make a rating more reliable | 2026-12-25, backend#567 | Pilot ratings; Ratings; Partner apps |
| How predictions turn out | 2026-12-26, backend#735 | Community stats |
| Score estimates (still off) | 2026-12-26, backend#736 | Match predictions |
| A signup refused because of age, started with Google | 2026-12-26, backend#844 | Signing in with Google; Ages |
| Google is on: present tense | 2026-12-25 | Everywhere that said "once that is turned on" about Google |
| "Pilot rating", not "demonstration rating" | 2026-12-24 and 25, #911 | Everywhere the word was used |
| No "provisional" label | 2026-12-27, backend#864 | Where you stand; rating card |
| Player card and share pictures: present tense | 2026-12-24, #922 and #915 | Sharing a picture |
| City suggestions when a player looks for others by place | 2026-12-28, #1000 | Location search; the note on Photon |
| Where a player stands in their age group and gender division | 2026-12-28, #1001, backend#893 | What you give us; What OPEN records; Who can see what; Community stats |
| Closing an organizer | 2026-12-28, backend#889 | Invites; A request to verify; emails; Deleting |
| Reporting a club, and a club whose page a moderator took down | 2026-12-28, backend#888 | Reporting a club; emails; Home club; A club's name; Deleting; Copy |
| No reset before the pilot, so accounts stay and matches are permanent | 2026-12-28, Brad, backend#711 | The short version; Checking how well ratings predict matches; Matches are permanent; Deleting. Terms: OPEN's pilot; Your information; Ending your use |
| Which clubs allow an organizer | 2026-12-24, #895 | An organizer's name |

### Where the text differs from what was collected

- **Estimated rating:** the API takes it, but the app does not ask yet (#982). The text says that OPEN may ask, so it is true before and after #982 ships. The app needs a way to remove the estimate when it starts to ask, because the text promises one.
- **What the engine worked out:** adds that the players on the other team can see how your team was rated, that this includes players aged 13 to 17, and that matches with an inactive or deleted player are left out.
- **Peak ratings:** adds who sees the date of the match behind a peak, and that a match counts only if the rating was reliable enough.
- **Copy of your data:** says that it leaves out the engine's values for each match and the peaks. The backend's export has neither.
- **Deleting your account:** the estimated rating is emptied. The engine's values for each match stay.
- **Predictions:** adds that matches of players aged 13 to 17 count, that nobody can opt out, and that the charts show results from 200 matches.

The Terms go to version 10, only for the reset (last row of the table). No cookie, storage name or third-party script changes.

## Merge order

A merge publishes the page at once, because `open-sites` deploys each push to `main`.

Brad merges this with the release on Saturday, January 2, 2027, and not before (decided on December 28, 2026).

1. backend#880 sets Privacy Policy version 32 and Terms version 10, and merges before the backend release is tagged.
2. The backend release goes live, and this merges with it. Check that openpb.org shows Privacy Policy version 32 and Terms version 10. It has backend#893 (standing in a group), backend#896 (closing an organizer) and backend#897 (reporting a club), which make those texts true.
3. "Agreement versions" is run by hand on backend `main`.

If it is published after February 6, 2027, change the effective date first.

## Not done

- Facebook (#767), which is parked.
- "No file has been made yet", until the first evaluation export.
- Match predictions, the rating change email and rating cards stay conditional, because they are off in production.

## Changes since the first draft

- 2026-12-27: the estimated rating line no longer says that the app doesn't ask yet, so #982 can ship before or after this version without another one.
- 2026-12-28: added city suggestions from Photon when a player looks for others by place (#1000), where a player stands in their age group and gender division (#1001), and closing an organizer (backend#889).
- 2026-12-28: the text on closing an organizer says "doesn't own a partner app", not "no partner app" as collected. An app that the organizer only allows to act for it doesn't stop a close (backend ADR 0054).
- 2026-12-28: added reporting a club (backend#888). It goes further than what was collected: moderators see the reporter only by OPEN Code, a moderator who is an admin of the club doesn't see the report, and a club whose page is down is not shown to every signed-in player. Players can report a club in the app once #993 ships, so the text says "when you report a club".
- 2026-12-28: Brad decided not to erase accounts and matches before the pilot, because nobody uses OPEN yet. The policy and the Terms now say that matches are permanent and that the reset won't happen. The other places that announce the reset change separately (#778).
