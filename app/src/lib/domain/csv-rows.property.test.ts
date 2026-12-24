import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { countMatchRows, csvRecords, isBlank } from './csv-rows';

/**
 * One character, often one CSV gives a meaning to (a quote, a comma, a line break, a byte order
 * mark, a space), else any Unicode character. Plain binary strings almost never hold these.
 */
const csvChar = fc.oneof(
	fc.constantFrom('"', ',', '\n', '\r', '\uFEFF', ' '),
	fc.string({ unit: 'binary', minLength: 1, maxLength: 1 })
);
/** Any text, rich in CSV's special characters. */
const csvText = fc.string({ unit: csvChar });
/** Any cell, including commas, quotes, line breaks, a byte order mark and other Unicode. */
const cell = csvText;
/** A record has at least one cell: `csvRecords` never returns an empty one. */
const records = fc.array(fc.array(cell, { minLength: 1, maxLength: 6 }), { maxLength: 8 });

const quote = (value: string): string => `"${value.replaceAll('"', '""')}"`;

type Layout = { eol: '\n' | '\r\n'; bom: boolean; trailingEol: boolean };
const layout: fc.Arbitrary<Layout> = fc.record({
	eol: fc.constantFrom<'\n' | '\r\n'>('\n', '\r\n'),
	bom: fc.boolean(),
	trailingEol: fc.boolean()
});

/** `rows` as CSV with every cell quoted, the way a careful spreadsheet export writes it. */
function writeCsv(rows: readonly string[][], { eol, bom, trailingEol }: Layout): string {
	const lines = rows.map((row) => row.map(quote).join(','));
	const body = lines.join(eol) + (trailingEol && lines.length > 0 ? eol : '');
	return (bom ? '\uFEFF' : '') + body;
}

/**
 * The characters the backend treats as blank: what Python's `str.strip()` removes in
 * `_is_blank` (`apps/matches/csv_format.py`), listed by code point. Not JavaScript's `trim()`:
 * it adds \x1c to \x1f and \x85 and leaves out the byte order mark (\uFEFF).
 */
const BACKEND_BLANK = new Set(
	[
		...[0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680],
		...Array.from({ length: 11 }, (_, i) => 0x2000 + i),
		...[0x2028, 0x2029, 0x202f, 0x205f, 0x3000]
	].map((code) => String.fromCharCode(code))
);

describe('csvRecords', () => {
	it('never throws for any text', async () => {
		await fc.assert(
			fc.property(csvText, (text) => {
				csvRecords(text);
			})
		);
	});

	it('reads back any records written with every cell quoted', async () => {
		await fc.assert(
			fc.property(records, layout, (rows, how) => {
				expect(csvRecords(writeCsv(rows, how))).toEqual(rows);
			}),
			{
				// Found by this property: a last record of one quoted empty cell and no trailing
				// newline (`""`) was dropped. The backend's `csv.reader` reads it as one record.
				examples: [[[['']], { eol: '\n', bom: false, trailingEol: false }]]
			}
		);
	});
});

describe('countMatchRows', () => {
	it('never throws for any text, and is never negative', async () => {
		await fc.assert(
			fc.property(csvText, (text) => {
				expect(countMatchRows(text)).toBeGreaterThanOrEqual(0);
			})
		);
	});

	it('counts the records that are not blank, after the header', async () => {
		await fc.assert(
			fc.property(records, layout, (rows, how) => {
				const filled = rows.filter((row) => !isBlank(row)).length;
				expect(countMatchRows(writeCsv(rows, how))).toBe(Math.max(0, filled - 1));
			})
		);
	});
});

describe('isBlank', () => {
	it('treats exactly the backend blank characters as blank, one character at a time', () => {
		for (let code = 0; code <= 0xffff; code++) {
			const char = String.fromCharCode(code);
			expect(isBlank([char]), `U+${code.toString(16).padStart(4, '0')}`).toBe(
				BACKEND_BLANK.has(char)
			);
		}
	});

	it('is blank for any cells made only of backend blank characters', async () => {
		const blankCell = fc.string({ unit: fc.constantFrom(...BACKEND_BLANK) });
		await fc.assert(
			fc.property(fc.array(blankCell), (cells) => {
				expect(isBlank(cells)).toBe(true);
			})
		);
	});

	it('is not blank when any cell holds another character', async () => {
		const blankCell = fc.string({ unit: fc.constantFrom(...BACKEND_BLANK) });
		await fc.assert(
			fc.property(
				blankCell,
				fc
					.string({ unit: csvChar, minLength: 1 })
					.filter((text) => ![...text].every((c) => BACKEND_BLANK.has(c))),
				blankCell,
				(before, text, after) => {
					expect(isBlank([before, `${before}${text}${after}`])).toBe(false);
				}
			)
		);
	});
});
