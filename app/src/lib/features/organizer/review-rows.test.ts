/**
 * The rows of a review: the chosen file's own rows beside the backend's results (plan
 * `review-before-recording`, criteria 3, 4, 5 and 9). Only made-up players.
 */
import { describe, expect, it } from 'vitest';
import {
	DATE_ISSUE,
	HELD_WARNING,
	NAME_WARNING,
	REPEAT_ISSUE,
	csvOf,
	line,
	previewOf
} from './review-testing.js';
import { firstTab, reviewGroups, reviewRows } from './review-rows.js';

/** The table row of a file with this one row. */
function only(text: string, result: Parameters<typeof previewOf>[0] = {}) {
	const { matched, rows } = reviewRows(csvOf(text), previewOf(result));
	expect(matched).toBe(true);
	return reviewGroups(rows)[0].rows[0];
}
const failed = { result: 'failed' as const, issues: [DATE_ISSUE] };

describe('a row that would be recorded', () => {
	it('has the winners first, with their points first, and its row number', () => {
		expect(only(line({ scores: ['7', '11', '11', '9', '4', '11'] }))).toEqual({
			key: '2',
			row: 2,
			href: null,
			first: 'Mo Example and Ash Example',
			second: 'Pat Example and Kit Example',
			decided: true,
			date: '10 Oct 2026',
			scores: '11-7, 9-11, 11-4',
			badge: { label: 'Ready', variant: 'confirmed' },
			moreBadges: [],
			lead: '',
			notes: []
		});
	});

	it('reads the points as numbers, as the backend does', () => {
		expect(only(line({ scores: ['011', '07'] })).scores).toBe('11-7');
	});

	it('names a player with no name by the ID as typed', () => {
		const row = only(
			line({
				players: [['', 'p-1 x'], null, ['Mo Example', 'P-3']]
			})
		);
		expect(row).toMatchObject({ first: 'p-1 x', second: 'Mo Example' });
	});

	it('names no winner when a game is not two whole numbers, and shows the cells as typed', () => {
		expect(only(line({ scores: ['11', '٧'] }))).toMatchObject({
			first: 'Pat Example and Kit Example',
			second: 'Mo Example and Ash Example',
			decided: false,
			scores: '11-٧'
		});
	});
});

describe('a duplicate', () => {
	it('has the winners first, and why it is one', () => {
		const row = only(line({ scores: ['3', '11'] }), {
			result: 'duplicate',
			issues: [REPEAT_ISSUE],
			warnings: [NAME_WARNING]
		});
		expect(row).toMatchObject({
			first: 'Mo Example and Ash Example',
			decided: true,
			scores: '11-3',
			badge: { label: 'Already recorded', variant: 'neutral' },
			moreBadges: [],
			notes: [
				'Whole row: This match was already submitted as M-TEST-0001.',
				"Warning playerA1: This name does not match the player's display name."
			]
		});
	});
});

describe("a row that can't be recorded", () => {
	it('keeps team A first and names no winner, though the games have one', () => {
		expect(only(line({ date: '10/10/2026', scores: ['3', '11'] }), failed)).toMatchObject({
			first: 'Pat Example and Kit Example',
			second: 'Mo Example and Ash Example',
			decided: false,
			lead: '',
			date: '10/10/2026',
			scores: '3-11',
			badge: { label: "Can't record", variant: 'disputed' },
			notes: ['date: Enter the date as YYYY-MM-DD.']
		});
	});

	it('shows each score as typed, with ? for an empty one and for an empty game', () => {
		const scores = (...cells: string[]) => only(line({ scores: cells }), failed).scores;
		expect(scores('011', '', '', '', 'x', '4')).toBe('011-?, ?-?, x-4');
		expect(scores()).toBe('No scores');
	});

	it('says when a team has no player and when there is no date', () => {
		const row = only(line({ players: [['Pat Example', '']], date: ' ' }), failed);
		expect(row).toMatchObject({ first: 'Pat Example', second: 'No player', date: 'No date' });
	});

	it('takes a short row, which has fewer cells than the header', () => {
		expect(only('D,RALLY', failed)).toMatchObject({
			first: 'No player',
			second: 'No player',
			date: 'No date',
			scores: 'No scores'
		});
	});

	it('never turns a year into another one', () => {
		expect(only(line({ date: '0050-10-10' }), failed).date).toBe('0050-10-10');
		expect(only(line({ date: '2026-02-30' }), failed).date).toBe('2026-02-30');
	});

	it('cuts a long cell at 100 characters', () => {
		const long = 'é'.repeat(5000);
		const cut = `${'é'.repeat(100)}…`;
		const row = only(
			line({ event: long, date: long, players: [[long, '']], scores: [long, '1'] }),
			failed
		);
		expect(row).toMatchObject({ first: cut, date: cut, scores: `${cut}-1` });
	});

	it('never cuts a character in half', () => {
		const long = '😀'.repeat(200);
		expect(only(line({ players: [[long, '']] }), failed).first).toBe(`${'😀'.repeat(100)}…`);
	});
});

describe('warnings', () => {
	const badges = (...warnings: (typeof NAME_WARNING)[]) => {
		const row = only(line(), { warnings });
		return [row.badge, ...(row.moreBadges ?? [])].map((badge) => badge.label);
	};

	it('has a badge for each kind, in place of Ready, and both when both apply', () => {
		expect(badges(NAME_WARNING)).toEqual(['Check name']);
		expect(badges(HELD_WARNING)).toEqual(['Would be held']);
		expect(badges(NAME_WARNING, HELD_WARNING)).toEqual(['Check name', 'Would be held']);
	});

	it('has one badge for two names, and both names in words', () => {
		const second = { ...NAME_WARNING, columns: ['playerB2'] };
		expect(badges(NAME_WARNING, second)).toEqual(['Check name']);
		expect(only(line(), { warnings: [NAME_WARNING, second] }).notes).toEqual([
			"Warning playerA1: This name does not match the player's display name.",
			"Warning playerB2: This name does not match the player's display name."
		]);
	});

	it('still marks a row with a warning it does not know', () => {
		const unknown = { columns: ['event'], code: 'something_new', message: 'Look at this.' };
		expect(badges(unknown)).toEqual(['Check this row']);
		expect(reviewRows(csvOf(line()), previewOf({ warnings: [unknown] })).rows[0].warned).toBe(true);
	});
});

describe('the groups', () => {
	it('puts rows under their event, in the order each first comes up', () => {
		const text = csvOf(
			line({ event: 'Round 2' }),
			line({ event: ' Round 1 ' }),
			line(),
			line({ event: 'Round 2' })
		);
		const { rows } = reviewRows(text, previewOf({}, {}, {}, {}));
		expect(reviewGroups(rows).map((g) => [g.label, g.rows.map((row) => row.row)])).toEqual([
			['Round 2', [2, 5]],
			['Round 1', [3]],
			['No label', [4]]
		]);
	});

	it('has no heading when no row has a label', () => {
		const { rows } = reviewRows(csvOf(line(), line()), previewOf({}, {}));
		expect(reviewGroups(rows).map((group) => group.label)).toEqual([null]);
	});

	it('keeps two long labels apart that are cut to the same text', () => {
		const long = 'x'.repeat(100);
		const text = csvOf(line({ event: `${long}1` }), line({ event: `${long}2` }));
		const { rows } = reviewRows(text, previewOf({}, {}));
		expect(reviewGroups(rows).map((group) => group.label)).toEqual([`${long}…`, `${long}…`]);
	});
});

describe('lining up the file with the answer', () => {
	it('takes the row numbers of a file with blank lines and quoted line breaks', () => {
		const text = `\uFEFF\n${csvOf('', line({ event: '"Round\n1"' }), ',,', line())}`;
		const answer = previewOf({ row: 4, sequence: 1 }, { row: 6, sequence: 2 });
		const { matched, rows } = reviewRows(text, answer);
		expect(matched).toBe(true);
		expect(rows.map((row) => [row.row, row.label])).toEqual([
			[4, 'Round\n1'],
			[6, '']
		]);
	});

	it.each([
		['a row number differs', csvOf(line(), line()), previewOf({}, { row: 4 })],
		['a sequence differs', csvOf(line(), line()), previewOf({}, { sequence: 3 })],
		['the answer has a row more', csvOf(line()), previewOf({}, {})],
		['the file has a row more', csvOf(line(), line(), line()), previewOf({}, {})],
		['two rows are swapped', csvOf(line(), line()), previewOf({ row: 3 }, { row: 2 })],
		['the file is not text', null, previewOf({}, {})]
	])('shows nothing of the file when %s', (_, text, answer) => {
		const { matched, rows } = reviewRows(text, answer);
		expect(matched).toBe(false);
		expect(rows).toHaveLength(2);
		expect(rows.every((row) => row.match === null && row.label === '')).toBe(true);
		expect(JSON.stringify(rows)).not.toMatch(/Example|2026|11/);
		expect(reviewGroups(rows)).toEqual([]);
	});

	it('still has every result and reason then', () => {
		const answer = previewOf({ row: 9, warnings: [NAME_WARNING] }, { ...failed, row: 12 });
		expect(reviewRows(csvOf(line()), answer).rows).toMatchObject([
			{ row: 9, tab: 'ready', warned: true, badges: [{ label: 'Check name' }] },
			{ row: 12, tab: 'failed', notes: ['date: Enter the date as YYYY-MM-DD.'] }
		]);
	});
});

describe('firstTab', () => {
	it.each([
		[previewOf({ result: 'duplicate' }, failed, {}), 'ready'],
		[previewOf({ result: 'duplicate' }, failed), 'failed'],
		[previewOf({ result: 'duplicate' }), 'recorded']
	])('opens a tab with rows, a problem before a duplicate', (preview, tab) => {
		expect(firstTab(preview)).toBe(tab);
	});
});
