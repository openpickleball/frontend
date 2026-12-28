# Become an organizer and apply for verification (issue #424)

**Status:** done

## Goal

A player can create an organizer in the app and, as its admin, apply for verification, read the automated checks and answer a moderator's question. Today the app lists a player's organizers and says an unverified one is waiting, but there is no way in the app to create one or to apply (backend ADR 0054, ADR 0064).

A moderator decides. No copy promises verification or a time frame. The backend enforces every limit (hard rule 6): the app only shows what it answered.

## Steps

- [x] Mocks of every screen and state, approved by the maintainer before building.
- [x] PR 1 (`Part of #424`): the "Become an organizer" row in Settings > Help and about, for every signed-in player, and `/organizer/new` with the create form (`create_organizer`). Mock handler, unit, component and e2e tests.
- [x] PR 2 (`Closes #424`): `/organizer/verification/[code]` with the application form (`request_organizer_verification`), the request with its checks and Check again (`get_organizer_verification_request`, `check_organizer_verification_request`), the moderator's question with its answer-by date, and the answer (`update_organizer_verification_request`). Admin-only Apply and See request buttons on the Events callouts. Two-factor prompts, 409 and 429.
- [x] PR 3 (`Closes #752`): "Withdraw this request", the last section of the request page (`withdraw_organizer_verification_request`): a confirm dialog, a recent two-factor step through `withReauth`, a toast, and the application form again. The 429 on sending a new request says only a few a day. Mocks approved by the maintainer first.

## Decisions

- 2026-12-04, maintainer: the entry point is a "Become an organizer" row in Settings > Help and about, as #270 lists, for every signed-in player, members too (an account may create more than one organizer). It opens `/organizer/new`, which belongs to Settings in the nav.
- 2026-12-04, maintainer: the application lives at `/organizer/verification/[code]`, beside `/organizer/events/[code]` and `/organizer/results-files/[code]`. It shows the form when no request is open, and the request when one is.
- 2026-12-04, maintainer: the Events page's callout for an unverified organizer gets an Apply or See request button for an admin only. Hiding it is display only.
- 2026-12-04, maintainer: the form's intro says OPEN checks the links to help the moderator, and a moderator decides. It never says nothing is checked.
- 2026-12-04, maintainer: 409s are mapped by operation, since their texts carry no code. After Check again the app reads the request again shortly after, because the checks run in the background.
- 2026-12-04: creating needs no two-factor (the backend's rule), so the create page has no two-factor prompt. Every admin action on the organizer does.
- 2026-12-04: after a create, the app reads the memberships again and goes to Events, where the new organizer shows as waiting. PR 2 sends it to the application instead (done).
- Backend gaps (no endpoint returns the submitted form, so answering means retyping it; the request does not say whether it has a website) and the Privacy Policy wording are tracked in separate issues by the maintainer.
- 2026-12-04: the Events callout for an unverified organizer says "isn't verified yet" until a request is open, then "is waiting for verification". An admin gets Apply or See request on it; display only.
- 2026-12-04: the application's club field looks the code up (`get_club`) so the admin sees the club's name before sending. An unknown code is not added.
- 2026-12-04: after a create, the app goes to the application. An admin without two-factor sees the prompt to set it up in place of the form, and the app reads nothing.
- 2026-12-04: after sending, or Check again, the app reads the request up to three times, 1.5 seconds apart, until the listing check has a new time. The backend runs the checks in the background.
- 2026-12-21, maintainer (#752): the withdraw control is the last Section on the request page, away from Answer by updating the form. The confirm says moderators stop reviewing, that OPEN keeps the closed request, and, only while a moderator's question is open, that the question needs no answer. It never says what moderators see, and never a number for the daily limit: "only a few a day for each organizer", shared by its admins, with the wait from Retry-After on a 429. The result is a toast only. A 404 says the request isn't open any more and reads it again on close. Any admin can withdraw. The button was built before the backend release that has the operation reached production, so the PR waits for that release before it merges.
- 2026-12-28, maintainer (#994, `994-not-verified-notice.md`): the "isn't verified yet" notice and its Apply button move from Events to the organizer's row in Your organizers. This replaces the two decisions of 2026-12-04 on where Apply is. The notice of an open request stays in Events, with See request. When no organizer is verified and none has an open request, one line in Events says why there is no New Event, in its place. The withdraw confirm says that the organizer stays in Your organizers, and nothing else about it changes.
- 2026-12-28, maintainer (#994, `994-close-organizer.md`): an admin can close an organizer that isn't verified and has no open request, for good, from its row in Your organizers and from the application page right after a withdrawal. The dialog says first that a close is permanent, then what goes and what OPEN keeps, with no box to type the name in. The backend decides, also about an Event or a platform the organizer has. The two limits on verification requests and checks now say that they hold for each organizer and each account. This replaces "only a few a day for each organizer" in the 429 text of 2026-12-21; the withdraw confirm keeps its words.
