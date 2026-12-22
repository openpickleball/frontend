/** Every string of an Event's uploads: the list, one upload with its matches, and voiding it. */
import type { ResultsIssue, UploadSummary } from '#lib/domain/index.js';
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

export const FAILED_ROWS_TITLE = 'Rows that failed';
export const FAILED_ROWS_LIST = 'The failed rows';
export const LOADING_FAILED_ROWS = 'Loading the failed rows…';
export const failedRow = (row: number) => `Row ${row}`;
export const failedForUploader = (count: number) =>
	`${count === 1 ? '1 row' : `${count} rows`} failed. Only the member who uploaded the file can see why.`;

/** One reason of a row: the columns it is about, then the reason. */
export const issueText = (item: ResultsIssue) =>
	`${item.columns.length > 0 ? item.columns.join(', ') : WHOLE_ROW}: ${item.message}`;
