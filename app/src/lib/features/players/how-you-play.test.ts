import { afterEach, describe, expect, it } from 'vitest';
import {
	closeGamesRows,
	closeGamesSummary,
	closeGamesUnlock,
	comebacksCaption,
	comebacksRows,
	comebacksSummary,
	comebacksUnlock,
	decidingGamesCaption,
	decidingGamesRows,
	decidingGamesSummary,
	decidingGamesUnlock,
	pointsRows,
	pointsSummary,
	pointsTrend,
	pointsUnlock,
	shareText,
	trendAxis,
	trendName,
	trendNote,
	type PointsTrend
} from './how-you-play.js';
import { formatPlayedOn } from './ratings.js';
import type { Comebacks, InsightsMatch, WonAndLost } from './types.js';

// The words and numbers of "How you play" (frontend#788). Made-up matches.

const part = (more: Partial<WonAndLost> = {}): WonAndLost => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 9,
	lost: 5,
	share: 9 / 14,
	...more
});

/** One match a day from 1 October 2026, with these points won and lost. */
const matches = (...points: [number, number][]): InsightsMatch[] =>
	points.map(([pointsWon, pointsLost], index) => ({
		code: `M-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
		result: 'win',
		pointsWon,
		pointsLost
	}));

const even = (count: number) =>
	matches(...Array.from({ length: count }, (): [number, number] => [11, 11]));

describe('shareText', () => {
	it.each([
		[9 / 14, '64.3%'],
		[0, '0.0%'],
		[1, '100.0%'],
		// Exactly 28.75%, which 23 / 80 * 100 falls just under. Stats on the same page says 28.8%.
		[23 / 80, '28.8%']
	])('says %d as %s', (share, text) => expect(shareText(share)).toBe(text));
});

describe('close games', () => {
	it('sums up a ready part, with the share as sent', () => {
		expect(closeGamesSummary(part())).toBe('You won 9 of 14 close games (64.3%).');
		expect(closeGamesSummary(part({ won: 0, lost: 6, share: 0 }))).toBe(
			'You won 0 of 6 close games (0.0%).'
		);
		expect(closeGamesSummary(part({ share: null }))).toBe('You won 9 of 14 close games.');
	});

	it('says what there is and how many more it takes when sparse', () => {
		const sparse = (won: number, lost: number, needed: number) =>
			closeGamesUnlock(part({ state: 'sparse', won, lost, needed, share: null }), 'doubles');
		expect(sparse(1, 1, 3)).toEqual({
			text: 'You have played 2 close games and won 1.',
			unlock: 'Play 3 more to see your record here.'
		});
		expect(sparse(0, 1, 4).text).toBe('You have played 1 close game and won none.');
	});

	it('says there is none yet in the format when empty', () => {
		const empty = part({ state: 'empty', won: 0, lost: 0, needed: 5, share: null });
		expect(closeGamesUnlock(empty, 'doubles')).toEqual({
			text: 'You have no close Doubles games yet.',
			unlock: 'Your record shows here after 5 close games.'
		});
		expect(closeGamesUnlock(empty, 'singles').text).toBe('You have no close Singles games yet.');
	});

	it('has a row for each side, a side with none included', () => {
		expect(closeGamesRows(part({ lost: 0 })).map((row) => row.cells)).toEqual([
			['Won', '9'],
			['Lost', '0']
		]);
	});
});

const behind = (more: Partial<Comebacks> = {}): Comebacks => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 4,
	matchesCount: 5,
	share: 0.8,
	...more
});

describe('comebacks', () => {
	it('sums up a ready part, with the share as sent', () => {
		expect(comebacksSummary(behind())).toBe(
			'You won 4 of 5 matches where you lost game 1 (80.0%).'
		);
		expect(comebacksSummary(behind({ won: 0, matchesCount: 6, share: 0 }))).toBe(
			'You won 0 of 6 matches where you lost game 1 (0.0%).'
		);
		expect(comebacksSummary(behind({ share: null }))).toBe(
			'You won 4 of 5 matches where you lost game 1.'
		);
	});

	it('says what there is and how many more it takes when sparse', () => {
		const sparse = (won: number, matchesCount: number, needed: number) =>
			comebacksUnlock(
				behind({ state: 'sparse', won, matchesCount, needed, share: null }),
				'doubles'
			);
		expect(sparse(2, 3, 2)).toEqual({
			text: 'You have won 2 of 3 matches where you lost game 1.',
			unlock: 'Your record shows here after 2 more.'
		});
		expect(sparse(0, 3, 2).text).toBe('You have won 0 of 3 matches where you lost game 1.');
		expect(sparse(0, 1, 4).text).toBe('You have won 0 of 1 match where you lost game 1.');
	});

	it('says there is none so far in the format when empty', () => {
		const empty = behind({ state: 'empty', won: 0, matchesCount: 0, needed: 5, share: null });
		expect(comebacksUnlock(empty, 'doubles')).toEqual({
			text: 'So far, you have no best of 3 or best of 5 Doubles matches where you lost game 1.',
			unlock: 'Your record shows here after 5 of them.'
		});
		expect(comebacksUnlock(empty, 'singles').text).toContain('best of 5 Singles matches');
	});

	it('has a row for the won and one for all, and never one for lost', () => {
		expect(comebacksCaption('singles')).toBe('Singles matches where you lost game 1');
		expect(comebacksRows(behind()).map((row) => row.cells)).toEqual([
			['Won', '4'],
			['In all', '5']
		]);
	});
});

describe('deciding games', () => {
	it('sums up a ready part, with the share as sent', () => {
		expect(decidingGamesSummary(part({ won: 3, lost: 2, share: 0.6 }))).toBe(
			'You won 3 of 5 deciding games (60.0%).'
		);
		expect(decidingGamesSummary(part({ won: 0, lost: 5, share: 0 }))).toBe(
			'You won 0 of 5 deciding games (0.0%).'
		);
		expect(decidingGamesSummary(part({ won: 3, lost: 2, share: null }))).toBe(
			'You won 3 of 5 deciding games.'
		);
	});

	it('says what there is and how many more it takes when sparse', () => {
		const sparse = (won: number, lost: number, needed: number) =>
			decidingGamesUnlock(part({ state: 'sparse', won, lost, needed, share: null }), 'doubles');
		expect(sparse(2, 1, 2)).toEqual({
			text: 'You have played 3 deciding games and won 2.',
			unlock: 'Your record shows here after 2 more.'
		});
		expect(sparse(0, 1, 4).text).toBe('You have played 1 deciding game and won none.');
	});

	it('says there is none yet in the format when empty', () => {
		const empty = part({ state: 'empty', won: 0, lost: 0, needed: 5, share: null });
		expect(decidingGamesUnlock(empty, 'doubles')).toEqual({
			text: 'You have no deciding Doubles games yet.',
			unlock: 'Your record shows here after 5 deciding games.'
		});
		expect(decidingGamesUnlock(empty, 'singles').text).toBe(
			'You have no deciding Singles games yet.'
		);
	});

	it('has a row for each side, a side with none included', () => {
		expect(decidingGamesCaption('doubles')).toBe('Deciding games in your Doubles matches');
		expect(decidingGamesRows(part({ won: 3, lost: 0 })).map((row) => row.cells)).toEqual([
			['Won', '3'],
			['Lost', '0']
		]);
	});
});

describe('points won', () => {
	it('sums up a ready part', () => {
		expect(pointsSummary(0.53333, 'doubles')).toBe(
			'You won 53.3% of the points in your Doubles matches.'
		);
	});

	it('says what there is and how many more it takes when sparse', () => {
		const sparse = (won: number, lost: number, needed: number, played: number) =>
			pointsUnlock(part({ state: 'sparse', won, lost, needed, share: null }), played, 'doubles');
		expect(sparse(63, 57, 2, 3)).toEqual({
			text: 'You have won 63 of 120 points in 3 Doubles matches.',
			unlock: 'Play 2 more matches to see your trend.'
		});
		expect(sparse(9, 11, 4, 1).text).toBe('You have won 9 of 20 points in 1 Doubles match.');
		expect(sparse(50, 40, 1, 4).unlock).toBe('Play 1 more match to see your trend.');
		expect(sparse(0, 0, 2, 3).text).toBe(
			'You have played 3 Doubles matches with no points recorded.'
		);
	});

	it('says so when a ready part has no point played', () => {
		const none = part({ won: 0, lost: 0, share: null });
		expect(pointsUnlock(none, 6, 'singles')).toEqual({
			text: 'Your Singles matches have no points recorded.'
		});
	});
});

describe('the trend', () => {
	it('gives each match its share, and the share of all points over it and the 4 before it', () => {
		const { points, more } = pointsTrend(
			matches([11, 0], [0, 11], [11, 11], [22, 0], [0, 11], [30, 10])
		);
		expect(more).toBe(false);
		expect(points.map((point) => point.share)).toEqual([1, 0, 0.5, 1, 0, 0.75]);
		expect(points.map((point) => point.over)).toEqual([1, 2, 3, 4, 5, 5]);
		// Of all points, not a mean of the matches' shares.
		expect(points.map((point) => point.recent)).toEqual([
			1,
			0.5,
			22 / 44,
			44 / 66,
			44 / 77,
			63 / 106
		]);
	});

	it('leaves out a match with no point played, which takes no place in the 5', () => {
		const { points } = pointsTrend(
			matches([10, 0], [0, 0], [0, 10], [0, 10], [0, 10], [0, 10], [0, 10])
		);
		expect(points.map((point) => point.code)).toEqual(['M-1', 'M-3', 'M-4', 'M-5', 'M-6', 'M-7']);
		expect(points.map((point) => point.recent)).toEqual([1, 0.5, 10 / 30, 0.25, 0.2, 0]);
	});

	it('keeps the latest 30, whose line still uses the matches before them', () => {
		expect(pointsTrend(even(30))).toMatchObject({ more: false });
		expect(pointsTrend(even(30)).points).toHaveLength(30);
		const long = pointsTrend([...matches([44, 0]), ...even(33).slice(1)]);
		expect(long.more).toBe(true);
		expect(long.points).toHaveLength(30);
		expect(long.points[0]).toMatchObject({ code: 'M-4', over: 4, recent: 77 / 110 });
	});

	it('explains the dots and the line, and says when the start or older matches are left out', () => {
		const note = (count: number) => trendNote(pointsTrend(even(count)));
		const both = 'Each dot is one match. The line is your share over 5 matches in a row';
		expect(note(5)).toBe(`${both}, or fewer at the start.`);
		expect(note(31)).toBe(
			`The chart shows your latest 30 matches. ${both}, or fewer at the start.`
		);
		expect(note(34)).toBe(`The chart shows your latest 30 matches. ${both}.`);
	});

	it.each([
		['shares close to even', [[11, 9]], 50, 55],
		['a share of 0%', [[0, 11]], 0, 50],
		['a share of 100%', [[11, 0]], 50, 100],
		[
			'both ends',
			[
				[11, 0],
				[0, 11]
			],
			0,
			100
		]
	] as [string, [number, number][], number, number][])(
		'with %s, the axis holds 50 and never passes 0 or 100',
		(_, points, min, max) => {
			const axis = trendAxis(pointsTrend(matches(...points)));
			expect(axis).toMatchObject({ min, max });
			expect(axis.ticks).toContain(50);
			expect(axis.ticks.every(Number.isInteger)).toBe(true);
		}
	);

	it('names a match with its date, its points and what the line covers there', () => {
		const { points } = pointsTrend(matches([33, 30], [11, 11], [11, 11], [11, 11], [11, 11]));
		expect(trendName(points[0])).toBe('1 Oct 2026: 52.4% of points, 33 to 30, 52.4% over 1 match');
		expect(trendName(points[2])).toBe(
			'3 Oct 2026: 50.0% of points, 11 to 11, 51.4% over 3 matches'
		);
		expect(trendName(points[4])).toBe(
			'5 Oct 2026: 50.0% of points, 11 to 11, 51.0% over the last 5 matches'
		);
	});

	it('has a table row per drawn match, newest first', () => {
		const trend: PointsTrend = pointsTrend(matches([33, 30], [0, 0], [0, 11]));
		expect(pointsRows(trend)).toEqual([
			{ key: 'M-3', cells: ['3 Oct 2026', '0 to 11', '0.0%', '44.6%'] },
			{ key: 'M-1', cells: ['1 Oct 2026', '33 to 30', '52.4%', '52.4%'] }
		]);
	});
});

describe('formatPlayedOn', () => {
	const zone = process.env.TZ;
	afterEach(() => {
		if (zone === undefined) delete process.env.TZ;
		else process.env.TZ = zone;
	});

	it.each([
		['Pacific/Pago_Pago', 660],
		['Pacific/Kiritimati', -840]
	])('keeps the calendar date in %s', (tz, offset) => {
		process.env.TZ = tz;
		expect(new Date('2026-11-08').getTimezoneOffset()).toBe(offset);
		expect(formatPlayedOn('2026-11-08')).toBe('8 Nov 2026');
	});
});
