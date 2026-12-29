/**
 * The organizer area: an organizer member's Events. The `/organizer` page, named Organize, also shows
 * the disputes the member may settle, from `features/matches` (`OrganizerDisputes`), and a club
 * admin's clubs, from `features/clubs`, which uses this feature and never the other way. The only file
 * other code imports from this feature.
 *
 * - `OrganizerEvents`: the Events section of `/organizer`, for members. The route's `load` decides
 *   who gets the page (`session.canOrganize`).
 * - `PAGE_TITLE`: the page's title, "Organize". `EVENTS_TITLE` names its Events section.
 * - `ListUnread`: in place of the memberships or the clubs when they could not be read.
 * - `pageFromSearch`: `?page=` from the address, as on the Matches page.
 * - `EventPage`: the `/organizer/events/{code}` page body, the Event, its results upload form
 *   and the review of a chosen file.
 * - `EventMatches`: the Event page's Matches section, above its form. Its route passes both to `EventPage`.
 * - `EventUploads`: the Event page's Uploads section, below its form. `UploadPage`: the
 *   `/organizer/events/{code}/uploads/{file}` page body, one upload with its matches as they stand
 *   now. `upload-copy.ts` has the strings of both.
 * - `EventMatchPage`: the `/organizer/events/{code}/matches/{match}` page body, one match for the
 *   Event's organizer. `change-window.ts` says when its matches can change.
 * - `EventMatchCorrectPage` (`…/matches/{match}/correct`) and `EventMatchAddPage` (`…/matches/new`):
 *   the record form in its `organizer` mode. `event-match-answers.ts` hands the answer to the
 *   match's page, in memory only. `event-match-problem.ts` words each refusal of a change.
 * - `CreateOrganizer`: the `/organizer/new` page body, "Become an organizer", for any signed-in
 *   player. `BECOME_ORGANIZER` and its hint name the Settings row that links to it.
 * - `VerificationPage`: the `/organizer/verification/{code}` page body: the application form, or the
 *   open request with its checks, and a moderator's question to answer. Admins only, as display.
 * - `PlatformsPage`: the `/organizer/platforms/{code}` page body: the platforms that may act for the
 *   organizer, and an admin's grant and removal. `YourOrganizers`: the last section for members on Organize, one
 *   row per membership with the links to its pages, an admin's Rename, and the notice of one that isn't
 *   verified and has no open request, with Apply and Close organizer for an admin. `close-copy.ts` has
 *   the text of a close.
 * - `AcceptInvite`: the card of `/organizer/invites/{key}`, the link in an invite's email. Only a
 *   press accepts.
 * - `MembersPage`: the `/organizer/members/{code}` page body: an admin sees the members, invites by
 *   email, changes roles and removes members. `members-copy.ts` has its strings.
 * - `ResultsFilePage`: the `/organizer/results-files/{code}` page body, the upload's report. It
 *   reads the file again while the backend checks it, and stops when the account leaves.
 *
 * Club admins have the same kind of pages (`features/clubs`), so this also gives them `ListPage` with
 * its `DoneNotice` and `TwoFactorNeeded`, the trail, and the helpers that keep a call to the account
 * that sent it (`forThisAccount`, `readOrRefresh`, `stepUp`). `InviteCard` and `acceptOnce` are the
 * accept of an invite of either kind.
 *
 * Display only: the backend decides who may manage an Event, and answers 403 or 404 otherwise.
 */
export { default as OrganizerEvents } from './components/organizer-events.svelte';
export { default as EventPage } from './components/event-page.svelte';
export { default as EventMatches } from './components/event-matches.svelte';
export { default as EventUploads } from './components/event-uploads.svelte';
export { default as UploadPage } from './components/upload-page.svelte';
export { default as EventMatchPage } from './components/event-match-page.svelte';
export { default as EventMatchCorrectPage } from './components/event-match-correct-page.svelte';
export { default as EventMatchAddPage } from './components/event-match-add-page.svelte';
export { default as ResultsFilePage } from './components/results-file-page.svelte';
export { default as VerificationPage } from './components/verification-page.svelte';
export { default as PlatformsPage } from './components/platforms-page.svelte';
export { default as AcceptInvite } from './components/accept-invite.svelte';
export { default as MembersPage } from './components/members-page.svelte';
export { default as ListUnread } from './components/list-unread.svelte';
export { default as YourOrganizers } from './components/your-organizers.svelte';
export { default as CreateOrganizer } from './components/create-organizer.svelte';
export {
	BECOME_ORGANIZER,
	BECOME_ORGANIZER_HINT,
	EVENTS_TITLE,
	ORGANIZERS_ERROR,
	PAGE_TITLE
} from './copy.js';
export { ListPage } from './list-page.svelte.js';
export { default as DoneNotice } from './components/done-notice.svelte';
export { default as InviteCard } from './components/invite-card.svelte';
export { default as TwoFactorNeeded } from './components/two-factor-needed.svelte';
export { organizerTrail } from './trail.js';
export {
	EMAIL,
	EMAIL_REFUSED,
	ENTER_EMAIL,
	INVITED_TEXT,
	INVITED_TITLE,
	INVITE_MEANS,
	INVITE_TITLE,
	LEAVE,
	NO_NAME,
	NO_PLAYER,
	REMOVE,
	SEND_INVITE,
	YOU
} from './members-copy.js';
export { formatDay } from './verification-format.js';
export {
	AccountChanged,
	acceptOnce,
	forThisAccount,
	isUnclear,
	looseCode,
	readOrRefresh,
	stepUp
} from './services.js';
export { pageFromSearch } from '#lib/features/matches/index.js';
