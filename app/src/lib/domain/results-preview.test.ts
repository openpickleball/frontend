import { describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { MappingError, toResultsPreview } from './mappers';

type ResultsPreviewDto = components['schemas']['ResultsPreviewOut'];

const dto = (overrides: Partial<ResultsPreviewDto> = {}): ResultsPreviewDto => ({
	error: null,
	recorded: 1,
	duplicates: 1,
	failed: 0,
	rows: [
		{
			row: 2,
			sequence: 1,
			result: 'recorded',
			match: null,
			issues: [],
			warnings: [{ columns: ['playerA1'], code: 'name_mismatch', message: 'Name differs.' }]
		},
		{
			row: 4,
			sequence: 2,
			result: 'duplicate',
			match: null,
			issues: [{ columns: [], code: 'duplicate_match', message: 'Already submitted.' }],
			warnings: []
		}
	],
	...overrides
});

describe('toResultsPreview', () => {
	it('keeps the counts and the rows in order, with no match for a row not recorded yet', () => {
		expect(toResultsPreview(dto())).toEqual({
			error: null,
			recorded: 1,
			duplicates: 1,
			failed: 0,
			rows: dto().rows
		});
	});

	it('keeps the error of a file that would fail as a whole', () => {
		const failed = dto({ error: 'bad_header', rows: [], recorded: 0, duplicates: 0 });
		expect(toResultsPreview(failed)).toMatchObject({ error: 'bad_header', rows: [] });
	});

	it('refuses a row result it does not know', () => {
		const unknown = dto({ rows: [{ ...dto().rows[0], result: 'maybe' as never }] });
		expect(() => toResultsPreview(unknown)).toThrow(MappingError);
	});
});
