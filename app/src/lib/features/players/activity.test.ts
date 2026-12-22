import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	activityCells,
	activityLevel,
	activityNote,
	activityRows,
	activitySummary,
	activityWindow,
	monthLabels,
	placeMonths,
	sparseText
} from './activity.js';
import type { Activity } from './types.js';

// The activity calendar's facts (frontend#790), worked out from the days the backend sent. Every
// date and count is made up. 8 November 2026 is a Sunday.

function activity(
	days: Record<string, number>,
	{ start = '2025-12-12', end = '2026-12-12' } = {}
): Activity {
	return { start, end, days: Object.entries(days).map(([date, matches]) => ({ date, matches })) };
}

/** Wide enough for a year, for six months only, and for three. */
const WIDE = 640;
const MIDDLE = 311;
const NARROW = 256;

describe('activityLevel', () => {
	it.each([
		[0, 'none'],
		[1, 'one'],
		[2, 'few'],
		[3, 'few'],
		[4, 'many'],
		[9, 'many']
	])('%i matches is "%s"', (matches, level) => {
		expect(activityLevel(matches)).toBe(level);
	});
});

describe('activityWindow', () => {
	const year = activity({});

	it('is the whole range sent when a year fits', () => {
		expect(activityWindow(year, WIDE)).toEqual({
			months: 12,
			start: '2025-12-12',
			end: '2026-12-12',
			weeks: 53
		});
	});

	it('is the last six months when a year does not fit', () => {
		expect(activityWindow(year, MIDDLE)).toEqual({
			months: 6,
			start: '2026-06-13',
			end: '2026-12-12',
			weeks: 27
		});
	});

	it('is the last three months when six do not fit', () => {
		expect(activityWindow(year, NARROW)).toEqual({
			months: 3,
			start: '2026-09-13',
			end: '2026-12-12',
			weeks: 14
		});
	});

	it('is three months even when they do not fit', () => {
		expect(activityWindow(year, 20).months).toBe(3);
	});

	it('fits as soon as each week has 11 pixels', () => {
		expect(activityWindow(year, 53 * 11).months).toBe(12);
		expect(activityWindow(year, 53 * 11 - 1).months).toBe(6);
	});

	it('holds the longest range, one that starts on a Sunday, in 54 weeks', () => {
		const longest = activity({}, { start: '2023-12-31', end: '2024-12-30' });
		expect(activityWindow(longest, WIDE)).toMatchObject({ months: 12, weeks: 54 });
	});

	it('starts after a short month when the end has no such day in it', () => {
		const may = activity({}, { start: '2025-05-31', end: '2026-05-31' });
		expect(activityWindow(may, NARROW).start).toBe('2026-03-01');
	});

	it('never starts before the range sent', () => {
		const short = activity({}, { start: '2026-12-01', end: '2026-12-12' });
		expect(activityWindow(short, NARROW).start).toBe('2026-12-01');
	});
});

describe('activityCells', () => {
	it('has one mark for each day of the window and none outside it', () => {
		const sent = activity({ '2026-09-12': 4, '2026-09-13': 1, '2026-12-12': 2 });
		const cells = activityCells(sent, activityWindow(sent, NARROW));
		expect(cells).toHaveLength(91);
		expect(cells[0]).toEqual({ date: '2026-09-13', level: 'one', column: 0, row: 6 });
		expect(cells[1]).toEqual({ date: '2026-09-14', level: 'none', column: 1, row: 0 });
		expect(cells.at(-1)).toEqual({ date: '2026-12-12', level: 'few', column: 13, row: 5 });
	});

	it('covers a leap day', () => {
		const leap = activity({ '2024-02-29': 5 }, { start: '2023-12-31', end: '2024-12-30' });
		const cells = activityCells(leap, activityWindow(leap, WIDE));
		expect(cells).toHaveLength(366);
		expect(cells.filter((cell) => cell.level !== 'none')).toEqual([
			{ date: '2024-02-29', level: 'many', column: 9, row: 3 }
		]);
	});
});

describe('the month labels', () => {
	it('sit on the week that holds the first of the month, and on the first week', () => {
		const sent = activity({});
		expect(monthLabels(activityWindow(sent, NARROW))).toEqual([
			{ text: 'Sept', column: 0 },
			{ text: 'Oct', column: 3 },
			{ text: 'Nov', column: 7 },
			{ text: 'Dec', column: 12 }
		]);
	});

	const labels = [
		{ text: 'Sept', column: 0 },
		{ text: 'Oct', column: 1 },
		{ text: 'Nov', column: 5 },
		{ text: 'Dec', column: 10 }
	];

	const place = (width: number) => placeMonths(labels, { pitch: 11, name: 28, gap: 8, width });

	it('leaves out the earlier of two that would touch', () => {
		expect(place(200)).toEqual([
			{ text: 'Oct', x: 11 },
			{ text: 'Nov', x: 55 },
			{ text: 'Dec', x: 110 }
		]);
	});

	it('moves the newest month back inside the edge when it has just begun', () => {
		expect(place(132).at(-1)).toEqual({ text: 'Dec', x: 104 });
	});

	it('leaves the newest month out when moving it would touch the one before', () => {
		expect(place(116).map((label) => label.text)).toEqual(['Oct', 'Nov']);
	});
});

describe('activitySummary', () => {
	it('counts the days and names the day of the week with the most matches', () => {
		// Two Sundays with one match each, one Wednesday with three.
		const sent = activity({ '2026-11-01': 1, '2026-11-04': 3, '2026-11-08': 1 });
		expect(activitySummary(sent)).toBe(
			'You played on 3 days in the last year. Busiest day: Wednesday.'
		);
	});

	it('names two tied days, Monday first', () => {
		const sent = activity({ '2026-11-04': 2, '2026-11-08': 1, '2026-11-09': 2 });
		expect(activitySummary(sent)).toBe(
			'You played on 3 days in the last year. Busiest days: Monday and Wednesday.'
		);
	});

	it('names no day when three or more tie', () => {
		const sent = activity({ '2026-11-04': 1, '2026-11-08': 1, '2026-11-09': 1 });
		expect(activitySummary(sent)).toBe('You played on 3 days in the last year.');
	});
});

describe('sparseText', () => {
	it('gives the one day and its matches', () => {
		expect(sparseText({ date: '2026-11-08', matches: 1 })).toBe(
			'You played on 1 day in the last year: 8 Nov 2026, 1 match.'
		);
		expect(sparseText({ date: '2026-11-08', matches: 3 })).toBe(
			'You played on 1 day in the last year: 8 Nov 2026, 3 matches.'
		);
	});
});

describe('activityNote', () => {
	const sent = activity({ '2026-01-05': 1, '2026-01-06': 1 });

	it('says only which matches are left out when the whole year is drawn', () => {
		expect(activityNote(sent, activityWindow(sent, WIDE))).toBe(
			'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together.'
		);
	});

	it('says how many months are drawn, and that none of them has a day played', () => {
		expect(activityNote(sent, activityWindow(sent, NARROW))).toBe(
			'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. The calendar shows the last 3 months. You have no matches that count in these months.'
		);
	});

	it('leaves the last sentence out when a day in those months was played', () => {
		const recent = activity({ '2026-01-05': 1, '2026-12-01': 1 });
		expect(activityNote(recent, activityWindow(recent, MIDDLE))).toBe(
			'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. The calendar shows the last 6 months.'
		);
	});
});

describe('activityRows', () => {
	it('lists each day played, newest first', () => {
		expect(activityRows(activity({ '2026-01-05': 2, '2026-11-08': 1 }))).toEqual([
			{ key: '2026-11-08', cells: ['Sun 8 Nov 2026', '1'] },
			{ key: '2026-01-05', cells: ['Mon 5 Jan 2026', '2'] }
		]);
	});
});

describe('in any time zone', () => {
	afterEach(() => vi.unstubAllEnvs());

	it.each(['Pacific/Kiritimati', 'UTC', 'America/Los_Angeles', 'Etc/GMT+12'])(
		'keeps each date on its own day: %s',
		(zone) => {
			vi.stubEnv('TZ', zone);
			// The clocks change in both directions inside this range.
			const sent = activity({ '2026-03-08': 1, '2026-11-01': 2 });
			expect(activityRows(sent).map((row) => row.cells[0])).toEqual([
				'Sun 1 Nov 2026',
				'Sun 8 Mar 2026'
			]);
			expect(sparseText(sent.days[0])).toContain('8 Mar 2026');
			const cells = activityCells(sent, activityWindow(sent, WIDE));
			expect(cells).toHaveLength(366);
			expect(cells.filter((cell) => cell.level !== 'none').map((cell) => cell.row)).toEqual([6, 6]);
		}
	);
});
