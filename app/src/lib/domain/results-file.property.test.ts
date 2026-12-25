import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { components } from '../api/generated/open';
import { MappingError, toResultsFile } from './mappers';
import { RESULT_ROWS, RESULTS_FILE_STATUSES } from './results-file';

type Schemas = components['schemas'];
type ResultsFileDto = Schemas['ResultsFileOut'];
type ResultsRowDto = Schemas['ResultsRowOut'];
type ResultsIssueDto = Schemas['ResultsIssueOut'];

const issue: fc.Arbitrary<ResultsIssueDto> = fc.record({
	columns: fc.array(fc.string(), { maxLength: 3 }),
	code: fc.string(),
	message: fc.string()
});

const row = (result: fc.Arbitrary<string>): fc.Arbitrary<ResultsRowDto> =>
	fc.record({
		row: fc.nat(),
		sequence: fc.nat(),
		// The generated type only allows known results: an unknown one is a broken contract.
		result: result as fc.Arbitrary<ResultsRowDto['result']>,
		match: fc.option(fc.string(), { nil: null }),
		issues: fc.array(issue, { maxLength: 3 }),
		warnings: fc.array(issue, { maxLength: 3 })
	});

const file = (
	status: fc.Arbitrary<string>,
	rows: fc.Arbitrary<ResultsRowDto[]>
): fc.Arbitrary<ResultsFileDto> =>
	fc.record({
		code: fc.string(),
		event: fc.string(),
		status: status as fc.Arbitrary<ResultsFileDto['status']>,
		error: fc.option(fc.string(), { nil: null }),
		recorded: fc.nat(),
		duplicates: fc.nat(),
		failed: fc.nat(),
		game_target: fc.nat(),
		win_by: fc.constantFrom(1, 2),
		score_cap: fc.option(fc.nat(), { nil: null }),
		location: fc.string(),
		created_at: fc.string(),
		processed_at: fc.option(fc.string(), { nil: null }),
		rows
	});

const knownStatus = fc.constantFrom(...RESULTS_FILE_STATUSES);
const knownResult = fc.constantFrom(...RESULT_ROWS);
const unknown = (known: readonly string[]): fc.Arbitrary<string> =>
	fc.string().filter((value) => !known.includes(value));
const knownRows = fc.array(row(knownResult), { maxLength: 5 });

const toIssue = ({ columns, code, message }: ResultsIssueDto) => ({ columns, code, message });

/** Whether `run` throws a `MappingError`, and nothing else. */
function throwsMappingError(run: () => unknown): boolean {
	try {
		run();
	} catch (error) {
		return error instanceof MappingError;
	}
	return false;
}

describe('toResultsFile', () => {
	it('maps any file with a known status and known row results, keeping every field', async () => {
		await fc.assert(
			fc.property(file(knownStatus, knownRows), (dto) => {
				expect(toResultsFile(dto)).toEqual({
					code: dto.code,
					event: dto.event,
					status: dto.status,
					error: dto.error,
					recorded: dto.recorded,
					duplicates: dto.duplicates,
					failed: dto.failed,
					gameTarget: dto.game_target,
					winBy: dto.win_by,
					scoreCap: dto.score_cap,
					location: dto.location,
					createdAt: dto.created_at,
					processedAt: dto.processed_at,
					rows: dto.rows.map((r) => ({
						row: r.row,
						sequence: r.sequence,
						result: r.result,
						match: r.match,
						issues: r.issues.map(toIssue),
						warnings: r.warnings.map(toIssue)
					}))
				});
			})
		);
	});

	it('throws a MappingError, and nothing else, for an unknown status', async () => {
		await fc.assert(
			fc.property(file(unknown(RESULTS_FILE_STATUSES), knownRows), (dto) => {
				expect(throwsMappingError(() => toResultsFile(dto))).toBe(true);
			})
		);
	});

	it('throws a MappingError, and nothing else, for any unknown row result', async () => {
		const rows = fc
			.tuple(knownRows, row(unknown(RESULT_ROWS)), knownRows)
			.map(([before, bad, after]) => [...before, bad, ...after]);
		await fc.assert(
			fc.property(file(knownStatus, rows), (dto) => {
				expect(throwsMappingError(() => toResultsFile(dto))).toBe(true);
			})
		);
	});
});
