/** Every string of the review before a results file is recorded. */
import type { ResultsPreview } from '#lib/domain/index.js';

const rowCount = (count: number) => (count === 1 ? '1 row' : `${count} rows`);

/** The upload form's button. It checks the file and records nothing. */
export const CHECK_FILE = 'Check the file';
/** What the form says first, before the notes of the file itself. */
export const CHECK_FIRST = 'You see every match in the file before anything is recorded.';
export const CHANGED_WHILE_CHECKING =
	'You changed the file or an option while it was being checked. Check it again.';

export const REVIEW_TITLE = 'Check your matches';
export const NOTHING_RECORDED = 'Nothing is recorded yet.';
export const REVIEW_FILE = 'File';
/** In place of the matches, when the file's rows and the answer's don't line up. */
export const NOT_LINED_UP =
	"We can't show the matches in this file, only each row's number and result. Open the file to see which match a row is.";

export const TABS_LABEL = 'Rows by result';
export type ReviewTab = 'ready' | 'recorded' | 'failed';
/** The tabs in order, each with what it is called, how many rows it has, and what it says with none. */
export const REVIEW_TABS = [
	{
		id: 'ready',
		label: 'Ready',
		count: (preview: ResultsPreview) => preview.recorded,
		empty: 'No row is ready to be recorded.'
	},
	{
		id: 'recorded',
		label: 'Already recorded',
		count: (preview: ResultsPreview) => preview.duplicates,
		empty: 'No row is already recorded.'
	},
	{
		id: 'failed',
		label: "Can't record",
		count: (preview: ResultsPreview) => preview.failed,
		empty: 'No row failed the check.'
	}
] as const satisfies readonly {
	id: ReviewTab;
	label: string;
	count: (preview: ResultsPreview) => number;
	empty: string;
}[];
export const tabName = (label: string, count: number) => `${label} (${count})`;
export const onlyWarned = (count: number) => `Only rows with a warning (${count})`;
export const rowNumber = (row: number) => `Row ${row}`;

/** A row's badge, by its result, and by the code of a warning. */
export const READY = 'Ready';
export const ALREADY_RECORDED = 'Already recorded';
export const CANT_RECORD = "Can't record";
export const WARNING_BADGES: Record<string, string> = {
	name_mismatch: 'Check name',
	possible_duplicate: 'Would be held'
};
export const WARNING_OTHER = 'Check this row';

export const NO_PLAYER = 'No player';
export const NO_DATE = 'No date';
export const NO_SCORES = 'No scores';
/** Stands for one empty score. */
export const EMPTY_SCORE = '?';

/** The bar under the rows. */
export const BAR_LABEL = 'Record or cancel';
export const recordMatches = (count: number) =>
	count === 1 ? 'Record 1 match' : `Record ${count} matches`;
export const CANCEL = 'Cancel';
export const leftOut = (count: number) =>
	count === 0 ? 'No rows will be left out.' : `${rowCount(count)} will be left out.`;
export const NOTHING_TO_RECORD = 'This file has nothing to record.';

export const MAYBE_RECORDED =
	"We can't tell if your matches were recorded. Cancel, then look under Uploads before you try again.";
/** The same once the Event takes no more files, when the way out is Back to Organize. */
export const MAYBE_RECORDED_CLOSED =
	"We can't tell if your matches were recorded. Open this Event again from Organize, then look under Uploads.";
