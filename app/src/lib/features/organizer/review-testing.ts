/** Made-up results files and previews for the tests of the review before recording. */
import type { ResultRowKind, ResultsIssue, ResultsPreview, ResultsRow } from '#lib/domain/index.js';

export const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';

export const NAME_WARNING: ResultsIssue = {
	columns: ['playerA1'],
	code: 'name_mismatch',
	message: "This name does not match the player's display name."
};
export const HELD_WARNING: ResultsIssue = {
	columns: [],
	code: 'possible_duplicate',
	message: 'This match may repeat an earlier match. It is held for review.'
};
export const DATE_ISSUE: ResultsIssue = {
	columns: ['date'],
	code: 'invalid_date',
	message: 'Enter the date as YYYY-MM-DD.'
};
export const REPEAT_ISSUE: ResultsIssue = {
	columns: [],
	code: 'duplicate_match',
	message: 'This match was already submitted as M-TEST-0001.'
};

type Line = {
	event?: string;
	date?: string;
	/** Name and ID of each slot, A1, A2, B1, B2. */
	players?: readonly (readonly [string, string] | null)[];
	/** The score cells from `teamAGame1` on. */
	scores?: readonly string[];
};

/** One line of a results file. Pat and Kit beat Mo and Ash unless it says otherwise. */
export function line({
	event = '',
	date = '2026-10-10',
	players = [
		['Pat Example', 'P-1'],
		['Kit Example', 'P-2'],
		['Mo Example', 'P-3'],
		['Ash Example', 'P-4']
	],
	scores = ['11', '7', '11', '5']
}: Line = {}): string {
	const slots = Array.from({ length: 4 }, (_, i) => players[i] ?? ['', '']).flat();
	const games = Array.from({ length: 10 }, (_, i) => scores[i] ?? '');
	return ['D', 'RALLY', event, date, ...slots, ...games].join(',');
}

export const csvOf = (...lines: string[]) => [HEADER, ...lines].join('\n');

type Result = {
	result?: ResultRowKind;
	issues?: ResultsIssue[];
	warnings?: ResultsIssue[];
	row?: number;
	sequence?: number;
};

/** The answer of a preview for a file with one header line and then these rows. */
export function previewOf(...results: Result[]): ResultsPreview {
	const rows = results.map((given, index): ResultsRow => ({
		row: index + 2,
		sequence: index + 1,
		result: 'recorded',
		match: null,
		issues: [],
		warnings: [],
		...given
	}));
	const count = (kind: ResultRowKind) => rows.filter((row) => row.result === kind).length;
	return {
		error: null,
		recorded: count('recorded'),
		duplicates: count('duplicate'),
		failed: count('failed'),
		rows
	};
}
