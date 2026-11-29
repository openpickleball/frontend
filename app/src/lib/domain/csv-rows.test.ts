import { describe, expect, it } from 'vitest';
import { countMatchRows, csvRecords } from './csv-rows';

const HEADER = 'matchType,scoreType,event,date';

describe('csvRecords', () => {
	it('splits cells and records', () => {
		expect(csvRecords('a,b\nc,d')).toEqual([
			['a', 'b'],
			['c', 'd']
		]);
	});

	it('keeps a quoted comma, a doubled quote and a line break inside one cell', () => {
		expect(csvRecords('"Example, Pat","say ""hi""","two\nlines"\nnext')).toEqual([
			['Example, Pat', 'say "hi"', 'two\nlines'],
			['next']
		]);
	});

	it('reads CRLF line endings and drops a byte order mark', () => {
		expect(csvRecords('\uFEFFa,b\r\nc,d\r\n')).toEqual([
			['a', 'b'],
			['c', 'd']
		]);
	});

	it('reads a quote inside a cell that does not start with one as part of the cell', () => {
		expect(csvRecords('Mo"rgan,x')).toEqual([['Mo"rgan', 'x']]);
	});
});

describe('countMatchRows', () => {
	it('counts the records after the header', () => {
		expect(countMatchRows(`${HEADER}\nD,RALLY,,2026-04-11\nS,RALLY,,2026-04-12`)).toBe(2);
	});

	it('is 0 for a header only, or an empty file', () => {
		expect(countMatchRows(HEADER)).toBe(0);
		expect(countMatchRows(`${HEADER}\n`)).toBe(0);
		expect(countMatchRows('')).toBe(0);
	});

	it('skips blank records, before the header and between rows', () => {
		expect(countMatchRows(`\n,,\n${HEADER}\n\nD,RALLY\n , ,\nS,RALLY\n`)).toBe(2);
	});

	it('counts the same with CRLF, a byte order mark and a trailing newline', () => {
		expect(countMatchRows(`\uFEFF${HEADER}\r\nD,RALLY\r\nS,RALLY\r\n`)).toBe(2);
	});

	it('counts a quoted name that spans lines as one row', () => {
		expect(countMatchRows(`${HEADER}\nD,RALLY,"Spring\nLadder",2026-04-11\nS,RALLY`)).toBe(2);
	});

	it('counts past 1000 rows', () => {
		const rows = Array.from({ length: 1001 }, () => 'D,RALLY').join('\n');
		expect(countMatchRows(`${HEADER}\n${rows}`)).toBe(1001);
	});
});
