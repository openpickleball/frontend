import { describe, expect, it } from 'vitest';
import { EMPTY, FULL, SPARSE, matchesWith } from './performance-testing.js';
import {
	RESULTS_TITLE,
	differenceText,
	latestMatches,
	resultName,
	resultsAxis,
	resultsCaption,
	resultsFigureCaption,
	resultsNote,
	resultsRows,
	resultsState,
	resultsSummary,
	resultsUnlock
} from './performance.js';
import type { Performance } from './types.js';

const with_ = (base: Performance, more: Partial<Performance>): Performance => ({
	...base,
	...more
});

describe('differenceText', () => {
	it.each([
		[0.058, '+5.8'],
		[-0.031, '−3.1'],
		[0.2, '+20.0'],
		[0.0004, '0.0'],
		[-0.0004, '0.0'],
		[0, '0.0']
	])('writes %d as points in every 100: %s', (difference, text) => {
		expect(differenceText(difference)).toBe(text);
	});
});

describe('resultsState', () => {
	it.each([
		['full', FULL],
		['sparse', SPARSE],
		['empty', EMPTY],
		['empty', with_(EMPTY, { matchesLeftOut: 3 })]
	] as const)('is %s', (state, performance) => {
		expect(resultsState(performance)).toBe(state);
	});
});

describe('resultsSummary', () => {
	it.each([
		[
			0.032,
			12,
			'On average, your team won 3.2 more points in every 100 than the ratings predicted, over 12 Doubles matches in the last year.'
		],
		[
			-0.032,
			12,
			'On average, your team won 3.2 fewer points in every 100 than the ratings predicted, over 12 Doubles matches in the last year.'
		],
		[
			-0.0004,
			5,
			'On average, your team won about as many points as the ratings predicted, over 5 Doubles matches in the last year.'
		]
	])('says an average of %d as sent', (averageDifference, matchesCompared, text) => {
		expect(resultsSummary(with_(FULL, { averageDifference, matchesCompared }), 'doubles')).toBe(
			text
		);
	});
});

describe('resultsUnlock', () => {
	it('says how many were compared, and how many more it takes', () => {
		expect(resultsUnlock(SPARSE, 'doubles')).toEqual({
			text: "We've compared 3 of your Doubles matches from the last year.",
			unlock: 'Your average shows here after 2 more.'
		});
		expect(resultsUnlock(with_(SPARSE, { matchesCompared: 1, needed: 6 }), 'singles')).toEqual({
			text: "We've compared 1 of your Singles matches from the last year.",
			unlock: 'Your average shows here after 6 more.'
		});
	});

	it('tells no match from no match to compare', () => {
		const unlock = 'Your average shows here after 5 matches we can compare.';
		expect(resultsUnlock(EMPTY, 'singles')).toEqual({
			text: 'You have no Singles matches that count in the last year.',
			unlock
		});
		expect(resultsUnlock(with_(EMPTY, { matchesLeftOut: 1 }), 'doubles')).toEqual({
			text: 'None of your Doubles matches from the last year can be compared with a prediction right now.',
			unlock
		});
	});
});

describe('resultsNote', () => {
	const DOTS =
		'Each dot is one match. Above the line, your team won more of the points than the ratings predicted. Below it, fewer. These values can change when ratings are recalculated.';

	it('says what the dots are', () => {
		expect(resultsNote(FULL)).toBe(DOTS);
	});

	it.each([
		[2, "2 more matches that count aren't compared."],
		[1, "1 more match that counts isn't compared."]
	])('counts %d left out, and gives no reason', (matchesLeftOut, text) => {
		expect(resultsNote(with_(SPARSE, { matchesLeftOut }))).toBe(`${DOTS} ${text}`);
	});

	it('says that the average covers more than the 30 drawn', () => {
		const many = with_(FULL, {
			matches: matchesWith(...Array.from({ length: 31 }, () => 0.01)),
			matchesCompared: 31
		});
		expect(resultsNote(many)).toBe(
			`The chart shows your latest 30 matches. The average covers all 31. ${DOTS}`
		);
		expect(resultsNote(with_(many, { matches: many.matches.slice(1), matchesCompared: 30 }))).toBe(
			DOTS
		);
	});
});

describe('the matches drawn', () => {
	it('are the latest 30, in the order sent', () => {
		const matches = matchesWith(...Array.from({ length: 31 }, () => 0.01));
		expect(latestMatches({ ...FULL, matches }).map((match) => match.code)).toEqual(
			matches.slice(1).map((match) => match.code)
		);
	});

	it('are named with the difference as sent, not the two shares subtracted', () => {
		const [above, below, , level] = FULL.matches;
		expect(resultName(above)).toBe(
			'1 Oct 2026: 5.8 more points in every 100 than predicted, 58.1% actual, 52.3% predicted'
		);
		expect(resultName(below)).toBe(
			'2 Oct 2026: 3.1 fewer points in every 100 than predicted, 58.1% actual, 52.3% predicted'
		);
		expect(resultName(level)).toBe('4 Oct 2026: as predicted, 58.1% actual, 52.3% predicted');
	});

	it('are in the table newest first', () => {
		expect(resultsRows(SPARSE.matches)).toEqual([
			{ key: 'M-3', cells: ['3 Oct 2026', '52.3%', '58.1%', '+12.0'] },
			{ key: 'M-2', cells: ['2 Oct 2026', '52.3%', '58.1%', '−3.1'] },
			{ key: 'M-1', cells: ['1 Oct 2026', '52.3%', '58.1%', '+5.8'] }
		]);
	});
});

describe('resultsAxis', () => {
	it.each([
		['both sides', [0.058, -0.031]],
		['all above', [0.21, 0.3]],
		['all below', [-0.21, -0.3]],
		['level', [0]],
		['as far as it goes', [1, -1]]
	])('always has a line at 0 and holds every dot: %s', (_, differences) => {
		const axis = resultsAxis(matchesWith(...differences));
		expect(axis.ticks).toContain(0);
		expect(axis.min).toBeLessThan(axis.max);
		expect(axis.min).toBeLessThanOrEqual(Math.min(...differences) * 100);
		expect(axis.max).toBeGreaterThanOrEqual(Math.max(...differences) * 100);
		expect(axis.ticks.length).toBeLessThanOrEqual(5);
	});
});

it('never says more than the numbers do', () => {
	const said = [
		RESULTS_TITLE,
		...[FULL, SPARSE, EMPTY, with_(EMPTY, { matchesLeftOut: 2 })].flatMap((one) => [
			resultsSummary(one, 'doubles'),
			resultsNote(with_(one, { matchesLeftOut: 2 })),
			...Object.values(resultsUnlock(one, 'doubles')),
			...one.matches.map(resultName)
		]),
		resultsCaption('doubles'),
		resultsFigureCaption(6, 'doubles')
	].join(' ');
	expect(said).not.toMatch(
		/accura|trust|confiden|\bodds\b|\bbet|\bbeat|OPEN rating|chance|because|inactive/i
	);
});
