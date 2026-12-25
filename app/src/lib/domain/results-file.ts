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

/**
 * What an upload of a file would do now, with nothing recorded (`ResultsPreviewOut`). `error` is
 * the code of a file that would fail as a whole, which has no rows. `match` is null on a row that
 * would be recorded, and on a duplicate of an earlier row of the same file.
 */
export type ResultsPreview = {
	error: string | null;
	recorded: number;
	duplicates: number;
	failed: number;
	rows: ResultsRow[];
};

/**
 * A results file as every member of its Event's organizer sees it (`ResultsFileSummaryOut`): no
 * rows. `canReadReport` is true for the member who uploaded it. A pending file counts the rows so
 * far.
 */
export type UploadSummary = {
	code: string;
	status: ResultsFileStatus;
	/** The code of a file that failed as a whole, else null. */
	error: string | null;
	createdAt: string;
	processedAt: string | null;
	recorded: number;
	duplicates: number;
	failed: number;
	canReadReport: boolean;
};

/** Whether the void of a whole results file still runs (`ResultsFileVoidStatus`). */
export const UPLOAD_VOID_STATUSES = ['running', 'finished'] as const;
export type UploadVoidStatus = (typeof UPLOAD_VOID_STATUSES)[number];

/**
 * How far the latest void of a results file is, by any member (`ResultsFileVoidOut`). Each of the
 * `total` matches ends as `voided`, `alreadyVoided` or `refused`, which the void left as it was.
 */
export type UploadVoid = {
	status: UploadVoidStatus;
	total: number;
	voided: number;
	alreadyVoided: number;
	refused: number;
	/** The matches that replaced a voided one of the file and still stand, in the file's order. */
	correctedMatches: string[];
	/** Tells one void of a file from the next. */
	createdAt: string;
	finishedAt: string | null;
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
	winBy: number;
	/** Null when the upload set no cap. */
	scoreCap: number | null;
	/** Empty when the upload set none. */
	location: string;
	createdAt: string;
	processedAt: string | null;
	/** The rows processed so far, in file order. A file that failed partway keeps them. */
	rows: ResultsRow[];
};
