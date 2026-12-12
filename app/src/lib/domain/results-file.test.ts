import { describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { MappingError, toResultsFile } from './mappers';
import { RESULTS_FILE_MAX_BYTES, RESULTS_FILE_MAX_ROWS } from './results-file';

type ResultsFileDto = components['schemas']['ResultsFileOut'];

function dto(overrides: Partial<ResultsFileDto> = {}): ResultsFileDto {
	return {
		code: 'F-MOCK-0001',
		event: 'E-SEED-0002',
		status: 'done',
		error: null,
		recorded: 1,
		duplicates: 0,
		failed: 1,
		game_target: 11,
		win_by: 2,
		score_cap: null,
		location: 'Made-up Courts',
		created_at: '2026-11-28T10:00:00Z',
		processed_at: '2026-11-28T10:00:05Z',
		rows: [
			{
				row: 2,
				sequence: 1,
				result: 'recorded',
				match: 'M-MOCK',
				issues: [],
				warnings: [{ columns: ['playerA1'], code: 'name_mismatch', message: 'Name differs.' }]
			},
			{
				row: 3,
				sequence: 2,
				result: 'failed',
				match: null,
				issues: [{ columns: ['date'], code: 'invalid_date', message: 'Enter the date.' }],
				warnings: []
			}
		],
		...overrides
	};
}

describe('toResultsFile', () => {
	it('renames the fields to camelCase and keeps the rows in order', () => {
		expect(toResultsFile(dto())).toEqual({
			code: 'F-MOCK-0001',
			event: 'E-SEED-0002',
			status: 'done',
			error: null,
			recorded: 1,
			duplicates: 0,
			failed: 1,
			gameTarget: 11,
			location: 'Made-up Courts',
			createdAt: '2026-11-28T10:00:00Z',
			processedAt: '2026-11-28T10:00:05Z',
			rows: [
				{
					row: 2,
					sequence: 1,
					result: 'recorded',
					match: 'M-MOCK',
					issues: [],
					warnings: [{ columns: ['playerA1'], code: 'name_mismatch', message: 'Name differs.' }]
				},
				{
					row: 3,
					sequence: 2,
					result: 'failed',
					match: null,
					issues: [{ columns: ['date'], code: 'invalid_date', message: 'Enter the date.' }],
					warnings: []
				}
			]
		});
	});

	it('refuses an unknown status', () => {
		const bad = dto({ status: 'queued' as ResultsFileDto['status'] });
		expect(() => toResultsFile(bad)).toThrow(MappingError);
	});

	it('refuses an unknown row result', () => {
		const [first] = dto().rows;
		const bad = dto({ rows: [{ ...first, result: 'skipped' as typeof first.result }] });
		expect(() => toResultsFile(bad)).toThrow(MappingError);
	});
});

describe('results file limits', () => {
	it('are the backend limits: 1 MiB and 1000 match rows', () => {
		expect(RESULTS_FILE_MAX_BYTES).toBe(1_048_576);
		expect(RESULTS_FILE_MAX_ROWS).toBe(1000);
	});
});
