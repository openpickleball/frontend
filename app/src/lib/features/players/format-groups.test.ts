import { describe, expect, it } from 'vitest';
import { chartFormats } from './rating-history-chart.js';
import { BREAKDOWN_FORMATS, FORMAT_ORDER, MAIN_FORMATS, toPlayerRatings } from './ratings.js';
import { toPlayerStats, type FormatStatsOut } from './stats.js';
import type { RatingChange } from './types.js';

describe('the format order (maintainer rule, 2026-11-29)', () => {
	it('puts Doubles and Singles first, then the doubles breakdown', () => {
		expect(FORMAT_ORDER).toEqual([
			'doubles',
			'singles',
			'mixed_doubles',
			'doubles_women',
			'doubles_men'
		]);
		expect(MAIN_FORMATS).toEqual(['doubles', 'singles']);
		expect(BREAKDOWN_FORMATS).toEqual(['mixed_doubles', 'doubles_women', 'doubles_men']);
	});

	it('orders the ratings, the stats and the chart formats by it', () => {
		const rating = {
			rating: 3,
			reliability: 50,
			imported_reliability: null,
			provisional: false,
			established: true,
			spec_version: '1.0.0rc1',
			demonstration: true as const,
			updated_at: '2026-11-17T09:00:00Z',
			matches_played: 1,
			last_played: '2026-11-17',
			reliability_level: 'building' as const
		};
		const ratings = toPlayerRatings({
			code: 'P-4RWN-8TQ3',
			profile_url: '',
			demonstration: true,
			ratings: {
				mixed_doubles: { ...rating, official: false },
				doubles: { ...rating, official: true },
				singles: { ...rating, official: true }
			}
		} as Parameters<typeof toPlayerRatings>[0]);
		expect(ratings.ratings.map((r) => r.format)).toEqual(['doubles', 'singles', 'mixed_doubles']);

		const entry = { matches_played: 1, wins: 1, losses: 0 } as FormatStatsOut;
		const stats = toPlayerStats({
			code: 'P-4RWN-8TQ3',
			demonstration: true,
			stats: { doubles_men: entry, doubles: entry, singles: entry }
		});
		expect(stats.formats.map((f) => f.format)).toEqual(['doubles', 'singles', 'doubles_men']);

		const change = (format: RatingChange['format']) =>
			({
				format,
				kind: 'live_update',
				value: 3,
				recordedAt: '2026-11-17T09:00:00Z'
			}) as RatingChange;
		expect(chartFormats([change('mixed_doubles'), change('singles')])).toEqual([
			'singles',
			'mixed_doubles'
		]);
	});
});
