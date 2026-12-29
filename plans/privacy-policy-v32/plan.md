# Plan: Privacy Policy version 32 (issue #778)

**Status:** active

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging.

## Goal

Bring the policy up to date with backend v0.3.0 and the app that shipped with it, both live since December 27, 2026. Collect in one version everything noted on #778 since version 31.

## Sign-off

**Brad has not signed off on this wording as a whole.** It is a draft for them to read. On December 28, 2026 they chose to add the texts of that date below, the two about clubs last.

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
| Club members: joining clubs, the member list, and one setting for all of a player's clubs | 2026-12-29, backend#884 | What you give us; What OPEN records; Reporting a club; Who can see what; Ages; How long; Deleting; Copy; Your choices |
| Club pictures | 2026-12-28, backend#885 | If you run events or act for a club; Reporting a club; Club pictures (new); emails; Who can see what; Services; Cookies; How long; Deleting; Copy |
| No reset before the pilot, so accounts stay and matches are permanent | 2026-12-28, Brad, backend#711 | The short version; Checking how well ratings predict matches; Matches are permanent; Deleting. Terms: OPEN's pilot; Your information; Ending your use |
| Which clubs allow an organizer | 2026-12-24, #895 | An organizer's name |

### Where the text differs from what was collected

- **Estimated rating:** the API takes it, but the app does not ask yet (#982). The text says that OPEN may ask, so it is true before and after #982 ships. The app needs a way to remove the estimate when it starts to ask, because the text promises one.
- **What the engine worked out:** adds that the players on the other team can see how your team was rated, that this includes players aged 13 to 17, and that matches with an inactive or deleted player are left out.
- **Peak ratings:** adds who sees the date of the match behind a peak, and that a match counts only if the rating was reliable enough.
- **Club members:** adds that a player's other clubs don't show on their profile, that everyone gets the same list and nothing says that a member was left out, that someone who checks a list often can see who was added or is gone, that OPEN won't tell partner apps which clubs a player is in, and that nobody, the player included, sees a club whose page is down among their clubs. The time a player joined is when OPEN added them, if they already had a home club.
- **Club pictures:** adds the five fixed reasons, the version of the picture kept with a report, that moderators see the current picture while a report is open and can stop new ones, that a moderator who is an admin of the club doesn't see the report, that no email is sent if no picture is removed, and that the picture stays while the club's page is down.
- **Copy of your data:** says that it leaves out the engine's values for each match and the peaks. The backend's export has neither.
- **Deleting your account:** the estimated rating is emptied. The engine's values for each match stay.
- **Predictions:** adds that matches of players aged 13 to 17 count, that nobody can opt out, and that the charts show results from 200 matches.

The Terms go to version 10, only for the reset (last row of the table). No cookie, storage name or third-party script changes.

## Merge order

A merge publishes the page at once, because `open-sites` deploys each push to `main`.

Brad merges this with the release on Saturday, January 2, 2027, and not before (decided on December 28, 2026).

1. backend#880 sets Privacy Policy version 32 and Terms version 10, and merges before the backend release is tagged.
2. The backend release goes live, and this merges with it. Check that openpb.org shows Privacy Policy version 32 and Terms version 10. It has backend#893 (standing in a group), backend#896 (closing an organizer) and backend#897 (reporting a club), which make those texts true. It also needs backend#898 (club pictures), backend#899 (club members) and the change for backend#900, see below.
3. "Agreement versions" is run by hand on backend `main`.

If it is published after February 6, 2027, change the effective date first.

### If backend#900 is not in the release

The text on club members and club pictures is true only if backend#900 is in the same release, because it removes the settings that keep both off. If it isn't, revert the commit "Add club members and pictures to version 32" before the merge. If the release still has backend#899, then change three things after the revert:

- Ages and Your choices: players aged 13 to 17 can't show their home club before they turn 18, and one they showed is now hidden.
- What you give us: OPEN also keeps a home club as a membership, with the time it was added.
- Deleting your account and Getting a copy of your data: both cover that membership.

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
- 2026-12-28: added club members (backend#884) and club pictures (backend#885), as Brad asked. Both are in the present tense, not "once this is turned on", because backend#900 removes `CLUB_MEMBERS_ENABLED` and `CLUB_PICTURES_ENABLED`. One setting now covers the home club and the member lists, so the policy still counts nine settings that choose who sees what. The Terms don't change: their rule on pictures is about profile pictures, and stays true.
