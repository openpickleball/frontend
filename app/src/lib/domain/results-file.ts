/**
 * A CSV results file an organizer member uploaded for an Event, and its report
 * (`ResultsFileOut`). The report gives each row's result, the match's OPEN code when there is
 * one, and issues as column names, a code and a fixed message. It never holds a name, a player ID
 * or any other cell of the file.
 */

/** The largest file the backend takes: 1 MiB. */
export const RESULTS_FILE_MAX_BYTES = 1_048_576;
/** The most match rows one file may have. */
export const RESULTS_FILE_MAX_ROWS = 1000;
/** The longest location the upload takes (the match location maximum). */
export const RESULTS_LOCATION_MAX = 200;

/** Where a file is in its processing (`ResultsFileStatus`). */
export const RESULTS_FILE_STATUSES = ['pending', 'done', 'failed'] as const;
export type ResultsFileStatus = (typeof RESULTS_FILE_STATUSES)[number];

/** One row's result (`ResultRow`). */
export const RESULT_ROWS = ['recorded', 'duplicate', 'failed'] as const;
export type ResultRowKind = (typeof RESULT_ROWS)[number];

/** An issue or warning on a row. `columns` is empty when it concerns the whole row. */
export type ResultsIssue = {
	columns: string[];
	code: string;
	message: string;
};

export type ResultsRow = {
	/** The CSV record number, as a spreadsheet numbers it for an ordinary file. */
	row: number;
	/** The row's place among the match rows. */
	sequence: number;
	result: ResultRowKind;
	/** The match's OPEN code, or null. Shown as text: the uploader may not be able to read it. */
	match: string | null;
	issues: ResultsIssue[];
	warnings: ResultsIssue[];
};

export type ResultsFile = {
	code: string;
	/** The Event's OPEN code. */
	event: string;
	status: ResultsFileStatus;
	/** The code of a file that failed as a whole, such as `bad_header`, else null. */
	error: string | null;
	recorded: number;
	duplicates: number;
	failed: number;
	gameTarget: number;
	/** Empty when the upload set none. */
	location: string;
	createdAt: string;
	processedAt: string | null;
	/** The rows processed so far, in file order. A file that failed partway keeps them. */
	rows: ResultsRow[];
};
