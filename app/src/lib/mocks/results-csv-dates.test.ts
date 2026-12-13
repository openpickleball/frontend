/**
 * What a results file row says about its date, as the backend's `_parse_date` and 30-day limit
 * do: a date that is not on the calendar is not a date, however old it looks. Made-up players.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildCode } from '../domain/codes';
import { processResultsCsv } from './results-csv';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b] = [buildCode('player', '4RWN8TQ'), buildCode('player', 'T6BZ0NQ')];

/** The codes of the issues of a one-row file played on `date`. */
function issuesOf(date: string): string[] {
	const text = [HEADER, `S,RALLY,,${date},,${a},,,,${b},,,11,7,,,,,,,,`].join('\n');
	const outcome = processResultsCsv(new TextEncoder().encode(text), {
		playerName: () => 'Pat Example',
		recordedMatch: () => undefined,
		nextMatchCode: () => 'M-9QF6-RD2K-X3BP'
	});
	if (!outcome.ok) throw new Error(outcome.error);
	return outcome.rows[0].issues.map((issue) => issue.code);
}

it.each(['2026-02-30', '2026-11-31', '2026-13-01', '0000-01-01'])(
	'%s is not on the calendar, so it is not a date',
	(date) => {
		expect(issuesOf(date)).toEqual(['invalid_date']);
	}
);

it.each([
	['2024-02-29', ['too_old']],
	['2026-11-11', ['too_old']],
	['2026-11-12', []]
])('%s is a date, judged by its age', (date, issues) => {
	expect(issuesOf(date)).toEqual(issues);
});
