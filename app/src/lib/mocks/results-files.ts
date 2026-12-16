import type { components } from '../api/generated/open';
import { looseCode } from './codes';
import type { CsvMatch } from './results-csv';
import type { MockStore } from './store';

type Schemas = components['schemas'];
type ResultsFileOut = Schemas['ResultsFileOut'];
type ResultsRowOut = Schemas['ResultsRowOut'];

/**
 * The CSV results files of the mock (`create_results_file`, `get_results_file` in
 * `apps/matches/api.py`): their shape and how the API shows them. The upload itself stays in
 * `store.ts` (`createResultsFile`), because it records matches with the match rules there. The
 * handlers are in `handlers/events.ts`.
 */

/**
 * A CSV results file and its report, worked out at upload (`results-csv.ts`). `reads` counts the
 * uploader's reads: the first shows it pending, part way through, and later ones show it done.
 * `recorded` keys each recorded row's match, so a later upload of the same match is a duplicate.
 */
export type MockResultsFile = {
	code: string;
	event: string;
	uploader: string;
	gameTarget: number;
	location: string;
	createdAt: string;
	processedAt: string;
	reads: number;
	status: 'done' | 'failed';
	error: string | null;
	rows: ResultsRowOut[];
	/** `body` is the row as `create_match` takes a match. Older snapshots have none. */
	recorded: { key: string; match: string; body?: CsvMatch }[];
};

/** A results upload's refusal after the form checks: the step-up (403), 404 and 413. */
export type ResultsUploadResult =
	| { ok: true; file: MockResultsFile }
	| { ok: false; kind: 'reauthenticate' | 'not_found' | 'too_large' };

/**
 * The file as the API sends it: `accepted` is the 202, pending with no row processed yet;
 * `pending` is the first read, part way through; `done` is every row.
 */
export function resultsFileOut(
	file: MockResultsFile,
	stage: 'accepted' | 'pending' | 'done'
): ResultsFileOut {
	const pending = stage !== 'done';
	const rows =
		stage === 'accepted'
			? []
			: stage === 'pending'
				? file.rows.slice(0, Math.floor(file.rows.length / 2))
				: file.rows;
	const count = (result: ResultsRowOut['result']) =>
		rows.filter((row) => row.result === result).length;
	return {
		code: file.code,
		event: file.event,
		status: pending ? 'pending' : file.status,
		error: pending ? null : file.error,
		recorded: count('recorded'),
		duplicates: count('duplicate'),
		failed: count('failed'),
		game_target: file.gameTarget,
		win_by: 2,
		score_cap: null,
		location: file.location,
		created_at: file.createdAt,
		processed_at: pending ? null : file.processedAt,
		rows: structuredClone(rows)
	};
}

/** The uploader's read of a file: pending the first time. Null for anyone else (404). */
export function readResultsFile(
	store: MockStore,
	email: string,
	code: string
): ResultsFileOut | null {
	const file = store.state.resultsFiles?.find((f) => looseCode(f.code) === looseCode(code));
	if (!file || file.uploader !== email) return null;
	file.reads += 1;
	return resultsFileOut(file, file.reads === 1 ? 'pending' : 'done');
}
