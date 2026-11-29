import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { countMatchRows, csvRecords } from './csv-rows';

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

const isBlank = (row: readonly string[]): boolean => row.every((value) => !value.trim());

describe('csvRecords', () => {
	it('never throws for any text', () => {
		fc.assert(
			fc.property(csvText, (text) => {
				csvRecords(text);
			})
		);
	});

	it('reads back any records written with every cell quoted', () => {
		fc.assert(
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
	it('never throws for any text, and is never negative', () => {
		fc.assert(
			fc.property(csvText, (text) => {
				expect(countMatchRows(text)).toBeGreaterThanOrEqual(0);
			})
		);
	});

	it('counts the records that are not blank, after the header', () => {
		fc.assert(
			fc.property(records, layout, (rows, how) => {
				const filled = rows.filter((row) => !isBlank(row)).length;
				expect(countMatchRows(writeCsv(rows, how))).toBe(Math.max(0, filled - 1));
			})
		);
	});
});
