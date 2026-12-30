/**
 * What the pages say about a club's picture (frontend#993). It never says or hints that somebody
 * reported the picture, not even when moderators stopped the uploads.
 */
import { CLUB_TAKEN_DOWN, waitText, type AppError } from '#lib/api/index.js';
import { PICTURE_UNUSABLE, pictureThrottled } from '#lib/features/players/index.js';
import { clubProblem } from './copy.js';
import { UnclearPictureChange, type ClubPictureReportReason } from './picture-services.js';

export const PICTURE_TITLE = 'Club picture';
export const PICTURE_HINT =
	"Use the club's logo or a photo of the place, not of people. Every signed-in player can see it.";
export const PICTURE_CROP_TITLE = 'Crop the picture';
export const PICTURE_CONFIRM = {
	title: "Remove the club's picture?",
	text: "The club's initials will show in its place."
};

export const PICTURE_BLOCKED = 'OPEN Moderators have stopped picture uploads for this club.';
const TAKEN_DOWN = "OPEN took this club's page down, so you can't add or change its picture now.";
const NOT_ALLOWED =
	"You can't change this club's picture right now. You may not be an admin any more.";
const NOT_STORED = "We couldn't save the picture. Try again later.";
const UNCLEAR = "We can't tell if that worked. The club shows here as OPEN has it now.";
const UNCLEAR_UNREAD = "We can't tell if that worked. Open this page again to check.";

/** Why an upload or a removal did not go through. Only an upload has a limit of its own, for a day. */
export function pictureProblem(error: AppError, change: 'upload' | 'removal'): string {
	if (error instanceof UnclearPictureChange) return error.read ? UNCLEAR : UNCLEAR_UNREAD;
	if (error.code === CLUB_TAKEN_DOWN) return TAKEN_DOWN;
	switch (error.status) {
		case 413:
		case 422:
			return PICTURE_UNUSABLE;
		case 429:
			if (change === 'removal') break;
			return pictureThrottled(waitText(error.retryAfter ?? null));
		case 503:
			return NOT_STORED;
	}
	return clubProblem(error, NOT_ALLOWED);
}

/** Why the check before a change failed. Nothing was sent, so it says nothing about the change. */
export const notSentProblem = (error: AppError): string => clubProblem(error, NOT_ALLOWED);

/** In the order the dialog lists them. */
export const PICTURE_REPORT_REASONS: readonly {
	value: ClubPictureReportReason;
	label: string;
}[] = [
	{ value: 'sexual_content', label: 'Sexual content' },
	{ value: 'violence_or_hate', label: 'Violence or hate' },
	{ value: 'not_this_club', label: "It isn't this club" },
	{ value: 'shows_a_person', label: "It shows a person who shouldn't be in it" },
	{ value: 'other', label: 'Something else' }
];
export const PICTURE_REPORT_NOTE =
	"Your report goes to OPEN Moderators. The club's admins never learn that the picture was reported.";
export const PICTURE_ALREADY_REPORTED =
	"You already have an open report on this club's picture. OPEN Moderators will review it.";
