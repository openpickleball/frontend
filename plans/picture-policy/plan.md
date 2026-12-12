# Say profile pictures are on in the Privacy Policy

Status: done

Issue: frontend#595. Branch `issue-595-picture-policy`.

Risk: medium. It changes a legal text that is live. The steward signs off on the wording by merging the PR.

## Goal

The Privacy Policy says profile pictures are not turned on. Production has them on: the live setting `PROFILE_PICTURES_ENABLED` was `"true"` on 2026-12-12, the same as the backend's `.do/production.yaml`. The project owner chose to keep them on and correct the policy.

## What changes

- `site/public/privacy/index.html`: Version 16, with the date it is written as the effective date. Every line that says pictures are off, or "once profile pictures are turned on", describes them in the present tense: the Profile pictures section, the notices list, who sees your data, what is deleted with an account, and what a data copy holds.
- Each sentence is checked against the backend: ADR 0107, `docs/privacy/personal-data-inventory.md` and the code. A sentence that was right about the plan and is wrong about what was built is corrected, not only its tense.
- Anything about pictures that the code does and the policy should say but doesn't is added in one short sentence. Anything the backend leaves undecided is left out and reported.
- Added during the work, because the policy lists them and left pictures out: the picture setting (in What OPEN records and Your choices), and DigitalOcean storing the pictures (in Services we use).
- Added after review: the Ages list, the moderator's stop on new pictures, what happens to reports and that stop when an account is deleted, and the copies a browser may keep (Cookies and browser storage).
- Added after review: every mention of the men's and women's doubles rankings and their setting, which backend ADR 0103 removed, and the counts of settings. Nothing else about ratings changes.
- `plans/legal-pages/plan.md`: entries for Versions 15 and 16, and Version 13's "off everywhere" in the past tense.
- `app/AGENTS.md`: the line that says the backend keeps pictures off for now.
- `site/public/terms/index.html`: Version 6, with the policy's date. Fair play and conduct gains the rule for profile pictures, and one sentence on what OPEN Moderators can do about a picture that breaks it. Nothing else in the Terms changes.

## Acceptance criteria

1. No text on the site or in `app/AGENTS.md` says pictures are off, planned or coming.
2. Every sentence about pictures is true of the backend's `main`, with a source for each recorded under Proof.
3. The policy agrees with itself: the Profile pictures section, the notices, who sees what, the picture setting, partners, deletion and the data copy.
4. The version is 16 and the date is current. Only wording about pictures, the retired rankings and the counts of settings changes. The settings match the backend's `PRIVACY_SETTINGS` (nine) plus the name format.
5. Both pages have no overflow at 320px and read in both themes.
6. The Terms are Version 6 with the policy's date. Their picture rule uses the words of the backend's removal email, and agrees with the policy.

## Not in this PR

- Recording the new decision on the abuse imagery condition (openpickleball/backend#169). Only the project owner can make it.
- The backend's default policy versions (openpickleball/backend#618), and the developer site's privacy page.

## Proof

Checked against the backend's `main` at 7290e654 and the release production runs, `v0.1.2`. The picture services, admin, API, email and tasks are the same files in both.

- Optional, and who can't add one: `apps/players/pictures.py` `upload_refusal`, `services.py` `is_name_format_locked`.
- Who sees it, and only on the profile: `pictures.py` `picture_shown_to`, `models.py` `visible_to`, `schemas.py` (`picture` is only on the profile and the player's own record), ADR 0107 "Who sees it".
- "Only you" for players aged 13 to 17, locked until 18: `services.py` `_WIDEN_FROM_18_MESSAGES`, ADR 0107.
- Two square copies, no metadata, no original: `pictures.py` `process_upload`, `SIZES`.
- Remove or replace, deletion and the daily retry: `pictures.py` `_queue_deletion`, `delete_removed`, `tasks.py` `sweep_profile_pictures`, the beat entry in `config/settings.py`.
- Reports, four reasons, no text: `models.py` `PictureReportReason`, `PictureReport`, `picture_reports.py` `report_picture`.
- Moderators see the current picture while a report is open, and the reporter by OPEN Code: `admin.py` `_shows_picture`, `reporter_player`.
- The removal email, and the upload block: `pictures.py` `moderator_remove_picture`, `templates/players/email/picture_removed_message.txt`.
- The audit record: `picture_reports.py` `record_event` calls, `apps/audit/admin.py` (`actor_user` shows the email address).
- Deleted with the account: `apps/accounts/deletion.py`. In the data copy: `apps/exports/builder.py` `_profile_picture`, `_picture_reports`.
- Ages: `pictures.py` `upload_refusal`, `services.py` `_WIDEN_FROM_18_MESSAGES`.
- A stop with no picture, no email then: `pictures.py` `moderator_remove_picture` (returns before the email). Recorded on the profile: `models.py` `picture_upload_blocked`. Kept on a kept profile: `pictures.py` `clear_for_removal`, and not in `deletion.py` `_CLEARED_PLAYER_FIELDS`.
- Moderators can look up a code: `apps/matches/permissions.py` `MODERATOR_PERMISSIONS` (`players.view_player`), `admin.py` `PlayerAdmin`.
- Reports on a deleted player's picture: closed by `deletion.py` (`close_open_picture_reports`). `PictureReport.player` cascades, so they go with a deleted profile. Otherwise they stay until `delete_reporter_reports` runs for the reporter.
- Browser copies: `api.py` `get_player_picture` (`private, no-cache` and an ETag). The app's service worker never caches `/api/` (`app/src/pwa/routing.ts`).
- Retired rankings: ADR 0103, `models.py` `DEPRECATED_PRIVACY_SETTINGS`, `apps/ratings/rankings.py` `ranking_candidates`, at `v0.1.2` too. The other lines on mixed, men's and women's doubles match `apps/ratings/api.py` and `stats.py`.
- Picture setting, and the count of nine: `models.py` `PRIVACY_SETTINGS`. The app shows it only to a player who has or can add a picture: `app/src/lib/features/players/settings.ts`.
- The rule in the Terms: `templates/players/email/picture_removed_message.txt`, word for word, also at `v0.1.2`. Removing a picture and stopping new ones: `pictures.py` `moderator_remove_picture`.
- Stored at DigitalOcean: `.do/production.yaml`, and the inventory's "Profile picture objects" row.
- Never shared with partner apps (no change): ADR 0107, ADR 0123.

## Decisions

- 2026-12-12: the project owner chose to keep profile pictures on in production and correct the policy, over turning them off.
- 2026-12-12: the picture setting is one of the nine, and the retired doubles ranking setting leaves the count.
- 2026-12-12: the policy gives no time for a moderator's stop on new pictures. ADR 0107 says nothing lifts one, and no code does.
- 2026-12-12: the policy names no steps in the app for pictures. The released app (`v1.1.2`) has no picture screens, so Version 16 should merge just before the app release that adds them. The effective date is then set to the merge date.
- 2026-12-12: the project owner approved adding the picture rule to the Terms, next to policy Version 16. #598 had already merged with Version 16, so the Terms change needs its own PR. The backend still moves both versions in one release (openpickleball/backend#618).
