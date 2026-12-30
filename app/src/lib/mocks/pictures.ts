import type { components } from '../api/generated/open';
import { PICTURE_SIZES, pictureSvg, type PictureSize } from './mock-pictures';
import { isMinor } from './player-rules';
import { overDailyLimit } from './limits';
import type { MockAccount, MockPlayer, MockStore } from './store';

type Schemas = components['schemas'];

/**
 * The profile picture rules of the mock (backend ADR 0107): the upload and age rules,
 * `picture_visibility` and picture reports. They take the shared store, as `rankings.ts` does.
 * The made-up SVGs are in `mock-pictures.ts` and the handlers in `handlers/pictures.ts`.
 */

/** Picture uploads an account may send before it is throttled (a 429), a few a day. */
export const PICTURE_UPLOADS_A_DAY = 10;

/** Picture reports an account may send before it is throttled (a 429), a few a day. */
export const PICTURE_REPORTS_A_DAY = 10;

/** The largest picture file the backend takes (5 MiB). A larger body is a 413. */
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;

/** The picture file types the backend takes. Anything else is a 422. */
export const PICTURE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * A report of a player's picture: the reported player, the reason and when. `email` is the
 * account key the store keys everything by. Nothing else about the reporter is kept, and the
 * player never learns who reported them. Mock reports never close.
 */
export type MockPictureReport = {
	email: string;
	player: string;
	reason: Schemas['PictureReportReason'];
	createdAt: string;
};

/** `upload_my_player_picture`: the player with the new picture, or why there is none. */
export type PictureUploadResult =
	| { ok: true; player: MockPlayer }
	| { ok: false; kind: 'not_found' | 'forbidden' | 'too_large' | 'invalid' };

/** `report_player_picture`: the report, or why there is none. */
export type PictureReportResult =
	{ ok: true; report: MockPictureReport } | { ok: false; kind: 'not_found' | 'conflict' };

/** The picture's URLs, as `PlayerPictureOut` gives them, or null when there is none. */
export function pictureOut(player: MockPlayer): Schemas['PlayerPictureOut'] | null {
	if (!player.picture) return null;
	const base = `/api/v1/players/${player.code}/picture/${player.picture.version}`;
	return { small: `${base}/128`, large: `${base}/512` };
}

/**
 * Whether the viewer sees the player's picture: the player always sees their own, and another
 * active viewer sees it while `picture_visibility` is `signed_in`. An inactive player's
 * picture shows to no one else. There must be a picture.
 */
export function pictureShownTo(
	player: MockPlayer,
	viewer: MockAccount | undefined,
	accountByEmail: (email: string) => MockAccount | undefined
): boolean {
	if (!player.picture || viewer?.active !== true) return false;
	if (viewer.email === player.accountEmail) return true;
	const owner = player.accountEmail ? accountByEmail(player.accountEmail) : undefined;
	return owner?.active === true && player.privacy.picture_visibility === 'signed_in';
}

/**
 * `picture_upload_allowed`: false while the player is 13 to 17, and while their birth year and
 * month are not known (not whole numbers, a month outside 1 to 12, or a year before 1900).
 * The mock has no moderator block and pictures are always on.
 */
export function pictureUploadAllowed(player: MockPlayer): boolean {
	const { birthYear: year, birthMonth: month } = player;
	const known =
		year !== null &&
		month !== null &&
		Number.isInteger(year) &&
		Number.isInteger(month) &&
		month >= 1 &&
		month <= 12 &&
		year >= 1900;
	return known && !isMinor(year, month);
}

/**
 * Count a picture upload of the account and say whether it is over the day's limit. Every
 * request counts, refused or not, as ninja's throttle counts them.
 */
export function pictureUploadThrottled(store: MockStore, email: string): boolean {
	return overDailyLimit((store.state.pictureUploadRequests ??= {}), email, PICTURE_UPLOADS_A_DAY);
}

/** Count a picture report of the account and say whether it is over the day's limit. */
export function pictureReportThrottled(store: MockStore, email: string): boolean {
	return overDailyLimit((store.state.pictureReportRequests ??= {}), email, PICTURE_REPORTS_A_DAY);
}

/**
 * `upload_my_player_picture`: a new made-up picture with a new version, replacing any, so
 * the old URLs answer 404. 404 with no player, 403 while the player may not upload, 413
 * for a file over 5 MiB and 422 for a file that is not a JPEG, PNG or WebP. The mock keeps
 * nothing of the file: it draws its own picture.
 */
export function uploadPicture(
	store: MockStore,
	email: string,
	file: { size: number; type: string }
): PictureUploadResult {
	const player = store.playerOfAccount(email);
	if (!player) return { ok: false, kind: 'not_found' };
	if (!pictureUploadAllowed(player)) return { ok: false, kind: 'forbidden' };
	if (file.size > PICTURE_MAX_BYTES) return { ok: false, kind: 'too_large' };
	if (!PICTURE_TYPES.includes(file.type)) return { ok: false, kind: 'invalid' };
	player.picture = { version: `m${store.nextCounter()}` };
	return { ok: true, player };
}

/** `delete_my_player_picture`: false with no player (a 404), else true, picture or not. */
export function removePicture(store: MockStore, email: string): boolean {
	const player = store.playerOfAccount(email);
	if (!player) return false;
	player.picture = null;
	return true;
}

/**
 * `get_player_picture`: the made-up SVG of the current version in one size, or undefined
 * (a 404) for an unknown player, another version, a size the backend does not keep, and a
 * picture hidden from the viewer.
 */
export function pictureImage(
	store: MockStore,
	code: string,
	version: string,
	size: string,
	viewerEmail: string
): string | undefined {
	const player = store.playerByCode(code);
	if (!player?.picture || player.picture.version !== version) return undefined;
	if (!PICTURE_SIZES.includes(size as PictureSize)) return undefined;
	if (!pictureShownTo(player, store.accountByEmail(viewerEmail), store.accountByEmail)) {
		return undefined;
	}
	return pictureSvg(player.code, version, size as PictureSize);
}

/**
 * `report_player_picture`: a report of a picture the account sees now, by an account with a
 * player. An unknown player, no picture, a hidden picture, the account's own picture and an
 * account with no player are the same 404. A second report while the account's first on
 * that player is open is a 409.
 */
export function reportPicture(
	store: MockStore,
	email: string,
	code: string,
	reason: Schemas['PictureReportReason']
): PictureReportResult {
	const player = store.playerByCode(code);
	const reporter = store.playerOfAccount(email);
	if (!player || !reporter || reporter.code === player.code) {
		return { ok: false, kind: 'not_found' };
	}
	if (!pictureShownTo(player, store.accountByEmail(email), store.accountByEmail)) {
		return { ok: false, kind: 'not_found' };
	}
	const reports = (store.state.pictureReports ??= []);
	if (reports.some((r) => r.email === email && r.player === player.code)) {
		return { ok: false, kind: 'conflict' };
	}
	const report = { email, player: player.code, reason, createdAt: new Date().toISOString() };
	reports.push(report);
	return { ok: true, report };
}
