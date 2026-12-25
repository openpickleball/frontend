/**
 * Helpers for this feature's tests: a made-up Event and results files. No real player data.
 */
import { buildCode, type OrganizerEvent, type ResultsFile } from '#lib/domain/index.js';

export const EVENT: OrganizerEvent = {
	code: 'E-SEED-0002',
	name: 'Larkspur Fall Classic',
	kind: 'tournament',
	organizer: 'G-K7MQ-2RD4',
	club: null,
	startDate: '2026-10-10',
	endDate: '2026-10-11'
};

export const RECORDED_MATCH = buildCode('match', 'RF000000001');
export const EARLIER_MATCH = buildCode('match', 'RF000000002');

/** A done report with one row of each result, a warning on the recorded row. */
export function sampleResultsFile(overrides: Partial<ResultsFile> = {}): ResultsFile {
	return {
		code: 'F-MOCK-0001',
		event: EVENT.code,
		status: 'done',
		error: null,
		recorded: 1,
		duplicates: 1,
		failed: 1,
		gameTarget: 15,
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
				match: RECORDED_MATCH,
				issues: [],
				warnings: [
					{
						columns: ['playerA1'],
						code: 'name_mismatch',
						message: "This name does not match the player's display name."
					}
				]
			},
			{
				row: 3,
				sequence: 2,
				result: 'duplicate',
				match: EARLIER_MATCH,
				issues: [
					{
						columns: [],
						code: 'duplicate_match',
						message: `This match was already submitted as ${EARLIER_MATCH}.`
					}
				],
				warnings: []
			},
			{
				row: 5,
				sequence: 3,
				result: 'failed',
				match: null,
				issues: [
					{ columns: ['date'], code: 'invalid_date', message: 'Enter the date as YYYY-MM-DD.' },
					{
						columns: ['teamAGame1', 'teamBGame1'],
						code: 'tie',
						message: 'A game cannot end in a tie.'
					}
				],
				warnings: []
			}
		],
		...overrides
	};
}

export const pendingFile = (overrides: Partial<ResultsFile> = {}): ResultsFile =>
	sampleResultsFile({
		status: 'pending',
		recorded: 0,
		duplicates: 0,
		failed: 0,
		processedAt: null,
		rows: [],
		...overrides
	});
