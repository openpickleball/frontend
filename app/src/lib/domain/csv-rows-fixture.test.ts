/**
 * The rows of a results file, numbered as the backend numbers them. The fixture holds texts with
 * what Python's own `csv` module reads in them, written by
 * `plans/review-before-recording/csv-fixture.py`. A review puts a file's rows beside the backend's
 * results by these numbers, so one difference would show the wrong match.
 */
import { describe, expect, it } from 'vitest';
import { countMatchRows, matchRecords, strip } from './csv-rows';
import cases from './csv-rows-fixture.json';

type Case = { name: string; text: string; rows: [number, number, string[]][] };

describe('matchRecords', () => {
	it.each(cases as unknown as Case[])('reads the rows Python reads: $name', ({ text, rows }) => {
		expect(matchRecords(text).map(({ row, sequence, cells }) => [row, sequence, cells])).toEqual(
			rows
		);
		expect(countMatchRows(text)).toBe(rows.length);
	});
});

describe('strip', () => {
	it("removes what Python's str.strip() removes, and nothing else", () => {
		expect(strip(' \x1c\x85\u3000Pat  Example\u2028\t')).toBe('Pat  Example');
		expect(strip('\uFEFFPat\u200b')).toBe('\uFEFFPat\u200b');
		expect(strip(' \x1f ')).toBe('');
	});
});
