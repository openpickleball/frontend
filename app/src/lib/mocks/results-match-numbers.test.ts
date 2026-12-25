/**
 * Two matches of the same teams on one day in a results file, as the backend reads them
 * (`_organizer_refusal` in `apps/matches/repeats.py`, ADR 0148). Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MANAGER_EMAIL, PLAYERS } from './fixtures';
import { createResultsFile } from './results-files';
import { mockStore } from './store';

const DAY = '2026-10-10';
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b] = PLAYERS;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
	mockStore.reset();
	vi.spyOn(mockStore, 'steppedUp').mockReturnValue(true);
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

type Row = [score: string, number?: string];
const line = ([score, number]: Row, numbered: boolean) =>
	`S,RALLY,,${DAY},,${a.code},,,,${b.code},,,${score},,,,,,,,${numbered ? `,${number ?? ''}` : ''}`;

/** Upload these rows, with the `matchNumber` column when any row gives a number. */
function upload(...rows: Row[]) {
	const numbered = rows.some(([, number]) => number !== undefined);
	const header = numbered ? `${HEADER},matchNumber` : HEADER;
	const text = [header, ...rows.map((row) => line(row, numbered))].join('\n');
	const bytes = new TextEncoder().encode(text);
	const input = { bytes, gameTarget: 11, winBy: 2, scoreCap: null, location: '' };
	const result = createResultsFile(mockStore, MANAGER_EMAIL, 'E-SEED-0002', input);
	if (!result.ok) throw new Error(result.kind);
	return result.file;
}
const results = (file: ReturnType<typeof upload>) => file.rows.map((row) => row.result);
const issue = (file: ReturnType<typeof upload>, row: number) => file.rows[row].issues[0];
const stored = () => mockStore.state.matches.filter((match) => match.resultsFile).length;

describe('two matches of the same teams on one day', () => {
	it('records both when the scores differ, with no number', () => {
		expect(results(upload(['11,7'], ['11,8']))).toEqual(['recorded', 'recorded']);
		expect(stored()).toBe(2);
	});

	it('reads the same scores with no number as one match sent twice, and says how to number them', () => {
		const file = upload(['11,7'], ['11,7']);
		expect(results(file)).toEqual(['recorded', 'duplicate']);
		expect(issue(file, 1)).toEqual({
			columns: [],
			code: 'duplicate_match',
			message: `This match was already submitted as ${file.rows[0].match}. If these teams played more than one match with these scores, give each its own matchNumber and upload the file again.`
		});
	});

	it('records both with the same scores and two numbers, and the same file again adds nothing', () => {
		expect(results(upload(['11,7', '1'], ['11,7', '02']))).toEqual(['recorded', 'recorded']);
		expect(stored()).toBe(2);
		const again = upload(['11,7', '1'], ['11,7', '2']);
		expect(results(again)).toEqual(['duplicate', 'duplicate']);
		expect(issue(again, 0).message).toMatch(/^This match was already submitted as \S+\.$/);
		expect(stored()).toBe(2);
	});

	it('adds only the missing match when a file sent without numbers gets them', () => {
		const first = upload(['11,7']);
		const fixed = upload(['11,7', '1'], ['11,7', '2']);
		expect(results(fixed)).toEqual(['duplicate', 'recorded']);
		expect(fixed.rows[0].match).toBe(first.rows[0].match);
		expect(issue(fixed, 0).message).toContain(
			'If this is another match, upload a file that lists every match of these teams with these scores, each with its own matchNumber.'
		);
	});

	it('refuses a number that belongs to a match with other scores', () => {
		upload(['11,7', '1']);
		const file = upload(['11,8', '1']);
		expect(results(file)).toEqual(['duplicate']);
		expect(issue(file, 0)).toEqual({
			columns: ['matchNumber'],
			code: 'match_number_used',
			message:
				'This matchNumber belongs to another match of these teams on this date. To change that match, correct it on OPEN. If this is another match, give it a new number.'
		});
	});

	it.each(['0', '1.0', 'A', '-1', '1000000'])('refuses %s as a number', (number) => {
		const file = upload(['11,7', number]);
		expect(results(file)).toEqual(['failed']);
		expect(issue(file, 0)).toEqual({
			columns: ['matchNumber'],
			code: 'invalid_match_number',
			message: 'Enter a whole number from 1 to 999999, or leave the cell empty.'
		});
	});

	it('takes the header with no other 23rd column', () => {
		const bytes = new TextEncoder().encode(`${HEADER},number\n${line(['11,7', '1'], true)}`);
		const input = { bytes, gameTarget: 11, winBy: 2, scoreCap: null, location: '' };
		const result = createResultsFile(mockStore, MANAGER_EMAIL, 'E-SEED-0002', input);
		expect(result).toMatchObject({ ok: true, file: { error: 'bad_header' } });
	});
});
