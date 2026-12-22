import { describe, expect, it } from 'vitest';
import {
	latestMatches,
	latestNote,
	markName,
	splitOf,
	splitRows,
	splitSummary,
	splitUnlock,
	streaksCaption,
	streaksRows,
	streaksSummary,
	streaksUnlock,
	varietyFigures,
	varietyNote,
	varietyUnlock
} from './how-you-play-more.js';
import { formatStats } from './stats-testing.js';
import type { FormatStats, InsightsMatch, MatchResult, Streaks, Variety } from './types.js';

// The words and numbers of Streaks, Variety of play and Doubles and singles in "How you play"
// (frontend#789). Made-up matches.

const streaks = (more: Partial<Streaks> = {}): Streaks => ({
	state: 'ready',
	minimum: 3,
	needed: 0,
	currentResult: 'loss',
	currentLength: 2,
	bestWin: 5,
	...more
});

const variety = (more: Partial<Variety> = {}): Variety => ({
	state: 'ready',
	minimum: 3,
	needed: 0,
	partners: 11,
	opponents: 19,
	...more
});

/** One match a day from 1 October 2026, with these results. */
const matches = (...results: MatchResult[]): InsightsMatch[] =>
	results.map((result, index) => ({
		code: `M-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
		result,
		pointsWon: 11,
		pointsLost: 9
	}));

const wins = (count: number) => matches(...Array.from({ length: count }, () => 'win' as const));

describe('streaks', () => {
	it.each([
		[{}, 'Your best run is 5 wins in a row, and your latest run is 2 losses.'],
		[{ bestWin: 1, currentLength: 1 }, 'Your best run is 1 win, and your latest run is 1 loss.'],
		[
			{ currentResult: 'win', currentLength: 1 },
			'Your best run is 5 wins in a row, and your latest run is 1 win.'
		],
		[
			{ currentResult: 'win', currentLength: 5 },
			'Your best run is 5 wins in a row, and your latest run is 5 wins.'
		],
		// The newest match has no winner, so there is no latest run.
		[{ currentResult: null, currentLength: 0 }, 'Your best run is 5 wins in a row.'],
		[{ bestWin: 1, currentResult: null, currentLength: 0 }, 'Your best run is 1 win.'],
		[{ bestWin: 0, currentLength: 4 }, 'You have no Doubles wins yet.']
	] as [Partial<Streaks>, string][])('sums up %o', (more, text) => {
		expect(streaksSummary(streaks(more), 'doubles')).toBe(text);
	});

	it('names the format with no win', () => {
		expect(streaksSummary(streaks({ bestWin: 0 }), 'singles')).toBe(
			'You have no Singles wins yet.'
		);
	});

	it('says what there is and how many more it takes when sparse, with no run', () => {
		const sparse = (needed: number, played: number) =>
			streaksUnlock(streaks({ state: 'sparse', needed }), played, 'doubles');
		expect(sparse(1, 2)).toEqual({
			text: 'You have played 2 Doubles matches.',
			unlock: 'Play 1 more match to see your best run.'
		});
		expect(sparse(2, 1)).toEqual({
			text: 'You have played 1 Doubles match.',
			unlock: 'Play 2 more matches to see your best run.'
		});
	});

	it('keeps the latest 10, oldest first, and says when there are older ones', () => {
		expect(latestMatches(wins(12)).map((match) => match.code)).toEqual(
			[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((day) => `M-${day}`)
		);
		expect(latestMatches(wins(2))).toHaveLength(2);
		const all = 'Your matches, oldest first.';
		expect(latestNote(streaks(), wins(2))).toBe(all);
		expect(latestNote(streaks(), wins(10))).toBe(all);
		expect(latestNote(streaks(), wins(11))).toBe(
			'Your latest 10 matches, oldest first. Your best run can be older.'
		);
		expect(streaksCaption(wins(10), 'doubles')).toBe('Your Doubles matches, newest first');
		expect(streaksCaption(wins(11), 'singles')).toBe(
			'Your latest 10 Singles matches, newest first'
		);
	});

	it('names a mark and a row by its date and result, and no winner as neither', () => {
		const three = matches('win', 'neither', 'loss');
		expect(three.map(markName)).toEqual([
			'1 Oct 2026: Won',
			'2 Oct 2026: No winner',
			'3 Oct 2026: Lost'
		]);
		expect(streaksRows(three)).toEqual([
			{ key: 'M-3', cells: ['3 Oct 2026', 'Lost'] },
			{ key: 'M-2', cells: ['2 Oct 2026', 'No winner'] },
			{ key: 'M-1', cells: ['1 Oct 2026', 'Won'] }
		]);
		expect(streaksRows(wins(12))).toHaveLength(10);
	});
});

describe('variety of play', () => {
	it('gives the figures as sent, and never 0 partners for singles', () => {
		expect(varietyFigures(variety())).toEqual([
			['Partners', '11'],
			['Opponents', '19']
		]);
		expect(varietyFigures(variety({ partners: null }))).toEqual([['Opponents', '19']]);
	});

	it.each([
		[1, 2, 'You have played with 1 partner and against 2 opponents.'],
		[2, 1, 'You have played with 2 partners and against 1 opponent.'],
		[null, 1, 'You have played against 1 opponent.'],
		[null, 2, 'You have played against 2 opponents.']
	])('says what there is when sparse: %s and %d', (partners, opponents, text) => {
		const part = variety({ state: 'sparse', needed: 1, partners, opponents });
		expect(varietyUnlock(part)).toEqual({
			text,
			unlock: 'Play 1 more match to see your totals here.'
		});
		expect(varietyUnlock({ ...part, needed: 2 }).unlock).toBe(
			'Play 2 more matches to see your totals here.'
		);
	});

	it('says how it helps reliability, with no partners for singles', () => {
		expect(varietyNote(variety())).toBe(
			'Playing with and against different people helps raise your reliability.'
		);
		expect(varietyNote(variety({ partners: null }))).toBe(
			'Playing against different people helps raise your reliability.'
		);
	});
});

describe('doubles and singles', () => {
	const doubles = (more: Partial<FormatStats> = {}) =>
		formatStats({ matchesPlayed: 9, wins: 5, losses: 3, pointsWonPercentage: 51.46, ...more });
	const singles = (more: Partial<FormatStats> = {}) =>
		formatStats({
			format: 'singles',
			matchesPlayed: 3,
			wins: 1,
			losses: 2,
			pointsWonPercentage: 55.2,
			...more
		});
	const said = (...formats: FormatStats[]) => splitUnlock(splitOf(formats));

	it('is ready with 3 matches and points in each, Doubles first, as sent', () => {
		const split = splitOf([singles(), doubles(), formatStats({ format: 'mixed_doubles' })]);
		expect(splitUnlock(split)).toBeNull();
		expect(splitSummary(split)).toBe(
			'You won 51.5% of the points in Doubles and 55.2% in Singles.'
		);
		expect(splitRows(split)).toEqual([
			{ key: 'doubles', cells: ['Doubles', '9', '5', '3', '51.5%'] },
			{ key: 'singles', cells: ['Singles', '3', '1', '2', '55.2%'] }
		]);
	});

	it('counts a share of 0% as points recorded', () => {
		expect(said(doubles(), singles({ pointsWonPercentage: 0 }))).toBeNull();
	});

	it.each([
		[
			[doubles(), singles({ matchesPlayed: 2 })],
			'You have played 9 Doubles matches and 2 Singles matches.',
			'Play 1 more Singles match to compare them.'
		],
		[
			[doubles({ matchesPlayed: 1 }), singles()],
			'You have played 1 Doubles match and 3 Singles matches.',
			'Play 2 more Doubles matches to compare them.'
		],
		[
			[doubles({ matchesPlayed: 1 }), singles({ matchesPlayed: 2 })],
			'You have played 1 Doubles match and 2 Singles matches.',
			'Play 2 more Doubles matches and 1 more Singles match to compare them.'
		],
		// A format with no counted match is not sent.
		[
			[doubles()],
			'You have played 9 Doubles matches and no Singles matches.',
			'Play 3 more Singles matches to compare them.'
		],
		// Too few matches comes before no points.
		[
			[doubles({ pointsWonPercentage: null }), singles({ matchesPlayed: 1 })],
			'You have played 9 Doubles matches and 1 Singles match.',
			'Play 2 more Singles matches to compare them.'
		]
	])('says how many more each format needs, case %#', (formats, text, unlock) => {
		expect(said(...formats)).toEqual({ text, unlock });
	});

	it('says which matches have no points recorded', () => {
		const none = { pointsWonPercentage: null };
		expect(said(doubles(), singles(none))).toEqual({
			text: 'Your Singles matches have no points recorded, so there is nothing to compare.'
		});
		expect(said(doubles(none), singles())).toEqual({
			text: 'Your Doubles matches have no points recorded, so there is nothing to compare.'
		});
		expect(said(doubles(none), singles(none))).toEqual({
			text: 'Your matches have no points recorded, so there is nothing to compare.'
		});
	});
});
