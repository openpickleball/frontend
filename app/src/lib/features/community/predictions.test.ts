import { describe, expect, it } from 'vitest';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import {
	PREDICTION_COLUMNS,
	percentText,
	predictionNote,
	predictionRows,
	predictionSource,
	predictionState,
	predictionSummary,
	toPredictionResults
} from './predictions.js';
import type { PredictionGroup } from './types.js';

const results = toPredictionResults(PREDICTION_RESULTS);
const [small] = results.groups;
const full = results.groups[1];

/** A group that turned out `rate` against a predicted 50%. */
const group = (rate: number): PredictionGroup => ({ ...full, predictedChance: 0.5, winRate: rate });

describe('toPredictionResults', () => {
	it('keeps every value as sent', () => {
		expect(results).toMatchObject({
			demonstration: true,
			matchesCount: 285,
			clubsCount: 1,
			format: 'doubles',
			limits: PREDICTION_RESULTS.limits,
			reportUrl: PREDICTION_RESULTS.report_url,
			methodUrl: PREDICTION_RESULTS.method_url,
			smallGroupMatches: 20
		});
		expect(small).toEqual({
			chanceFrom: 0.1,
			chanceTo: 0.2,
			predictedChance: 0.146,
			winRate: 0.2,
			winRateLow: 0,
			winRateHigh: 0.6,
			matchesCount: 5,
			small: true
		});
	});
});

describe('percentText', () => {
	it.each([
		[0.146, '14.6%'],
		[0.2, '20%'],
		[0.575, '57.5%'],
		[0, '0%'],
		[1, '100%']
	])('shows %f as %s, up to one decimal', (value, text) => {
		expect(percentText(value)).toBe(text);
	});
});

describe('predictionState', () => {
	it('is empty with no groups, sparse when every group is small, and full otherwise', () => {
		expect(predictionState([])).toBe('empty');
		expect(predictionState([small])).toBe('sparse');
		expect(predictionState([small, full])).toBe('full');
	});
});

describe('predictionSummary', () => {
	it('counts the published groups on each side', () => {
		expect(predictionSummary(results.groups)).toBe(
			'Teams won more often than predicted in 5 of 9 groups, less often in 3, and as often as predicted in 1.'
		);
	});

	it.each([
		[[0.6], 'Teams won more often than predicted in 1 of 1 group.'],
		[[0.6, 0.4], 'Teams won more often than predicted in 1 of 2 groups and less often in 1.'],
		[
			[0.4, 0.4, 0.5],
			'Teams won less often than predicted in 2 of 3 groups and as often as predicted in 1.'
		],
		[[0.5, 0.5], 'Teams won as often as predicted in 2 of 2 groups.']
	])('leaves out a part with no group: %j', (rates, text) => {
		expect(predictionSummary(rates.map(group))).toBe(text);
	});
});

describe('predictionSource', () => {
	it('says where the numbers come from, in the singular and the plural', () => {
		expect(predictionSource(results)).toBe(
			'Based on 285 doubles matches at 1 club, from a published test. They are not matches recorded in OPEN.'
		);
		expect(predictionSource({ ...results, matchesCount: 1, clubsCount: 2 })).toMatch(
			/^Based on 1 doubles match at 2 clubs, /
		);
	});
});

describe('predictionNote', () => {
	const base =
		'Each dot is a group of matches where the engine gave one team a similar chance to win. The thin line is the 95% range for how often they won.';

	it('explains a hollow dot only when a group is small, with the limit as sent', () => {
		expect(predictionNote(results)).toBe(
			`${base} A hollow dot is a small group, with fewer than 20 matches, so it says little.`
		);
		expect(predictionNote({ ...results, smallGroupMatches: 25 })).toContain('fewer than 25');
		expect(predictionNote({ ...results, groups: [full] })).toBe(base);
	});
});

describe('predictionRows', () => {
	it('has every group in the order sent, with a small one named in words', () => {
		const rows = predictionRows(results.groups);
		expect(PREDICTION_COLUMNS.map((column) => column.label)).toEqual([
			'Chance given',
			'Average chance',
			'Won',
			'95% range',
			'Matches'
		]);
		expect(rows).toHaveLength(9);
		expect(rows[0].cells).toEqual(['10% to 20%', '14.6%', '20%', '0% to 60%', '5 (small group)']);
		expect(rows[1].cells).toEqual(['20% to 30%', '26.5%', '23.1%', '6.4% to 40.7%', '26']);
	});
});
