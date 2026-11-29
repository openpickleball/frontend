/**
 * Just enough CSV reading for the results upload's client check: how many match rows a file
 * has, read the way the backend's `parse_results_csv` reads records (`docs/csv-format.md`).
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

const isBlank = (record: readonly string[]): boolean => record.every((cell) => !cell.trim());

/** The match rows of a results file: the records that are not blank, after the header. */
export function countMatchRows(text: string): number {
	const filled = csvRecords(text).filter((record) => !isBlank(record));
	return Math.max(0, filled.length - 1);
}
