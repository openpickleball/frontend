import { describe, expect, it } from 'vitest';
import {
	CHART_RANGES,
	inRange,
	offeredRanges,
	parseRange,
	rangeCutoff,
	rangeEmptyText,
	rangeNothingText,
	shownRange,
	withRange
} from './chart-range.js';
import type { RatingChange } from './types.js';

// Made-up changes. Dates are built in the device's time zone, as the cutoff is.

function change(recordedAt: Date, more: Partial<RatingChange> = {}): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: recordedAt.toISOString(),
		match: null,
		delta: 0.02,
		...more
	};
}

const NOW = new Date(2026, 11, 12, 12, 0);

describe('CHART_RANGES', () => {
	it('lists All time, then each range from longest to shortest', () => {
		expect(CHART_RANGES.map((range) => range.label)).toEqual([
			'All time',
			'1 year',
			'6 months',
			'3 months',
			'1 month'
		]);
		expect(CHART_RANGES.map((range) => range.value)).toEqual(['all', '1y', '6m', '3m', '1m']);
	});
});

describe('parseRange', () => {
	it('reads each range', () => {
		for (const value of ['1y', '6m', '3m', '1m'] as const) expect(parseRange(value)).toBe(value);
	});

	it('reads anything else as All time', () => {
		for (const value of [null, '', 'all', '2y', '1M', ' 1m']) expect(parseRange(value)).toBe('all');
	});
});

describe('withRange', () => {
	it('leaves the query alone for All time', () => {
		expect(withRange('', 'all')).toBe('');
		expect(withRange('?format=singles', 'all')).toBe('?format=singles');
	});

	it('starts a query, or adds to one after the format', () => {
		expect(withRange('', '1m')).toBe('?range=1m');
		expect(withRange('?format=singles', '6m')).toBe('?format=singles&range=6m');
	});
});

describe('rangeCutoff', () => {
	it('has none for All time', () => {
		expect(rangeCutoff('all', NOW)).toBeNull();
	});

	it('goes back whole calendar months, keeping the time of day', () => {
		expect(rangeCutoff('1y', NOW)).toEqual(new Date(2025, 11, 12, 12, 0));
		expect(rangeCutoff('6m', NOW)).toEqual(new Date(2026, 5, 12, 12, 0));
		expect(rangeCutoff('3m', NOW)).toEqual(new Date(2026, 8, 12, 12, 0));
		expect(rangeCutoff('1m', NOW)).toEqual(new Date(2026, 10, 12, 12, 0));
	});

	it('clamps the day to the end of a shorter month', () => {
		expect(rangeCutoff('1m', new Date(2026, 2, 31, 8))).toEqual(new Date(2026, 1, 28, 8));
		expect(rangeCutoff('1m', new Date(2028, 2, 31, 8))).toEqual(new Date(2028, 1, 29, 8));
		expect(rangeCutoff('3m', new Date(2026, 4, 31, 8))).toEqual(new Date(2026, 1, 28, 8));
		expect(rangeCutoff('6m', new Date(2026, 7, 31, 8))).toEqual(new Date(2026, 1, 28, 8));
		expect(rangeCutoff('1y', new Date(2028, 1, 29, 8))).toEqual(new Date(2027, 1, 28, 8));
	});

	it('crosses into the year before', () => {
		expect(rangeCutoff('3m', new Date(2027, 0, 15, 9))).toEqual(new Date(2026, 9, 15, 9));
	});
});

describe('inRange', () => {
	const changes = [
		change(new Date(2026, 11, 1)),
		change(new Date(2026, 10, 12, 12, 0)),
		change(new Date(2026, 10, 12, 11, 59)),
		change(new Date(2026, 5, 1)),
		change(new Date(2024, 0, 1))
	];

	it('keeps every change for All time', () => {
		expect(inRange(changes, 'all', NOW)).toEqual(changes);
	});

	it('keeps changes on or after the cutoff, in the order given', () => {
		expect(inRange(changes, '1m', NOW)).toEqual(changes.slice(0, 2));
		expect(inRange(changes, '1y', NOW)).toEqual(changes.slice(0, 4));
	});
});

describe('offeredRanges', () => {
	it('offers only All time with no point', () => {
		expect(offeredRanges([], NOW)).toEqual(['all']);
	});

	it('offers only All time when every point is in the last month', () => {
		expect(
			offeredRanges([change(new Date(2026, 11, 1)), change(new Date(2026, 11, 2))], NOW)
		).toEqual(['all']);
	});

	it('hides a range that keeps as many points as the next longer one', () => {
		// Two points this month, one more in the last 3 months (so 6 months adds none), one more in
		// the last year, one older.
		const points = [
			change(new Date(2026, 11, 1)),
			change(new Date(2026, 11, 2)),
			change(new Date(2026, 9, 1)),
			change(new Date(2026, 1, 1)),
			change(new Date(2025, 1, 1))
		];
		expect(offeredRanges(points, NOW)).toEqual(['all', '1y', '6m', '1m']);
	});

	it('offers an empty range when the next longer one has a point', () => {
		const points = [change(new Date(2026, 10, 1)), change(new Date(2025, 0, 1))];
		expect(offeredRanges(points, NOW)).toEqual(['all', '1y', '1m']);
		expect(inRange(points, '1m', NOW)).toEqual([]);
	});

	it('offers each range when each keeps fewer points', () => {
		const points = [
			change(new Date(2026, 11, 1)),
			change(new Date(2026, 9, 1)),
			change(new Date(2026, 7, 1)),
			change(new Date(2026, 1, 1)),
			change(new Date(2025, 1, 1))
		];
		expect(offeredRanges(points, NOW)).toEqual(['all', '1y', '6m', '3m', '1m']);
	});
});

describe('shownRange', () => {
	it('shows the pick when it is offered', () => {
		expect(shownRange('3m', ['all', '1y', '3m', '1m'])).toBe('3m');
		expect(shownRange('all', ['all'])).toBe('all');
	});

	it('shows the shortest offered range longer than the pick', () => {
		expect(shownRange('6m', ['all', '1y', '3m', '1m'])).toBe('1y');
		expect(shownRange('3m', ['all', '1m'])).toBe('all');
		expect(shownRange('1m', ['all'])).toBe('all');
	});
});

describe('rangeEmptyText', () => {
	it('names the format and the range', () => {
		expect(rangeEmptyText('doubles', '1m')).toBe('No Doubles rating changes in the last month.');
		expect(rangeEmptyText('singles', '3m')).toBe('No Singles rating changes in the last 3 months.');
		expect(rangeEmptyText('singles', '6m')).toBe('No Singles rating changes in the last 6 months.');
		expect(rangeEmptyText('doubles', '1y')).toBe('No Doubles rating changes in the last year.');
	});
});

describe('rangeNothingText', () => {
	it('names the range', () => {
		expect(rangeNothingText('1m')).toBe('Nothing to chart in the last month.');
		expect(rangeNothingText('3m')).toBe('Nothing to chart in the last 3 months.');
		expect(rangeNothingText('6m')).toBe('Nothing to chart in the last 6 months.');
		expect(rangeNothingText('1y')).toBe('Nothing to chart in the last year.');
	});
});
