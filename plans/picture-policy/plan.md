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
- `app/AGENTS.md`: the line that says the backend keeps pictures off for now.
- The Terms do not mention pictures and do not change. If the policy now needs the Terms to say something, report it instead of writing it.

## Acceptance criteria

1. No text on the site or in `app/AGENTS.md` says pictures are off, planned or coming.
2. Every sentence about pictures is true of the backend's `main`, with a source for each recorded under Proof.
3. The policy agrees with itself: the Profile pictures section, the notices, who sees what, the picture setting, partners, deletion and the data copy.
4. The version is 16 and the date is current. Nothing but picture wording changes in any section.
5. The page has no overflow at 320px and reads in both themes.

## Not in this PR

- Recording the new decision on the abuse imagery condition (openpickleball/backend#169). Only the project owner can make it.
- The backend's default policy versions, and the developer site's privacy page.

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
- Picture setting: `models.py` `PRIVACY_SETTINGS`. The app shows it only to a player who has or can add a picture: `app/src/lib/features/players/settings.ts`.
- Stored at DigitalOcean: `.do/production.yaml`, and the inventory's "Profile picture objects" row.
- Never shared with partner apps (no change): ADR 0107, ADR 0123.

## Decisions

- 2026-12-12: the project owner chose to keep profile pictures on in production and correct the policy, over turning them off.
- 2026-12-12: the picture setting is added next to the nine settings the policy counts. The count and the men's and women's doubles ranking setting it still lists are left for another change.
- 2026-12-12: the policy names no steps in the app for pictures. The app build live on this date has no picture screens yet, so the app needs a release for players to add, remove or report one.
