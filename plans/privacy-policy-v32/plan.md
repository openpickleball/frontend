# Plan: Privacy Policy version 32 (issue #778)

**Status:** active

Risk tier: Medium. It is static text, but it makes promises to players, and `site/` has no automated tests. The steward signs off on the wording before merging.

## Goal

Bring the policy up to date with backend v0.3.0 and the app that shipped with it, both live since December 27, 2026. Collect in one version everything noted on #778 since version 31.

## Sign-off

**Brad has not signed off on this wording as a whole.** It is a draft for them to read. On December 28, 2026 they chose to add the texts of that date below, and on December 29, 2026 the two about a club's ranking and a club's matches, and the present tense for match predictions, score estimates and the rating change email.

## This version is the only one that week

At most one new version of the Privacy Policy and Terms is published a week. Until this merges, new wording is added to this pull request, with a line under Changes since the first draft. After it merges, new wording is noted on #778 for the next version.

## What changes

The text itself is in the diff of `site/public/privacy/index.html`.

| What | Source on #778 | Where in the policy |
| --- | --- | --- |
| Search by region and city | 2026-12-27, backend#384 | City and region; Your choices |
| Estimated rating | 2026-12-27, backend#862 | What you give us; session; signup details; How long; Deleting; Copy |
| Estimated ratings in the private evaluation files | 2026-12-31, Brad, backend#862 | Checking how well ratings predict matches; How long |
| What the engine worked out for each match: comparisons, partners, upsets, best wins, match map, why a rating changed | 2026-12-25 and 26, backend#55, #731, #732, #786, #501 | What OPEN records; Stats; Your record with each partner; Deleting; Copy |
| Peak ratings | 2026-12-26, backend#174 | What OPEN records; Ratings; Partner apps |
| What would make a rating more reliable | 2026-12-25, backend#567 | Pilot ratings; Ratings; Partner apps |
| How predictions turn out | 2026-12-26, backend#735 | Community stats |
| Score estimates | 2026-12-26, backend#736 | Match predictions |
| Match predictions, score estimates and the rating change email: present tense | 2026-12-29, Brad, backend#902 | Match predictions; Your email settings; Emails OPEN sends |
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
| A club's ranking of its members | 2026-12-29, backend#886 | Who can see what (Display name, Your clubs, A club's name, Rankings); Reporting a club; Ages; Your choices |
| A club's list of matches | 2026-12-29, backend#887 and backend#905 | What you give us (birth month and year); Who can see what (Display name, Your matches, Your clubs, A club's name); Reporting a club; Ages; Your choices |
| No reset before the pilot, so accounts stay and matches are permanent | 2026-12-28, Brad, backend#711 | The short version; Checking how well ratings predict matches; Matches are permanent; Deleting. Terms: OPEN's pilot; Your information; Ending your use |
| Which clubs allow an organizer | 2026-12-24, #895 | An organizer's name |
| Emails that were missing from the list | 2027-01-01, #1063 | Emails OPEN sends |
| Email people send to OPEN: Cloudflare, Gmail, and about one year | 2027-01-01, Brad, #1063 | Services we use; How long |
| A match nobody confirms in 30 days is voided | 2027-01-01, #1063 | Terms: matches |

### Where the text differs from what was collected

- **Estimated rating:** the API takes it, but the app does not ask yet (#982). The text says that OPEN may ask, so it is true before and after #982 ships. The app needs a way to remove the estimate when it starts to ask, because the text promises one.
- **What the engine worked out:** adds that the players on the other team can see how your team was rated, that this includes players aged 13 to 17, and that matches with an inactive or deleted player are left out.
- **Peak ratings:** adds who sees the date of the match behind a peak, and that a match counts only if the rating was reliable enough.
- **Club members:** adds that a player's other clubs don't show on their profile, that everyone gets the same list and nothing says that a member was left out, that someone who checks a list often can see who was added or is gone, that OPEN won't tell partner apps which clubs a player is in, and that nobody, the player included, sees a club whose page is down among their clubs. The time a player joined is when OPEN added them, if they already had a home club.
- **Club pictures:** adds the five fixed reasons, the version of the picture kept with a report, that moderators see the current picture while a report is open and can stop new ones, that a moderator who is an admin of the club doesn't see the report, that no email is sent if no picture is removed, and that the picture stays while the club's page is down.
- **A club's ranking:** adds that your rating has to be reliable enough, and that there is no smallest size. The collected text said that someone "can tell" that you left rankings. The policy says "can often tell", because past the top 100 a player may just be rated lower (backend ADR 0175).
- **A club's matches:** the collected text said "recorded with the club's name". The policy also has the matches of the events in the club's list of events, because backend#905 added them (backend ADR 0177), and says that only partner apps can put a club's name on a match. It also adds the format and scoring, that each player needs an active account, that a match held as a possible repeat is left out, that a match can be missing for another reason than a hidden club, and that a list can include matches from before a player turned 18.
- **The matches of a club's events:** the collected text said "on the club's page". The policy says "in the club's list of events", and adds that the list has only events of verified organizers that the club allows to name it, and why an event can leave it.
- **Both:** the text says "a club has", not "a club's page", because the app doesn't show either yet (#993). It adds that partner apps don't get them, and that someone who checks often can see what changed.
- **Score estimates and the rating change email:** adds that a score estimate follows the same rules as a prediction and shows only your own change (backend ADR 0160), and that every player gets the email, whatever their age, until they turn it off (backend ADR 0145).
- **Copy of your data:** says that it leaves out the engine's values for each match and the peaks. The backend's export has neither.
- **Deleting your account:** the estimated rating is emptied. The engine's values for each match stay.
- **Predictions:** adds that matches of players aged 13 to 17 count, that nobody can opt out, and that the charts show results from 200 matches.

The Terms go to version 10, for the reset and for the 30-day limit on a match that nobody confirms. No cookie, storage name or third-party script changes.

## Merge order

A merge publishes the page at once, because `open-sites` deploys each push to `main`.

Brad merges this with the release on Saturday, January 2, 2027, and not before (decided on December 28, 2026).

1. backend#880 sets Privacy Policy version 32 and Terms version 10, and merges before the backend release is tagged.
2. The backend release goes live, and this merges with it. Check that openpb.org shows Privacy Policy version 32 and Terms version 10. It needs backend#893 (standing in a group), backend#896 (closing an organizer), backend#897 (reporting a club), backend#898 (club pictures), backend#899 (club members), backend#902 (no switches, for backend#900), backend#903 (a club's ranking), backend#904 (a club's matches) and backend#910 (the matches of a club's events, for backend#905), which make those texts true. All of them are on backend `main` since December 29, 2026, so a release tagged from there has them. The text is true only once that release is live.
3. "Agreement versions" is run by hand on backend `main`.

If it is published after February 6, 2027, change the effective date first.

### If one of the club features is not in the release

This happens only if the release is not tagged from backend `main` as it was on December 29, 2026, or if one of them is taken out first. Undo the newest first.

- **backend#910 (backend#905) is missing:** revert the commit "List the matches of a club's events in version 32". The text then says again that the lists stay empty until there are partner apps, which is true without backend#910.
- **Neither backend#903 nor backend#904:** do the same first, then revert the commit "Add a club's ranking and matches to version 32".
- **Only backend#903 (ranking) is missing:** take the ranking out of Reporting a club, Display name, Your clubs (its paragraph, and the word in the sentences around it), A club's name, Rankings, Ages, and the items on clubs, player search and rankings in Your choices.
- **Only backend#904 (matches) is missing:** take the list of matches out of Birth month and year, Reporting a club, Display name, Your matches, Your clubs (its two paragraphs, and the words in the sentences around them; "Partner apps won't get a club's ranking" stays), A club's name, Ages, and the items on clubs and player search in Your choices.
- **backend#902 is missing:** match predictions, score estimates, the rating change email, club members and club pictures are then off. Revert "List the matches of a club's events in version 32", then "Say that predictions and rating emails are on", then "Add a club's ranking and matches to version 32", then "Add club members and pictures to version 32". If the release still has backend#899, change three things after the reverts:
  - Ages and Your choices: players aged 13 to 17 can't show their home club before they turn 18, and one they showed is now hidden.
  - What you give us: OPEN also keeps a home club as a membership, with the time it was added.
  - Deleting your account and Getting a copy of your data: both cover that membership.

## Not done

- Facebook (#767), which is parked.
- "No file has been made yet", until the first evaluation export.
- Rating cards stay worded as "once there are partner apps". backend#902 removed their switch too, but a card shows only on the website of a partner app that the player linked, and OPEN has no partner apps.

## Changes since the first draft

- 2026-12-27: the estimated rating line no longer says that the app doesn't ask yet, so #982 can ship before or after this version without another one.
- 2026-12-28: added city suggestions from Photon when a player looks for others by place (#1000), where a player stands in their age group and gender division (#1001), and closing an organizer (backend#889).
- 2026-12-28: the text on closing an organizer says "doesn't own a partner app", not "no partner app" as collected. An app that the organizer only allows to act for it doesn't stop a close (backend ADR 0054).
- 2026-12-28: added reporting a club (backend#888). It goes further than what was collected: moderators see the reporter only by OPEN Code, a moderator who is an admin of the club doesn't see the report, and a club whose page is down is not shown to every signed-in player. Players can report a club in the app once #993 ships, so the text says "when you report a club".
- 2026-12-28: Brad decided not to erase accounts and matches before the pilot, because nobody uses OPEN yet. The policy and the Terms now say that matches are permanent and that the reset won't happen. The other places that announce the reset change separately (#778).
- 2026-12-28: added club members (backend#884) and club pictures (backend#885), as Brad asked. Both are in the present tense, not "once this is turned on", because backend#900 removes `CLUB_MEMBERS_ENABLED` and `CLUB_PICTURES_ENABLED`. One setting now covers the home club and the member lists, so the policy still counts nine settings that choose who sees what. The Terms don't change: their rule on pictures is about profile pictures, and stays true.
- 2026-12-29: added a club's ranking of its members (backend#886, ADR 0175) and a club's list of matches (backend#887, ADR 0176), as Brad asked. Sources: the two comments of 2026-12-29 on #778, checked against backend `main` at 729a234a (`apps/players/memberships.py`, `apps/ratings/rankings.py`, `apps/ratings/club_api.py`, `apps/matches/club_matches.py`, `apps/matches/club_api.py`). Sentences that these made incomplete changed too: what the clubs, player search and rankings settings cover, who sees your matches and your display name, what birth month and year are used for, what is hidden while a club's page is down, and what players aged 13 to 17 are never in. OPEN stores nothing new for either, so Deleting, Copy and How long don't change, and neither do the Terms. See "If one of the club features is not in the release" for what to revert.
- 2026-12-29: backend#900 has merged as backend#902, so the text on club members and club pictures no longer waits for a change without a pull request.
- 2026-12-29: match predictions, score estimates and the rating change email are now in the present tense, as Brad decided. backend#902 removed `MATCH_PREDICTIONS_ENABLED`, `RATING_SIMULATIONS_ENABLED` and `RATING_CHANGE_EMAILS_ENABLED`, and nothing else holds them back on backend `main` at 729a234a: both questions answer any signed-in player (`apps/ratings/api.py`), the email runs daily at 23:20 UTC (`CELERY_BEAT_SCHEDULE`), and `Player.rating_change_emails` starts on for every player. The app has both questions and the switch for the email under Settings. True once the release is live.
- 2026-12-29: a club's list of matches now also has the matches of the events in the club's list of events. backend#905 merged as backend#910 and is in the January 2 release. Source: the comment of 2026-12-29 on #778 with the replacement wording, checked against backend `main` at b1736512 (ADR 0177, `apps/events/club_events.py`, `apps/matches/club_matches.py`). Also changed: Reporting a club (the list of events is hidden too while a page is down), Your matches (a match shows a club's name and code only if it was sent with them) and A club's name (which events the list has).
- 2026-12-31: the private files for checking the ratings will also hold players' estimated ratings, as Brad decided (option A on backend#862). Two sentences, both in the future tense, because no file has been made: what the files used to test the ratings will hold, and that a file made before a player removes the estimate or deletes the account will keep it until its own deletion date. Source: `METHOD.md`, section 2, in `openpickleball/evaluation` at 7eb60ccd. The backend part of backend#862 is not in the January 2 release. It will need this version accepted before such a file can be made. The Terms don't change.
- 2027-01-01: three gaps from #1063. The list of emails now has the notices about sign-in changes, a changed login email, partner apps, and moderator reviews. Services we use and How long now cover email sent to OPEN: Cloudflare passes it on to Gmail, and it is deleted about one year after the last message, as Brad decided. Gmail does not do that by itself, so it is a task for the owner. The Terms now say that a match nobody confirms within 30 days after it was recorded is voided (`MATCH_CONFIRMATION_EXPIRY_DAYS` in the backend).
