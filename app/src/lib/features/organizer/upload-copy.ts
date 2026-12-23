/** Every string of an Event's uploads: the list, one upload with its matches, and voiding it. */
import type { ResultsIssue, UploadSummary } from '#lib/domain/index.js';
import { MATCH_MAX_AGE_DAYS } from '#lib/domain/index.js';
import { WHOLE_ROW } from './copy.js';

export const UPLOADS_TITLE = 'Uploads';
/** Names the list in `LoadError`: "The uploads didn't load." */
export const UPLOADS_LIST = 'The uploads';
export const UPLOAD_PAGES_LABEL = 'Upload pages';
export const LOADING_UPLOADS = 'Loading uploads…';
export const NO_UPLOADS_TITLE = 'No uploads yet';
export const NO_UPLOADS_TEXT = 'Results files uploaded for this Event show here.';
export const UPLOADS_PAST_THE_END = 'There are no uploads on this page';
export const UPLOAD_CHECKING = 'Still being checked';
export const UPLOAD_FAILED = 'File failed';

/** "12 recorded, 1 duplicate, 2 failed". */
export const uploadCounts = (upload: UploadSummary) =>
	[
		`${upload.recorded} recorded`,
		upload.duplicates === 1 ? '1 duplicate' : `${upload.duplicates} duplicates`,
		`${upload.failed} failed${upload.status === 'pending' ? ' so far' : ''}`
	].join(', ');

export const UPLOAD_TITLE = 'Upload';
export const LOADING_UPLOAD = 'Loading the upload…';
export const UPLOAD_NOT_FOUND = "We couldn't find this upload in this Event.";
export const UPLOAD_LOAD_ERROR = "We couldn't load this upload.";
export const uploadedAt = (when: string) => `Uploaded ${when}`;
export const UPLOAD_STILL_CHECKING = 'This file is still being checked.';
export const UPLOAD_STILL_CHECKING_TEXT = 'You see the rows checked so far.';

export const WHEN_CHECKED = 'When the file was checked';
export const MATCHES_NOW = 'Its matches now';
export const REPORT_LINK = 'Report';
/** The results file report's link to its upload. */
export const SEE_UPLOAD = "See this upload's matches";

export const UPLOAD_MATCHES_TITLE = 'Matches';
export const UPLOAD_MATCHES_LABEL = 'Matches of this upload';
export const NO_RECORDED_MATCHES = 'This upload recorded no matches.';
export const NO_MATCHES_YET = 'No matches recorded yet.';

export const FAILED_ROWS_TITLE = 'Rows that failed';
export const FAILED_ROWS_LIST = 'The failed rows';
export const LOADING_FAILED_ROWS = 'Loading the failed rows…';
export const failedRow = (row: number) => `Row ${row}`;
export const failedForUploader = (count: number) =>
	`${count === 1 ? '1 row' : `${count} rows`} failed. Only the member who uploaded the file can see why.`;

/** One reason of a row: the columns it is about, then the reason. */
export const issueText = (item: ResultsIssue) =>
	`${item.columns.length > 0 ? item.columns.join(', ') : WHOLE_ROW}: ${item.message}`;

// Voiding a whole upload.

const matchCount = (count: number) => (count === 1 ? '1 match' : `${count} matches`);

export const VOID_UPLOAD = 'Void this upload';
export const VOID_UPLOAD_TEXT = 'Use this when the wrong file was uploaded.';
export const UPLOADS_CLOSED =
	'This Event ended more than 30 days ago, so its uploads can no longer be voided.';
export const TRIAL_LEAVES_NONE =
	'Your organizer is in its trial, so only matches waiting for confirmation can be voided. This upload has none.';
export const OWN_DISPUTES_LEFT =
	'You played in the matches that are left and they are disputed, so another member of your organizer has to void them.';
export const VOID_CHECKING = 'Checking whether this upload is being voided…';
export const VOID_UNKNOWN = "We couldn't check whether this upload is being voided.";

export const VOID_UPLOAD_TITLE = 'Void this upload?';
export const voidUploadMeans = (count: number, when: string) =>
	`This voids up to ${matchCount(count)} from the file uploaded ${when}. Voided matches don't count, and their players are told.`;
/** For a file still being checked, which can have more matches than the page shows. */
export const voidSoFarMeans = (when: string) =>
	`This voids the matches recorded so far from the file uploaded ${when}. Voided matches don't count, and their players are told.`;
export const VOID_WHILE_CHECKING =
	'The file is still being checked. No more of its rows will be recorded once the void starts.';
export const VOID_IN_TRIAL =
	"Your organizer is in its trial. Only matches still waiting for confirmation are voided, and you can't correct any.";
/** `correctable` is false in the trial, where no match can be corrected. */
export function tooOldNote(count: number, correctable: boolean): string {
	const one = count === 1;
	const old = `${count} of these matches ${one ? 'was' : 'were'} played more than ${MATCH_MAX_AGE_DAYS} days ago, so you can't upload ${one ? 'it' : 'them'} again.`;
	if (!correctable) return old;
	return `${old} If the ${one ? 'match' : 'matches'} took place, correct ${one ? 'it' : 'them'} instead.`;
}
export const VOID_THEN_UPLOAD =
	'Wait until the void has finished before you upload the right file. Matches uploaded sooner can be taken for duplicates.';
export const VOID_UPLOAD_SUBMIT = 'Void the upload';

export const VOID_NOT_FOUND =
	"You can't void this upload. Its Event may have been deleted, or you may no longer manage it.";
export const ALREADY_VOIDING =
	'This upload is already being voided. Close this to see how far it is.';
export const VOID_NOT_SENT = "The void wasn't sent. Check your connection, then try again.";
export const MAYBE_STARTED =
	"We can't tell if the void started. Reload this page before you try again.";

export const VOIDING = "Voiding this upload's matches…";
export const voidDone = (done: number, total: number) => `${done} of ${matchCount(total)} done.`;
export const VOID_STALLED = 'This is taking longer than usual. Check again in a minute.';
export const VOID_READ_ERROR = "We couldn't read how far it is.";
export const voidFinished = (when: string) => `The void finished ${when}`;
export const matchesVoided = (count: number) => `${matchCount(count)} voided.`;
export const voidedBefore = (count: number) =>
	`${count} ${count === 1 ? 'was' : 'were'} voided before.`;
export const leftAsIs = (count: number) =>
	`${count} ${count === 1 ? 'was left as it is' : 'were left as they are'}. That can happen when a match is or was disputed and the member who voided the upload played in it (another member can void it), when a match from your organizer's trial no longer waits for confirmation, or when the 30 days after the Event ended during the void.`;
export const CORRECTED_STAND = 'These matches replaced one that was voided, and they still stand:';
/** "You can upload the right file now.", with the middle as the link to the Event's upload form. */
export const UPLOAD_NOW = ['You can', 'upload the right file', 'now.'] as const;
