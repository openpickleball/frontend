import type { components } from '../api/generated/open';
import { changeableClub, clubOut, managedClub, readableClub } from './clubs';
import { overDailyLimit } from './limits';
import { PICTURE_SIZES, pictureSvg, type PictureSize } from './mock-pictures';
import { PICTURE_MAX_BYTES, PICTURE_TYPES } from './pictures';
import type { MockStore } from './store';

type Schemas = components['schemas'];
type Reason = Schemas['ClubPictureReportReason'];

/**
 * The rules of a club's picture in the mock (backend#885): an admin's upload and removal, who sees it,
 * and the report. They take the shared store, as `clubs.ts` does. The made-up SVGs are in
 * `mock-pictures.ts` and the handlers in `handlers/club-pictures.ts`.
 */

/** Picture uploads an account may send for its clubs before it is throttled (a 429), in a day. */
export const CLUB_PICTURE_UPLOADS_A_DAY = 10;
/** Reports of clubs' pictures an account may send before it is throttled (a 429), in a day. */
export const CLUB_PICTURE_REPORTS_A_DAY = 5;

/** An open report of a club's picture to OPEN Moderators. Mock reports never close. */
export type MockClubPictureReport = {
	email: string;
	club: string;
	reason: Reason;
	createdAt: string;
};

export type ClubPictureRefusal =
	| 'not_found'
	| 'club_taken_down'
	| 'picture_upload_blocked'
	| 'too_large'
	| 'invalid'
	| 'picture_report_exists';
type Result<T, K extends ClubPictureRefusal> = { ok: true; value: T } | { ok: false; kind: K };

/** Count an upload request and say whether it is past the account's limit of a day. */
export const clubPictureUploadThrottled = (store: MockStore, email: string): boolean =>
	overDailyLimit((store.state.clubPictureUploadRequests ??= {}), email, CLUB_PICTURE_UPLOADS_A_DAY);

/** The same for a report. */
export const clubPictureReportThrottled = (store: MockStore, email: string): boolean =>
	overDailyLimit((store.state.clubPictureReportRequests ??= {}), email, CLUB_PICTURE_REPORTS_A_DAY);

/**
 * `upload_club_picture`, after the limit, the form and two-factor: a new made-up picture with a new
 * version, so the old addresses answer 404. The mock keeps nothing of the file.
 */
export function uploadClubPicture(
	store: MockStore,
	email: string,
	code: string,
	file: { size: number; type: string }
): Result<Schemas['ClubOut'], Exclude<ClubPictureRefusal, 'picture_report_exists'>> {
	const changeable = changeableClub(store, email, code);
	if (!changeable.ok) return changeable;
	const club = changeable.value;
	if (club.pictureBlocked) return { ok: false, kind: 'picture_upload_blocked' };
	if (file.size > PICTURE_MAX_BYTES) return { ok: false, kind: 'too_large' };
	if (!PICTURE_TYPES.includes(file.type)) return { ok: false, kind: 'invalid' };
	club.picture = { version: `c${store.nextCounter()}` };
	return { ok: true, value: clubOut(club) };
}

/**
 * `delete_club_picture`, after two-factor. False is a 404. It works with no picture too, and while
 * the club is taken down or its uploads are blocked.
 */
export function removeClubPicture(store: MockStore, email: string, code: string): boolean {
	const club = managedClub(store, email, code);
	if (!club) return false;
	club.picture = null;
	return true;
}

/** `get_club_picture`: the SVG of the current version for whoever may read the club, or a 404. */
export function clubPictureImage(
	store: MockStore,
	email: string,
	code: string,
	version: string,
	size: string
): string | undefined {
	const club = readableClub(store, email, code);
	if (!club?.picture || club.picture.version !== version) return undefined;
	if (!PICTURE_SIZES.includes(size as PictureSize)) return undefined;
	return pictureSvg(club.code, version, size as PictureSize);
}

/**
 * `report_club_picture`, after the limit and the schema: one 404 for an unknown club, one taken down
 * (but for its own admins), no picture and an account with no player. Then a 409 while the account's
 * first is open.
 */
export function reportClubPicture(
	store: MockStore,
	email: string,
	code: string,
	reason: Reason
): Result<MockClubPictureReport, 'not_found' | 'picture_report_exists'> {
	const club = readableClub(store, email, code);
	if (!club?.picture || !store.playerOfAccount(email)) return { ok: false, kind: 'not_found' };
	const reports = (store.state.clubPictureReports ??= []);
	if (reports.some((r) => r.email === email && r.club === club.code)) {
		return { ok: false, kind: 'picture_report_exists' };
	}
	const report = { email, club: club.code, reason, createdAt: new Date().toISOString() };
	reports.push(report);
	return { ok: true, value: report };
}
