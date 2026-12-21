import { describe, expect, it } from 'vitest';
import {
	CHART_KEY,
	changeText,
	chartFormats,
	chartSeries,
	defaultChartFormat,
	deltaClass,
	formatDelta,
	levelSummary,
	mainFormatChanges,
	pointClass,
	scaleLinear,
	valueAxis
} from './rating-history-chart.js';
import type { RatingChange } from './types.js';

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

// Newest first, as the backend sends them.
const NEWEST_FIRST: RatingChange[] = [
	change({ format: 'mixed_doubles', value: 3.42, recordedAt: '2026-11-17T09:00:00Z' }),
	change({ format: 'singles', kind: 'removed', value: 2.95, recordedAt: '2026-11-16T09:00:00Z' }),
	change({
		format: 'mixed_doubles',
		kind: 'replay',
		value: 3.38,
		recordedAt: '2026-11-16T09:00:00Z'
	}),
	change({ format: 'singles', value: 3.0, recordedAt: '2026-11-12T09:00:00Z' }),
	change({ format: 'mixed_doubles', value: 3.4, recordedAt: '2026-11-14T09:00:00Z' }),
	change({ format: 'singles', value: 2.95, recordedAt: '2026-11-09T09:00:00Z' }),
	change({ format: 'doubles', kind: 'removed', value: 3.1, recordedAt: '2026-11-08T09:00:00Z' })
];

describe('chartFormats', () => {
	it('lists the formats with a point to plot, Singles and Doubles first', () => {
		expect(chartFormats(NEWEST_FIRST)).toEqual(['singles', 'mixed_doubles']);
	});

	it('leaves out a format whose only changes were removed', () => {
		expect(chartFormats(NEWEST_FIRST)).not.toContain('doubles');
		expect(chartFormats([])).toEqual([]);
	});
});

describe('defaultChartFormat', () => {
	it('opens on a main format (Singles or Doubles) only while it is still rated', () => {
		// A recount removed the singles rating, so it opens on mixed doubles, still rated.
		expect(defaultChartFormat(NEWEST_FIRST)).toBe('mixed_doubles');
		const doublesNewer = [
			change({ format: 'doubles', recordedAt: '2026-11-13T09:00:00Z' }),
			...NEWEST_FIRST
		];
		expect(defaultChartFormat(doublesNewer)).toBe('doubles');
	});

	it('opens on the newest change of any format when no main format has a point', () => {
		const breakdownOnly = [
			change({ format: 'doubles_women', recordedAt: '2026-11-18T09:00:00Z' }),
			change({ format: 'mixed_doubles', recordedAt: '2026-11-17T09:00:00Z' }),
			change({ format: 'singles', kind: 'removed', recordedAt: '2026-11-16T09:00:00Z' })
		];
		expect(defaultChartFormat(breakdownOnly)).toBe('doubles_women');
	});

	it('skips a newest change in a format with nothing to plot', () => {
		const removedNewest = [
			change({ format: 'doubles', kind: 'removed', recordedAt: '2026-11-20T09:00:00Z' }),
			...NEWEST_FIRST
		];
		expect(defaultChartFormat(removedNewest)).toBe('mixed_doubles');
	});

	it('is null with nothing to plot', () => {
		expect(defaultChartFormat([])).toBeNull();
		expect(defaultChartFormat([change({ kind: 'removed' })])).toBeNull();
	});
});

describe('mainFormatChanges', () => {
	it('keeps only the Singles and Doubles changes, in the order sent', () => {
		expect(mainFormatChanges(NEWEST_FIRST)).toEqual([
			NEWEST_FIRST[1],
			NEWEST_FIRST[3],
			NEWEST_FIRST[5],
			NEWEST_FIRST[6]
		]);
	});

	it('keeps nothing from a history of only breakdown changes', () => {
		const breakdownOnly = [
			change({ format: 'mixed_doubles' }),
			change({ format: 'doubles_women' }),
			change({ format: 'doubles_men' })
		];
		expect(mainFormatChanges(breakdownOnly)).toEqual([]);
	});

	it('opens a filtered history on a main format still rated', () => {
		// Both main formats were removed by a recount, so it opens on the newest plotted one (rule 3).
		expect(defaultChartFormat(mainFormatChanges(NEWEST_FIRST))).toBe('singles');
		expect(chartFormats(mainFormatChanges(NEWEST_FIRST))).toEqual(['singles']);
	});
});

describe('chartSeries', () => {
	it('keeps one format, oldest first, every kind included', () => {
		const series = chartSeries(NEWEST_FIRST, 'singles');
		expect(series.rows.map((row) => [row.kind, row.value])).toEqual([
			['live_update', 2.95],
			['live_update', 3.0],
			['removed', 2.95]
		]);
	});

	it('plots live updates and recounts as one line', () => {
		const series = chartSeries(NEWEST_FIRST, 'mixed_doubles');
		expect(series.segments.map((segment) => segment.map((row) => row.value))).toEqual([
			[3.4, 3.38, 3.42]
		]);
	});

	it('breaks the line at a removed change and restarts at the next plotted one', () => {
		const changes = [
			change({ value: 3.2, recordedAt: '2026-11-20T09:00:00Z' }),
			change({ value: 3.1, recordedAt: '2026-11-19T09:00:00Z' }),
			change({ kind: 'removed', value: 3.0, recordedAt: '2026-11-18T09:00:00Z' }),
			change({ value: 3.0, recordedAt: '2026-11-17T09:00:00Z' })
		];
		const series = chartSeries(changes, 'singles');
		expect(series.segments.map((segment) => segment.map((row) => row.value))).toEqual([
			[3.0],
			[3.1, 3.2]
		]);
		expect(series.rows).toHaveLength(4);
	});

	it('orders changes recorded at the same time as the backend did, oldest first', () => {
		const same = '2026-11-16T09:00:00Z';
		const series = chartSeries(
			[change({ value: 3.3, recordedAt: same }), change({ value: 3.2, recordedAt: same })],
			'singles'
		);
		expect(series.rows.map((row) => row.value)).toEqual([3.2, 3.3]);
	});

	it('is empty for a format the player does not have', () => {
		expect(chartSeries(NEWEST_FIRST, 'doubles_men')).toEqual({ rows: [], segments: [] });
	});
});

describe('valueAxis', () => {
	it('spans the plotted values with clean ticks', () => {
		expect(valueAxis([3.35, 3.4, 3.38, 3.42])).toEqual({
			min: 3.35,
			max: 3.45,
			ticks: [3.35, 3.4, 3.45]
		});
	});

	it('opens a single value up around it', () => {
		expect(valueAxis([3.05])).toEqual({ min: 3, max: 3.1, ticks: [3, 3.05, 3.1] });
	});

	it('keeps to five ticks or fewer on a wide range', () => {
		const axis = valueAxis([2.0, 4.5]);
		expect(axis.ticks.length).toBeLessThanOrEqual(5);
		expect(axis.min).toBeLessThanOrEqual(2);
		expect(axis.max).toBeGreaterThanOrEqual(4.5);
		expect(axis.ticks).toEqual([2, 3, 4, 5]);
	});
});

describe('scaleLinear', () => {
	it('maps the domain onto the range', () => {
		const scale = scaleLinear([3, 4], [100, 0]);
		expect(scale(3)).toBe(100);
		expect(scale(3.5)).toBe(50);
		expect(scale(4)).toBe(0);
	});

	it('puts every value in the middle of an empty domain', () => {
		expect(scaleLinear([5, 5], [0, 200])(5)).toBe(100);
	});
});

describe('change wording', () => {
	it('signs the change as sent, with a real minus sign', () => {
		expect(formatDelta(0.04)).toBe('+0.04');
		expect(formatDelta(-0.05)).toBe('−0.05');
		expect(formatDelta(0)).toBe('0.00');
	});

	it('colors a rise green and a fall red, and anything else not at all', () => {
		expect(deltaClass(0.04)).toBe('text-success');
		expect(deltaClass(-0.05)).toBe('text-danger');
		expect(deltaClass(0)).toBe('');
		expect(deltaClass(0.001)).toBe('');
		expect(deltaClass(-0.004)).toBe('');
		expect(deltaClass(null)).toBe('');
		expect(deltaClass(undefined)).toBe('');
	});

	it('names the kind when there is no change to show', () => {
		expect(changeText(change({ delta: -0.05 }))).toBe('−0.05');
		expect(changeText(change({ kind: 'replay' }))).toBe('Recounted');
		expect(changeText(change({ kind: 'removed' }))).toBe('Removed');
	});
});

describe('point colors (frontend#567)', () => {
	it('fills a rise green, a fall red, and anything else in the line color', () => {
		expect(pointClass(0.04)).toBe('fill-success');
		expect(pointClass(-0.05)).toBe('fill-danger');
		expect(pointClass(0)).toBe('fill-secondary');
		expect(pointClass(0.004)).toBe('fill-secondary');
		expect(pointClass(-0.004)).toBe('fill-secondary');
		expect(pointClass(null)).toBe('fill-secondary');
		expect(pointClass(undefined)).toBe('fill-secondary');
	});

	it('keys Rise then Fall, each with its swatch', () => {
		expect(CHART_KEY.map((entry) => entry.label)).toEqual(['Rise', 'Fall']);
		expect(CHART_KEY.map((entry) => entry.swatch)).toEqual(['bg-success', 'bg-danger']);
	});
});

describe('levelSummary', () => {
	it('names one level alone', () => {
		expect(levelSummary([change({}), change({ recordedAt: '2026-11-16T09:00:00Z' })])).toBe(
			'Reliability: Reliable.'
		);
	});

	it('names each new level with the date of its first change, oldest first', () => {
		expect(
			levelSummary([
				change({ reliabilityLevel: 'new', recordedAt: '2026-10-01T09:00:00Z' }),
				change({ reliabilityLevel: 'building', recordedAt: '2026-10-04T09:00:00Z' }),
				change({ reliabilityLevel: 'building', recordedAt: '2026-10-11T09:00:00Z' }),
				change({ reliabilityLevel: 'reliable', recordedAt: '2026-11-22T09:00:00Z' })
			])
		).toBe(
			'Reliability: New at first, then Building from 4 Oct 2026, then Reliable from 22 Nov 2026.'
		);
	});

	it('says a level again when it comes back, as the backend sent it', () => {
		expect(
			levelSummary([
				change({ reliabilityLevel: 'building', recordedAt: '2026-10-01T09:00:00Z' }),
				change({ reliabilityLevel: 'new', recordedAt: '2026-10-04T09:00:00Z' })
			])
		).toBe('Reliability: Building at first, then New from 4 Oct 2026.');
	});

	it('says nothing with no change', () => {
		expect(levelSummary([])).toBe('');
	});
});
