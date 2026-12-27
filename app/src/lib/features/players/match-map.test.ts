import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	mapCaption,
	mapColumns,
	mapFigureCaption,
	mapKey,
	mapLeftOut,
	mapLine,
	mapNote,
	mapRows,
	mapState,
	mapSummary,
	mapTimes,
	mapUnlock,
	markName,
	marksAt,
	otherRating,
	playedAt,
	spotTitle
} from './match-map.js';
import { EMPTY, FULL, SPARSE, change, matchesOf } from './match-map-testing.js';
import type { MatchMap } from './types.js';

// The words and places of "Match map" (frontend#920). Made-up matches and ratings.

const singles = (map: MatchMap): MatchMap => ({ ...map, format: 'singles' });
const utc = (date: string) => Date.parse(date);

const zone = process.env.TZ;
/** Puts the test in this time zone, whatever the machine's is. */
function goTo(tz: string, offset: number) {
	process.env.TZ = tz;
	expect(new Date('2026-10-15T00:00:00Z').getTimezoneOffset(), 'the time zone').toBe(offset);
}
afterEach(() => {
	if (zone === undefined) delete process.env.TZ;
	else process.env.TZ = zone;
});

describe('the words', () => {
	it('sums up the matches drawn, from the lowest to the highest rating', () => {
		expect(mapSummary(FULL)).toBe('6 Doubles matches, against teams rated 3.12 to 4.05.');
		expect(mapSummary(singles(FULL))).toBe(
			'6 Singles matches, against players rated 3.12 to 4.05.'
		);
	});

	it('gives one rating when both ends round to the same', () => {
		const matches = matchesOf({ opponentRating: 3.401 }, { opponentRating: 3.399 });
		expect(mapSummary({ ...FULL, matches })).toBe('2 Doubles matches, against teams rated 3.40.');
	});

	it('names a mark by its date, result and rating', () => {
		expect(FULL.matches.map((match) => markName(match, 'doubles')).slice(3, 5)).toEqual([
			'10 Oct 2026: Won, other team rated 4.05',
			'20 Oct 2026: No winner, other team rated 3.12'
		]);
		expect(markName(FULL.matches[1], 'singles')).toBe('10 Oct 2026: Lost, other player rated 3.20');
		expect([otherRating('doubles'), otherRating('singles')]).toEqual([
			"other team's rating",
			"other player's rating"
		]);
	});

	it('keys only what is drawn', () => {
		const labels = (map: MatchMap, line: boolean) =>
			mapKey(map.matches, line).map((entry) => entry.label);
		expect(labels(FULL, true)).toEqual(['Won', 'Lost', 'No winner', 'Your rating']);
		const matches = FULL.matches.filter((match) => match.result !== 'neither');
		expect(labels({ ...FULL, matches }, false)).toEqual(['Won', 'Lost']);
	});

	it('lists every match drawn in the table, newest first', () => {
		expect(mapCaption('doubles')).toBe(
			"Your Doubles matches by the other team's rating, newest first"
		);
		expect(mapCaption('singles')).toBe(
			"Your Singles matches by the other player's rating, newest first"
		);
		expect(mapColumns('doubles').map((column) => column.label)).toEqual([
			'Date',
			'Result',
			"Other team's rating"
		]);
		expect(mapColumns('singles')[2].label).toBe("Other player's rating");
		const rows = mapRows(FULL.matches);
		expect(rows).toHaveLength(6);
		expect(rows.slice(0, 2)).toEqual([
			{ key: 'M-6', cells: ['30 Oct 2026', 'Won', '3.65'] },
			{ key: 'M-5', cells: ['20 Oct 2026', 'No winner', '3.12'] }
		]);
	});

	const CHANGE = 'These values can change when ratings are recalculated.';
	const LINE =
		'The line is your own rating, by the day each change was recorded, so it can be later than the match.';

	it('says what a mark and the line are', () => {
		expect(mapNote(FULL, true)).toBe(
			`Each mark is one match, as high as the other team's rating just before it. In doubles, that is the average of the two players. ${LINE} ${CHANGE}`
		);
		expect(mapNote(singles(FULL), true)).toBe(
			`Each mark is one match, as high as the other player's rating just before it. ${LINE} ${CHANGE}`
		);
	});

	it('says nothing about a line that is not drawn', () => {
		expect(mapNote(singles(FULL), false)).toBe(
			`Each mark is one match, as high as the other player's rating just before it. ${CHANGE}`
		);
	});

	it('says how many older matches are not shown', () => {
		expect(mapNote({ ...FULL, olderMatchesCount: 35 }, true)).toContain(
			"recalculated. The map shows your newest 6 matches. 35 older ones aren't shown."
		);
		expect(mapNote({ ...FULL, olderMatchesCount: 1 }, true)).toContain(
			"The map shows your newest 6 matches. 1 older one isn't shown."
		);
	});

	it('counts the matches left out, with every possible reason and none picked', () => {
		const left = (map: MatchMap, matchesLeftOut: number) => mapLeftOut({ ...map, matchesLeftOut });
		const why =
			"Their ratings may not be worked out yet, they may not have been rated, or a player's account may be inactive.";
		const whyOne =
			"Its ratings may not be worked out yet, it may not have been rated, or a player's account may be inactive.";
		expect(left(FULL, 3)).toBe(`3 more matches that count aren't on the map. ${why}`);
		expect(left(SPARSE, 1)).toBe(`1 more match that counts isn't on the map. ${whyOne}`);
		expect(left(EMPTY, 3)).toBe(`3 matches that count aren't on the map. ${why}`);
		expect(left(EMPTY, 1)).toBe(`1 match that counts isn't on the map. ${whyOne}`);
		expect(left(FULL, 0)).toBeNull();
	});

	it('says what there is and what unlocks the map', () => {
		expect(mapUnlock(SPARSE)).toEqual({
			text: 'You have 3 Doubles matches with ratings.',
			unlock: 'Your map shows here after 2 more.'
		});
		expect(mapUnlock({ ...SPARSE, matchesCompared: 1, needed: 9 })).toEqual({
			text: 'You have 1 Doubles match with ratings.',
			unlock: 'Your map shows here after 9 more.'
		});
		expect(mapUnlock({ ...singles(EMPTY), minimum: 7 })).toEqual({
			text: 'You have no Singles matches with ratings yet.',
			unlock: 'Your map shows here after 7.'
		});
	});

	it('names the list of the matches at one spot', () => {
		expect(spotTitle(3)).toBe('3 matches at this spot');
	});

	it('goes by the state the backend sent', () => {
		expect([FULL, SPARSE, EMPTY].map(mapState)).toEqual(['full', 'sparse', 'empty']);
	});

	it('says what the chart shows to a screen reader', () => {
		expect(mapFigureCaption(FULL, true)).toBe(
			"6 Doubles matches by date and the other team's rating, oldest first, with your own rating as a line."
		);
		expect(mapFigureCaption(singles(FULL), false)).toBe(
			"6 Singles matches by date and the other player's rating, oldest first."
		);
	});

	it('never picks a reason or vouches for a rating', () => {
		const all = [FULL, SPARSE, EMPTY, singles(FULL)].flatMap((map) => [
			mapSummary(FULL),
			mapNote({ ...map, olderMatchesCount: 2 }, true),
			mapLeftOut({ ...map, matchesLeftOut: 2 }),
			JSON.stringify(mapUnlock(map))
		]);
		expect(all.join(' ')).not.toMatch(/accura|trust|confiden|odds|OPEN rating/i);
	});
});

describe('the line', () => {
	beforeEach(() => goTo('UTC', 0));

	it("is the picked format's changes from the first match's day on, oldest first, as sent", () => {
		// Newest first, as the history has them.
		const history = [
			change('2026-10-20T09:00:00Z', 3.456),
			change('2026-10-12T09:00:00Z', 2.9, { format: 'singles' }),
			change('2026-10-12T09:00:00Z', 3.4),
			change('2026-10-01T00:00:00Z', 3.3),
			change('2026-09-30T23:59:00Z', 3.2)
		];
		expect(mapLine(history, FULL)).toEqual([
			[
				{ time: utc('2026-10-01T00:00:00Z'), value: 3.3 },
				{ time: utc('2026-10-12T09:00:00Z'), value: 3.4 },
				{ time: utc('2026-10-20T09:00:00Z'), value: 3.456 }
			]
		]);
	});

	it('breaks where a recount removed the rating', () => {
		const history = [
			change('2026-10-20T09:00:00Z', 3.5),
			change('2026-10-19T09:00:00Z', 3.4),
			change('2026-10-12T09:00:00Z', 3.3, { kind: 'removed' }),
			change('2026-10-05T09:00:00Z', 3.3),
			change('2026-10-02T09:00:00Z', 3.2)
		];
		expect(mapLine(history, FULL).map((run) => run.map((point) => point.value))).toEqual([
			[3.2, 3.3],
			[3.4, 3.5]
		]);
	});

	it('leaves out a lone change, which draws no line', () => {
		expect(mapLine([change('2026-10-12T09:00:00Z', 3.4)], FULL)).toEqual([]);
		expect(mapLine([], FULL)).toEqual([]);
	});
});

describe('the time scale', () => {
	beforeEach(() => goTo('UTC', 0));

	it('runs from the first match to the last match or change, whichever is later', () => {
		const [first, last] = [utc('2026-10-01'), utc('2026-10-30')];
		expect(mapTimes(FULL.matches, [])).toEqual([first, last]);
		const run = (time: string) => [
			[
				{ time: utc('2026-10-02'), value: 3.4 },
				{ time: utc(time), value: 3.5 }
			]
		];
		expect(mapTimes(FULL.matches, run('2026-10-03'))).toEqual([first, last]);
		expect(mapTimes(FULL.matches, run('2026-11-17T09:00:00Z'))).toEqual([
			first,
			utc('2026-11-17T09:00:00Z')
		]);
	});
});

describe("the player's own time zone", () => {
	const values = (history: Parameters<typeof mapLine>[0]) =>
		mapLine(history, FULL).map((run) => run.map((point) => point.value));

	it('keeps a change on the day of the first match in Auckland, still the day before in UTC', () => {
		goTo('Pacific/Auckland', -780);
		const later = change('2026-10-12T09:00:00Z', 3.4);
		expect(values([later, change('2026-09-30T20:00:00Z', 3.3)])).toEqual([[3.3, 3.4]]);
		// The day starts at 11:00 UTC, and the change just before it is on 30 Sep there.
		expect(values([later, change('2026-09-30T11:00:00Z', 3.3)])).toEqual([[3.3, 3.4]]);
		expect(values([later, change('2026-09-30T10:59:00Z', 3.3)])).toEqual([]);
	});

	it('leaves out a change from the day before in Los Angeles, already the day itself in UTC', () => {
		goTo('America/Los_Angeles', 420);
		const later = [change('2026-10-20T09:00:00Z', 3.5), change('2026-10-12T09:00:00Z', 3.4)];
		expect(values([...later, change('2026-10-01T06:59:00Z', 3.3)])).toEqual([[3.4, 3.5]]);
		expect(values([...later, change('2026-10-01T07:00:00Z', 3.3)])).toEqual([[3.3, 3.4, 3.5]]);
	});

	it.each([
		// Daylight saving time ends on 1 Nov 2026 in Los Angeles.
		['America/Los_Angeles', 420, '2026-11-01', '2026-11-01T07:00:00Z'],
		['America/Los_Angeles', 420, '2026-11-02', '2026-11-02T08:00:00Z'],
		// It starts on 27 Sep 2026 in Auckland.
		['Pacific/Auckland', -780, '2026-09-27', '2026-09-26T12:00:00Z'],
		['Pacific/Auckland', -780, '2026-09-28', '2026-09-27T11:00:00Z'],
		// It starts at midnight on 6 Sep 2026 in Santiago, so that day starts at 01:00.
		['America/Santiago', 180, '2026-09-06', '2026-09-06T04:00:00Z']
	])('places a match at the start of its day in %s (%i, %s)', (tz, offset, playedOn, start) => {
		goTo(tz, offset);
		const [match] = matchesOf({ playedOn });
		expect(new Date(playedAt(match)).toISOString()).toBe(new Date(start).toISOString());
		expect(mapTimes([match], [])).toEqual([utc(start), utc(start)]);
	});
});

describe('marksAt', () => {
	it('finds each mark with its center within 8px of the one picked, and that one', () => {
		const marks = [
			{ x: 0, y: 0 },
			{ x: 8, y: 0 },
			{ x: 6, y: 6 },
			{ x: 0, y: 7 },
			{ x: 0, y: 15 }
		];
		expect(marksAt(marks, 0)).toEqual([0, 1, 3]);
		expect(marksAt(marks, 4)).toEqual([3, 4]);
		expect(
			marksAt(
				[
					{ x: 0, y: 0 },
					{ x: 0, y: 8.5 }
				],
				0
			)
		).toEqual([0]);
	});
});
