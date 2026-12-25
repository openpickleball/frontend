import { describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { MappingError, toResultsFile, toUploadPage, toUploadVoid } from './mappers';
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
	it('carries the win by and the score cap', () => {
		expect(toResultsFile(dto({ win_by: 1, score_cap: 15 }))).toMatchObject({
			winBy: 1,
			scoreCap: 15
		});
	});

	it('reads a file from an older backend, with neither, as win by 2 with no cap', () => {
		const older: Partial<ResultsFileDto> = dto();
		delete older.win_by;
		delete older.score_cap;
		expect(toResultsFile(older as ResultsFileDto)).toMatchObject({ winBy: 2, scoreCap: null });
	});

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
			winBy: 2,
			scoreCap: null,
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

describe('toUploadPage', () => {
	const summary: components['schemas']['ResultsFileSummaryOut'] = {
		code: 'F-MOCK-0001',
		status: 'failed',
		error: 'bad_header',
		created_at: '2026-11-28T10:00:00Z',
		processed_at: null,
		recorded: 3,
		duplicates: 2,
		failed: 1,
		can_read_report: true
	};

	it('renames the fields to camelCase', () => {
		expect(toUploadPage({ items: [summary], count: 7 })).toEqual({
			items: [
				{
					code: 'F-MOCK-0001',
					status: 'failed',
					error: 'bad_header',
					createdAt: '2026-11-28T10:00:00Z',
					processedAt: null,
					recorded: 3,
					duplicates: 2,
					failed: 1,
					canReadReport: true
				}
			],
			count: 7
		});
	});

	it('refuses an unknown status', () => {
		const bad = { ...summary, status: 'queued' as typeof summary.status };
		expect(() => toUploadPage({ items: [bad], count: 1 })).toThrow(MappingError);
	});
});

describe('toUploadVoid', () => {
	const run: components['schemas']['ResultsFileVoidOut'] = {
		results_file: 'F-MOCK-0001',
		status: 'finished',
		total: 6,
		voided: 3,
		already_voided: 2,
		refused: 1,
		corrected_matches: ['M-MOCK'],
		created_at: '2026-11-28T10:00:00Z',
		finished_at: '2026-11-28T10:00:05Z'
	};

	it('renames the fields to camelCase', () => {
		expect(toUploadVoid(run)).toEqual({
			status: 'finished',
			total: 6,
			voided: 3,
			alreadyVoided: 2,
			refused: 1,
			correctedMatches: ['M-MOCK'],
			createdAt: '2026-11-28T10:00:00Z',
			finishedAt: '2026-11-28T10:00:05Z'
		});
	});

	it('refuses an unknown status', () => {
		const bad = { ...run, status: 'paused' as typeof run.status };
		expect(() => toUploadVoid(bad)).toThrow(MappingError);
	});
});

describe('results file limits', () => {
	it('are the backend limits: 1 MiB and 1000 match rows', () => {
		expect(RESULTS_FILE_MAX_BYTES).toBe(1_048_576);
		expect(RESULTS_FILE_MAX_ROWS).toBe(1000);
	});
});
