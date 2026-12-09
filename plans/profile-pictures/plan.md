# Plan: Let players add a profile picture (issue #273)

**Status:** done

Risk tier: High. It adds an upload of personal data (a face) and a new privacy setting, calls four API operations the app has not used before, adds stateful interactive UI (a crop dialog with drag and zoom) that a unit test cannot fully exercise, and touches many files across features, mocks, the app shell and the Privacy Policy, which deploys to openpb.org.

Domain skills:
- superpowers:test-driven-development: invoke.
- context7 (bits-ui Avatar `Image` loading and fallback, openapi-fetch `bodySerializer` for multipart, msw binary responses, `createImageBitmap` options): invoke before writing code against them.
- chrome-devtools-mcp:a11y-debugging: invoke in the live drive (new dialog, range input, file input, switch row).
- humanizer: invoke for every new sentence of UI copy and Privacy Policy text.
- frontend-design, impeccable: not applicable, because the app reuses its tokens, shadcn-svelte parts and section pattern, and the site's design record covers openpb.org styles, which this change does not touch.
- django, django-allauth, django-ninja-api and other backend skills: not applicable, because nothing in the backend changes.

## Goal

A player can add, change and remove a profile picture, cropped to a square in the browser, and see it wherever the API gives one. Other players see it on the player's profile when the player's privacy settings allow, and can report it to OPEN Moderators. The Privacy Policy says what will happen once pictures are on. The backend landed this in openpickleball/backend#509 (ADR 0107), behind `PROFILE_PICTURES_ENABLED`, which is off everywhere, so in production every `picture` is null and `picture_upload_allowed` is false, and the app shows nothing new until the setting is turned on.

## Decisions

- Project owner, 2026-12-08, in the run: include a "Report picture" action on another player's profile in this PR.
- Project owner, 2026-12-08: crop with drag and zoom, not an automatic center crop.
- Project owner, 2026-12-08: the "Profile picture" switch on Profile visibility shows only when the player has a picture or may upload one (`picture != null || picture_upload_allowed`). While pictures are off, nobody sees it.
- Project owner, 2026-12-08: update the Privacy Policy in this PR. Pictures are off, so the policy says so and words the rest with "will" (site rule: only say what is true today). Version 13. The backend's `PRIVACY_POLICY_VERSION` (10 on backend main) must move to 13 for accounts to be asked to accept it; that is outside this repo, and the PR says so.
- The crop exports a 1024 x 1024 JPEG (quality 0.9) from a canvas. That is always under the backend's 5 MiB and 25 megapixel caps, so a large phone photo never gets 413. The backend re-encodes it to 128 and 512 WebP and strips metadata.
- No object URLs and no data URLs for previews. The file is decoded with `createImageBitmap(file, { imageOrientation: 'from-image' })` and drawn to a canvas, so `img-src` stays `'self'` (the default) and `src/csp.ts` does not change. Picture URLs are same-origin API routes (`/api/v1/players/{code}/picture/{version}/{size}`), which `'self'` covers, and the session cookie goes with them.
- The file input takes `accept="image/jpeg,image/png,image/webp"`. iOS converts HEIC to JPEG for that list. A file the browser cannot decode gets a plain message, and nothing is sent.
- The 128 size (`picture.small`) is used for every avatar up to `size-16` (64 CSS px, so 2x). Profile details shows `picture.large` at `size-24`.
- Pictures appear only where the API returns one: `get_player` (profile pages and their compact headers) and `/me/player` (Home, Profile details, the account tab and menu). Search, rankings, partners and match views keep initials; the backend never sends a picture there.
- Schema: no pull in this PR. #546 (PR #549) synced main's snapshot to backend `46164794`, which includes `1c415c4`, so it already has the four picture operations, `picture`, `picture_upload_allowed` and `picture_visibility`, and the mocks already serve `picture: null`, `picture_upload_allowed: false` and `picture_visibility`. Revised 2026-12-08 when the branch was rebased onto `e79ee231`.
- Own-picture writes follow the players feature's other own-player writes: `uploadMyPicture` and `removeMyPicture` are plain service calls, and `ProfileStore` drops a late answer for an account that signed out or changed, as `savePlace` does. The plan first said they would be wrapped in `forThisAccount`, but that helper is private to `features/organizer/services.ts` and the players services never used it. Changed 2026-12-08 in Task A.
- The crop dialog and the Profile picture section live next to the other player components (`features/players/picture-crop-dialog.svelte`, `profile-picture-section.svelte`). A busy Save or Remove is `aria-disabled` with a spinner, as the app's other busy buttons are, so it keeps focus. A failed upload keeps the crop dialog open with the message, so the player can try again or cancel, and the section shows the same message after the dialog closes. Task C, 2026-12-08.
- Home's header takes the picture from the profile read (`get_player`), as it takes the name, not from `myCode.picture`: Home loads the profile each time it opens, so it shows a picture changed on Profile details without a reload. `myCode.picture` feeds the account tab and menu. The Profile picture switch is the first privacy row, next to the name, and `SettingsStore` keeps `pictureRelevant` from the read. Avatar tests use made-up images from `mocks/test-pictures.ts` (a data URL of a generated shape, and a path that fails to load). Task D, 2026-12-08.
- `PlayerProfile` takes the viewer's own code as an optional `viewer` prop, and shows "Report picture" only when it is set, differs from the profile's code, the page is not an Insights page and the profile has a picture. `/players/[code]` passes the code it already reads for the own-profile note (`viewerCode`); Home and the Insights pages pass none. Until the code is known the button does not show, so it never flashes on your own picture. The dialog's copy is in `report-picture-copy.ts`. Its errors show in the dialog, which stays open; only a 201 closes it with the toast. The intro is "Your report goes to OPEN Moderators, not to {name}. They won't know who reported it.", so "They" reads as the player. Task E, 2026-12-08.
- Each avatar that can show a picture (`ProfileHeader`, the Profile picture section, the account tab and menu) is keyed on the picture's address. bits-ui's Avatar keeps its "loaded" status after the image is removed or its src changes, so without the key the avatar went blank after Remove instead of showing the initials. The e2e found it. Task F, 2026-12-08.
- Mock images are made up: generated geometric SVGs (a colored square with a shape), served by the mock with `Content-Type: image/svg+xml`. No photos, no faces (hard rule 1). The mock-only content type differs from the real `image/webp` on purpose, since `<img>` renders either.
- Rebased onto `origin/main` `03dcc9e0` on 2026-12-08. Main renamed the Every change page to "Rating history" (#547), so criterion 7 uses the new name. Main also gave Matches a compact `ProfileHeader` with the player's own name (#551), so that header gets `myCode.picture` too, like the account tab and menu.
- `SettingsPage` gives its `h1` `tabindex="-1"` (with `outline-none`), so every Settings page, Profile details included, has a focus target from script. When a removal leaves no Profile picture section (the player may not upload), focus goes to Add a picture if it is there, otherwise to that `h1`, as other pages do when their focus target goes away.
- After a plain 403 whose re-read takes away the upload right, the Profile picture section stays on screen while it has a message (`shown` includes `pictureError !== null`), so the player reads "You can't add a picture right now." in place instead of the section vanishing. The crop dialog closes and its bitmap is closed. When Profile details opens again with no picture and no upload right, the section does not show.
- `ProfileStore` merges each answer into the profile as it is when the answer lands, so answers that cross do not undo each other. `load()` replaces the whole profile. A place answer takes `city` and `region`, and also `picture` and `pictureUploadAllowed` only when no picture change was in flight when the save was sent (`pictureBusy`) and none started while the save was in flight (a counter, `#pictureChanges`, that `#changePicture` bumps when it starts); a changed picture then goes to the nav through `showPicture`, so a picture a moderator removed goes away on the next place save. A picture answer (upload or removal) and the 403 re-read take only `picture` and `pictureUploadAllowed`.

## Acceptance criteria

1. This PR does not change `app/src/lib/api/schema/open.json` or `app/src/lib/api/generated/open.d.ts`. Main's snapshot (backend `46164794`, from #549) already has the picture operations, and CI's regenerate check leaves `generated/` unchanged.
2. Profile details (`/profile/details`) starts with a "Profile picture" section when `picture != null || picture_upload_allowed`, and has no such section otherwise. The section shows the picture (`large`) or the player's initials at `size-24`. It has "Add a picture" when the player has none and may upload, "Change picture" when the player has one and may upload, and "Remove picture" when the player has one. Remove asks first in an AlertDialog ("Remove your picture?"), then sends `DELETE /api/v1/me/player/picture`.
3. Add or Change opens the file picker (`accept="image/jpeg,image/png,image/webp"`). A chosen file opens a crop Dialog: a square frame over the image, which can be dragged with a pointer and moved with the arrow keys, and a native `<input type="range">` labeled "Zoom" from 1x (the image covers the frame) to 4x. Save sends one multipart `POST /api/v1/me/player/picture` with field `file`: a 1024 x 1024 JPEG named `picture.jpg`. Cancel or closing the dialog sends nothing. While the upload runs, Save is disabled and shows a spinner. Choosing the same file again reopens the dialog (the input's value is cleared).
4. A file the browser cannot decode shows "We can't open this picture. Choose a JPEG, PNG or WebP photo." and sends nothing.
5. Upload and remove errors: the plain forbidden 403 shows "You can't add a picture right now." and reloads the profile, so the buttons follow `picture_upload_allowed`. A 403 for `mfa_required`, `agreements_required` or `reauthentication_required`, or a failed session check (`kind: 'csrf'`), shows the error's own message and reloads nothing (narrowed by the project owner, 2026-12-09). 413 and 422 show "We couldn't use this picture. Choose a JPEG, PNG or WebP photo." 429 shows "Too many picture changes today. Try again {waitText}." 503 shows "We couldn't save your picture. Try again later." A network error shows the app's existing network message. Success toasts "Picture saved" or "Picture removed".
6. After an upload (the 200 body is `MyPlayerOut`) or a removal, Profile details, Home's header and the account tab and account menu show the new picture, or initials, without a reload, through a `myCode.showPicture(code, picture)` updater like `showName` and `showPlace`.
7. `ProfileHeader` (Home, `/players/[code]`, and the compact headers on Insights, Rating history and Partners, and the compact header on Matches, which shows the player's own picture from `myCode.picture`) and the account tab and account menu show `picture.small` through `AvatarImage` when the API returns a picture, and initials otherwise, also when the image fails to load (a 404 after a replace). The image has `alt=""` and the avatar stays hidden from screen readers where it is today.
8. Profile visibility shows a "Profile picture" switch (`picture_visibility`, on = `signed_in`, off = `private`) with the other rows, only when the player has a picture or may upload. For a player aged 13 to 17 (`name_format_locked`), it is locked off like the other rows in `LOCKED_BEFORE_18`, with the same note.
9. On another player's profile (`/players/[code]`, not the viewer's own, not Home), when a picture shows, a "Report picture" button opens a Dialog with four required choices: "Sexual content" (`sexual_content`), "Violence or hate" (`violence_or_hate`), "This isn't the player" (`not_this_player`) and "Something else" (`other`). Send posts `{ reason }` to `POST /api/v1/players/{code}/picture/reports`. Success closes the dialog and toasts "Thanks. OPEN Moderators will review this picture." 409 shows "You already reported this picture. OPEN Moderators will review it." 404 shows "This picture isn't shown anymore." 429 shows "Too many reports today. Try again {waitText}." A plain forbidden 403 (pictures are off) shows "You can't report pictures right now." The copy never names the reporter, and the dialog says "They won't know who reported it."
10. The service worker never caches picture routes (`/api/` is already network-only; a test asserts the picture paths are).
11. Mocks in `all` mode handle the four picture operations, keep the privacy and age rules (13 to 17 and unknown birth date cannot upload; `picture_visibility` hides the picture and its route answers 404), and use made-up generated images only. Fixtures: the signed-in player Tamsin Vale has no picture and may upload; one other made-up player has a picture visible to signed-in players; one player aged 13 to 17 may not upload. `handlers/index.test.ts` lists the new endpoints.
12. Privacy Policy (`site/public/privacy/index.html`): "Version 13 · Effective December 8, 2026". It says profile pictures are not turned on yet, and that when they are: adding one will be optional; players aged 13 to 17, and players whose birth month and year OPEN doesn't know, will not be able to add one; signed-in players will see it unless the player picks only themselves (players aged 13 to 17 start at only themselves); OPEN will keep two square copies with no location or camera details and not the file as sent; the player can remove it at any time; it will be deleted with the account and included in the copy of their data; any signed-in player who can see a picture will be able to report it with a fixed reason, the player never learns who reported it, and an OPEN Moderator who removes it may block new uploads and will email the player. Extended by the project owner, 2026-12-09: it also says, with "will", that OPEN will keep who reported, the reason, the picture version and the dates while the reporter's account exists; that moderators will see the reporter by OPEN Code and staff who can read the audit record will see the reporting account, and the audit record is kept for good; that moderators will see a reported picture while a report on it is open, whatever the player's setting; that the moderator's email won't say who reported or why; and that the reporter's reports will be in their copy of their data and deleted with their account. "Deleting your account" and the copy's "What it holds" list the picture and the picture reports, and "Emails OPEN sends" lists the removal notice, each once pictures are on. Each sentence traces to the backend inventory (`players.PictureReport`, the picture objects, `audit.AuditEvent`, `exports.DataExport`) or ADR 0107. Every sentence traces to ADR 0107 or the backend inventory. The Cookies and browser storage section is unchanged, because the change adds no storage. `plans/legal-pages/plan.md` gets a Version 13 entry.
13. The full gate is green: in `app/`, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, a `PUBLIC_API_MOCK=off pnpm build` followed by `pnpm check:build`, and `pnpm e2e`; in `site/`, `pnpm build`.
14. Docs that the change makes false are corrected: `app/AGENTS.md` (Profile details, avatars, the privacy rows), the `features/players/index.ts` JSDoc, and the `nav.ts` `AccountInfo.initials` comment.

## Files that change

App, API: none (see Decisions, Schema).

App, players feature (`app/src/lib/features/players/`):
- `types.ts`: `Picture = { small: string; large: string }`; `picture: Picture | null` on `MyPlayer`, `MyProfile` (plus `pictureUploadAllowed: boolean`) and `PlayerProfile`; `'picture'` in `VisibilityKey`; `MySettings` gains `pictureRelevant: boolean`.
- `services.ts`: map `picture` in `toMyPlayer`, `toMyProfile`, `toPlayerProfile`; `picture_visibility` and `pictureRelevant` in `toMySettings`; new `uploadMyPicture(file: Blob, opts?)` (through `api.upload`, `bodySerializer` building `FormData` with `file`, filename `picture.jpg`, with no `withReauth`, since the backend's description does not ask for it), `removeMyPicture(opts?)`, `reportPicture(code, reason, opts?)`. Like the other own-player writes in this feature (`updateMyPlace`, `updateMySettings`), the services call the API directly and `ProfileStore` drops an answer for an account that is gone (see Decisions); `forThisAccount` lives in the organizer feature and is not used here.
- `settings.ts`: a `PRIVACY_ROWS` entry for `picture` ("Profile picture"), `picture` in `LOCKED_BEFORE_18`; the row list the page renders filters out `picture` when `pictureRelevant` is false.
- `my-code.svelte.ts`: `picture` state and `showPicture(code, picture)`.
- `profile-store.svelte.ts`: picture state and `uploadPicture` / `removePicture` with the error copy in criterion 5, late answers dropped the way `savePlace` drops them.
- New `picture-crop.ts`: pure crop math (cover scale, clamped offsets, zoom about the center, arrow-key step) and `cropToBlob(bitmap, view, size = 1024)` drawing to a canvas and calling `toBlob('image/jpeg', 0.9)`.
- New `components/picture-crop-dialog.svelte` (or next to the other player components, following the folder's convention): the Dialog, canvas preview, pointer drag with pointer capture, arrow keys on the focusable frame (`role="img"` with a label such as "Picture position. Use the arrow keys to move it."), the native range input, Save and Cancel.
- New `profile-picture-section.svelte`: the Profile details section (criterion 2), the hidden file input behind the buttons, the remove AlertDialog.
- `profile-details.svelte`: mount the section first.
- `profile-header.svelte`: optional `picture` prop, `AvatarImage` with `AvatarFallback`.
- `player-profile.svelte`: pass the picture to the header; on another player's profile with a picture, render the Report picture button and dialog.
- New `report-picture-dialog.svelte` and its copy, modeled on `organizer-reports/components/report-organizer.svelte` and `organizer-reports/copy.ts`.
- `privacy-settings.svelte`: render the picture row only when relevant.
- `index.ts`: exports and JSDoc.

App, shell:
- `app/src/lib/ui/app-shell/nav.ts`: `AccountInfo.picture?: string` (the small URL), comment updated.
- `account-tab.svelte`, `account-menu.svelte`: `AvatarImage` when `account.picture` is set.
- `app/src/routes/+layout.svelte`: pass `myCode.picture?.small` into `account`.

App, mocks (`app/src/lib/mocks/`):
- `store.ts`, `fixtures.ts`: picture state per player, made-up images, visibility, upload rules, reports (one open report per reporter per player).
- `handlers/open.ts`: the four operations; `me/player` and `players/{code}` carry `picture` and `picture_upload_allowed`; PATCH accepts `picture_visibility` with the 13 to 17 lock.
- New `mock-pictures.ts` (or in fixtures): generated SVG images.
- `handlers/index.test.ts`: the new endpoints.

App, tests (new or extended): `picture-crop.test.ts` (node), `services.test.ts` / a new `picture-services.test.ts` with MSW (upload multipart field and filename, 403, 413, 422, 429 with Retry-After, 503, remove 204, report 201, 409, 404), `profile-store` picture tests, `profile-picture-section.svelte.test.ts`, `picture-crop-dialog.svelte.test.ts`, `report-picture-dialog.svelte.test.ts`, `profile-header` picture fallback, `account-tab`/`account-menu` picture, `privacy-picture.svelte.test.ts` (relevant vs not, locked for 13 to 17), existing privacy test literals gain the new key, `src/pwa/routing.test.ts` picture paths, mock tests for the rules, e2e `e2e/profile-picture.spec.ts` (add, crop, save, header and account tab update, change, remove; report on another player's profile; privacy row; axe on the dialogs).

Site:
- `site/public/privacy/index.html`: criterion 12.

Plans and docs:
- `plans/profile-pictures/plan.md` (this file), `plans/legal-pages/plan.md` (Version 13 entry), `app/AGENTS.md`, `app/src/lib/features/players/index.ts` JSDoc, and `app/README.md` (the mock accounts for trying pictures).

## Order of work

1. Schema: done on main by #549. Nothing to do.
2. Types and services, test first: mapping of `picture`, `picture_upload_allowed`, `picture_visibility`; `uploadMyPicture`, `removeMyPicture`, `reportPicture` with MSW tests.
3. Mocks: store, fixtures, handlers, made-up images, rules, `handlers/index.test.ts`.
4. Crop math (`picture-crop.ts`), test first in node.
5. `myCode.showPicture` and `ProfileStore` picture actions, test first.
6. Crop dialog and Profile picture section, component tests first; mount in Profile details.
7. Display: `ProfileHeader`, account tab and menu, layout wiring, with tests.
8. Profile visibility row, with tests; update existing privacy test literals.
9. Report picture dialog on another player's profile, with tests.
10. Service worker routing test for picture paths.
11. e2e spec.
12. Privacy Policy and the legal-pages entry; `pnpm build` in `site/`.
13. Docs (criterion 14).
14. Full gate, then the live drive.

## Risks

- The mocks' existing `picture: null` and `picture_upload_allowed: false` defaults (from #549) are tested by `fixtures.test.ts` and others. Giving fixtures pictures changes those expectations, so update them where the new fixtures make them false, and only there.
- Crop correctness: an off-by-one in the clamp leaves a blank edge in the exported square. The math is pure and tested at the edges (min zoom, max zoom, dragged to each edge, portrait and landscape sources, a source smaller than 1024).
- EXIF orientation: `imageOrientation: 'from-image'` is the default in current browsers; pass it explicitly. WebKit e2e is not in CI; note it.
- Showing a picture the viewer should not see: the app only shows what the API returns, and the backend checks each image request. The app adds no client-side visibility rule (hard rule 6).
- Copy that claims a live feature: the section, the switch and the report button only render when the API says there is a picture or the player may upload, so nothing new shows in production while the setting is off. The Privacy Policy says pictures are not on yet.
- Memory on phones: a large photo decoded at full size. Acceptable for one image; the bitmap is closed when the dialog closes.
- Avatar `loadingStatus` flash: bits-ui shows the fallback until the image loads, which is the wanted behavior.
- Chose not to: crop rotation, a picture in search, rankings or match views (the API does not send one), a moderator UI (admin is backend-only), and any CSP change.

## Proof

- Criterion 1: `git diff --stat origin/main -- app/src/lib/api` is empty; `pnpm api:gen` then `git diff --exit-code src/lib/api/generated` clean; `pnpm check`. Measured on `origin/main` `e79ee231`: `grep -c picture app/src/lib/api/schema/open.json` gives 40, with operations `upload_my_player_picture`, `delete_my_player_picture`, `get_player_picture` and `report_player_picture`.
- Criterion 2, 3, 4, 5: `profile-picture-section.svelte.test.ts`, `picture-crop-dialog.svelte.test.ts`, `picture-crop.test.ts`, service and store tests; e2e add, change and remove.
- Criterion 6, 7: store test for `showPicture`; header and account component tests (picture, fallback on error); e2e checks the header and the account tab show the image after Save and initials after Remove.
- Criterion 8: privacy component tests (hidden when not relevant, shown when relevant, locked for 13 to 17); e2e toggles it.
- Criterion 9: report dialog component tests (each status); e2e reports the made-up player's picture, then a second report shows the 409 text.
- Criterion 10: `src/pwa/routing.test.ts`.
- Criterion 11: mock tests and `handlers/index.test.ts`.
- Criterion 12: a grep proof red on main and green after for "Version 13", "Profile pictures", "not turned on"; `pnpm build` in `site/`; live drive of `/privacy/` in black and ivory.
- Criterion 13: gate output.
- Live drive (High: changed path plus failure and edge paths), `pnpm dev` with `PUBLIC_API_MOCK=all`, at 375px and 1280px, black and ivory: add a picture from a made-up generated PNG (portrait and landscape), drag and zoom, keyboard pan, Save, see it in the header and account tab; change it; remove it; cancel the crop; a non-image file renamed `.png` shows the decode message; a mocked 429 and 413 show their copy; the 13 to 17 fixture has no section and no Profile picture row (it has no picture and may not upload, so the row is not shown; the locked row for 13 to 17 is covered by component tests only); report another player's picture, then again for the 409; axe on Profile details, the crop dialog and the report dialog.
- Measured on `origin/main` `a8cdc5e7`: `grep -c picture app/src/lib/api/schema/open.json` gives 0; `grep -ci "picture" site/public/privacy/index.html` gives 0 (no profile picture text in the policy today). The policy's current version line is "Version 12 · Effective December 7, 2026".
- Baseline before any change, at `a8cdc5e7`: `pnpm test` in `app/` was red with timeouts (3 to 7 files, a different set each run: route tests hitting 30 s hook timeouts with `ECONNREFUSED 127.0.0.1:8000` noise, and browser tests in rankings, history view and signup age lock) while another session's backend test suite held the machine at a load average of 36 on 24 cores. The owner was told before implementation started.

## Steps

- [x] Schema (on main through #549)
- [x] Types and services
- [x] Mocks
- [x] Crop math
- [x] Stores
- [x] Crop dialog and Profile picture section
- [x] Display in headers and the account tab and menu
- [x] Profile visibility row
- [x] Report picture
- [x] Service worker test
- [x] e2e
- [x] Privacy Policy
- [x] Docs
- [x] Gate and live drive
