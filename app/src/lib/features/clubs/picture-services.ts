/**
 * The calls of a club's picture (`/api/v1/clubs/{code}/picture`): an admin's upload and removal, and
 * any player's report. Each throws an `AppError` when it fails, and an admin's call `AccountChanged`
 * when another account signed in before the answer came back.
 */
import {
	AppError,
	api as appApi,
	isAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import { loadClubs, session, takeClub } from '#lib/features/auth/index.js';
import { forThisAccount, isUnclear, readOrRefresh } from '#lib/features/organizer/index.js';
import { pictureUpload } from '#lib/features/players/index.js';
import { readAgain } from './services.js';

type ClubPicture = OpenComponents['schemas']['ClubPictureOut'];
export type ClubPictureReportReason = OpenComponents['schemas']['ClubPictureReportReason'];
export type ClubPictureReport = OpenComponents['schemas']['ClubPictureReportOut'];

/**
 * A change with no clear answer, so it may have been made. `read` says whether the clubs could be read
 * after it: the app shows the club as OPEN has it then.
 */
export class UnclearPictureChange extends AppError {
	constructor(
		error: AppError,
		readonly read: boolean
	) {
		super(error);
	}
}

/**
 * Sends a change of the picture, which needs two-factor but no recent step. Only the picture is taken
 * into the club the app has by then, because an edit of its name or place can have landed meanwhile.
 */
async function changePicture(
	club: string,
	send: () => Promise<ClubPicture | null>,
	unclear: (error: AppError) => boolean,
	options: ApiOption
): Promise<void> {
	return forThisAccount((changed) =>
		readOrRefresh(
			async () => {
				try {
					const picture = await send();
					const now = changed() ? null : session.clubFor(club);
					if (now) takeClub({ ...now, picture });
				} catch (error) {
					if (changed() || !isAppError(error) || !unclear(error)) throw error;
					throw new UnclearPictureChange(error, (await loadClubs(options)) !== null);
				}
			},
			changed,
			options,
			readAgain
		)
	);
}

/**
 * Answers to an upload that are clear, though `isUnclear` takes them for a server fault: a file that
 * is too large (413), and storage that failed (503). Nothing is kept after either.
 */
const CLEAR = new Set<number | null>([413, 503]);

/** `upload_club_picture`. */
export async function uploadClubPicture(
	club: string,
	file: Blob,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	await changePicture(
		club,
		async () => {
			const updated = await unwrap(
				api.upload.POST('/api/v1/clubs/{code}/picture', { params, ...pictureUpload(file) })
			);
			return updated.picture;
		},
		(error) => isUnclear(error) && !CLEAR.has(error.status),
		options
	);
}

/** `delete_club_picture`. It works with no picture too, and while OPEN has the club taken down. */
export async function removeClubPicture(club: string, options: ApiOption = {}): Promise<void> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	await changePicture(
		club,
		async () => {
			await unwrap(api.open.DELETE('/api/v1/clubs/{code}/picture', { params }));
			return null;
		},
		isUnclear,
		options
	);
}

/**
 * `report_club_picture`: one fixed reason, for OPEN Moderators. 409 while the account's earlier report
 * is open, 404 when it can't see the picture any more, 429 past a few a day.
 */
export async function reportClubPicture(
	club: string,
	reason: ClubPictureReportReason,
	{ api = appApi }: ApiOption = {}
): Promise<ClubPictureReport> {
	const params = { path: { code: club } };
	return unwrap(
		api.open.POST('/api/v1/clubs/{code}/picture/reports', { params, body: { reason } })
	);
}
