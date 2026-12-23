/**
 * Just enough CSV reading for a results file before it is recorded: how many match rows it has,
 * and each row's cells for the review. It reads and numbers records the way the backend's
 * `parse_results_csv` does (`docs/csv-format.md`).
 * A quoted cell may hold commas, doubled quotes and line breaks. A quote inside a cell that does
 * not start with one is part of the cell. Line endings may be CRLF or LF, and a byte order mark
 * is dropped. The backend checks the file again: this never decides what is valid.
 */

/** The records of `text`, each a list of cells. A record with no cells is never returned. */
export function csvRecords(text: string): string[][] {
	const records: string[][] = [];
	let record: string[] = [];
	let cell = '';
	let quoted = false;
	let atCellStart = true;
	const body = text.startsWith('\uFEFF') ? text.slice(1) : text;

	const endCell = () => {
		record.push(cell);
		cell = '';
		atCellStart = true;
	};
	const endRecord = () => {
		endCell();
		records.push(record);
		record = [];
	};

	for (let i = 0; i < body.length; i++) {
		const char = body[i];
		if (quoted) {
			if (char !== '"') cell += char;
			else if (body[i + 1] === '"') {
				cell += '"';
				i++;
			} else quoted = false;
			continue;
		}
		if (char === '"' && atCellStart) {
			quoted = true;
			atCellStart = false;
		} else if (char === ',') {
			endCell();
		} else if (char === '\r' || char === '\n') {
			if (char === '\r' && body[i + 1] === '\n') i++;
			endRecord();
		} else {
			cell += char;
			atCellStart = false;
		}
	}
	// A file without a trailing newline still ends its last record, even one quoted empty cell
	// (`""`), which the backend's `csv.reader` reads as a record.
	if (!atCellStart || record.length > 0) endRecord();
	return records;
}

/**
 * The characters the backend's `_is_blank` (`apps/matches/csv_format.py`) strips: Python's
 * `str.strip()`, which removes `str.isspace()` characters. That is not JavaScript's `trim()`:
 * Python also strips \x1c to \x1f and \x85, and does not strip a byte order mark (\uFEFF).
 */
const BLANK_CHARS = [
	'\t\n\v\f\r',
	'\x1c\x1d\x1e\x1f',
	' \x85\xa0\u1680',
	'\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a',
	'\u2028\u2029\u202f\u205f\u3000'
].join('');

const BLANK = new Set(BLANK_CHARS);

/** `text` without the blank characters around it, as Python's `str.strip()` gives it. */
export function strip(text: string): string {
	let start = 0;
	let end = text.length;
	while (start < end && BLANK.has(text[start])) start++;
	while (end > start && BLANK.has(text[end - 1])) end--;
	return text.slice(start, end);
}

/** True when every cell holds only blank characters, as the backend's `_is_blank` decides. */
export const isBlank = (record: readonly string[]): boolean =>
	record.every((cell) => strip(cell) === '');

/**
 * A match row of a results file, numbered as the backend's `CsvMatch`: `row` counts every record
 * of the file from 1, blank ones too, and `sequence` counts the match rows from 1. The cells are
 * stripped. A short row has fewer of them than the header.
 */
export type MatchRecord = { row: number; sequence: number; cells: string[] };

/** The match rows of a results file: the records that are not blank, after the header. */
export function matchRecords(text: string): MatchRecord[] {
	return csvRecords(text)
		.map((record, index) => ({ row: index + 1, record }))
		.filter(({ record }) => !isBlank(record))
		.slice(1)
		.map(({ row, record }, index) => ({ row, sequence: index + 1, cells: record.map(strip) }));
}

/** How many match rows a results file has. */
export const countMatchRows = (text: string): number => matchRecords(text).length;
