import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import {
	highestRows,
	noHighestRating,
	reachedText,
	reliabilityText,
	toPeakRatings
} from './highest-rating.js';
import { NO_PEAKS, PEAKS, doublesPeaks, high, highOut } from './highest-rating-testing.js';
import { PROFILE_CODE } from './partner-stats-testing.js';

// "Highest rating" on Insights (frontend#365), with made-up numbers.

type PeakRatingsOut = OpenComponents['schemas']['PlayerPeakRatingsOut'];

const answer = (peaks: PeakRatingsOut['peaks']): PeakRatingsOut => ({
	code: PROFILE_CODE,
	demonstration: true,
	minimum_reliability: 60,
	window_days: 365,
	window_start: '2025-12-12',
	replay: null,
	peaks
});

describe('toPeakRatings', () => {
	it('keeps every value as sent, for Singles and Doubles only', () => {
		const other = { window_peak: null, lifetime_high: highOut({ official: false }) };
		expect(
			toPeakRatings(
				answer({
					doubles: {
						window_peak: highOut(),
						lifetime_high: highOut({ rating: 3.5812, reliability: 71.2, reached_on: null })
					},
					singles: { window_peak: null, lifetime_high: highOut({ rating: 3.1 }) },
					mixed_doubles: other,
					doubles_men: other,
					doubles_women: other
				})
			)
		).toEqual({
			code: PROFILE_CODE,
			windowDays: 365,
			minimumReliability: 60,
			formats: {
				doubles: {
					windowPeak: high({ rating: 3.4567, reliability: 64.4 }),
					lifetimeHigh: high({ rating: 3.5812, reliability: 71.2, reachedOn: null })
				},
				singles: {
					windowPeak: null,
					lifetimeHigh: high({ rating: 3.1, reliability: 64.4 })
				}
			}
		});
	});

	it('has no format when none is sent', () => {
		expect(toPeakRatings(answer({})).formats).toEqual({});
	});
});

describe('highestRows', () => {
	it('has both highs when they differ', () => {
		expect(highestRows(PEAKS, 'doubles')).toEqual([
			{ label: 'Highest in the last 12 months', high: high() },
			{
				label: 'Lifetime high',
				high: high({ rating: 3.58, reliability: 71, reachedOn: '2025-06-14' })
			}
		]);
	});

	it.each(['2026-10-04', null])('has one line for the same high, reached on %s', (reachedOn) => {
		const same = { windowPeak: high({ reachedOn }), lifetimeHigh: high({ reachedOn }) };
		expect(highestRows(doublesPeaks(same), 'doubles')).toEqual([
			{ label: 'Lifetime high, reached in the last 12 months', high: high({ reachedOn }) }
		]);
	});

	it.each([
		['the date', { reachedOn: '2025-06-14' }],
		['the reliability', { reliability: 64.1 }],
		['a rating that rounds to the same', { rating: 3.4601 }]
	])('keeps two lines when they differ only in %s', (_, more) => {
		const rows = highestRows(doublesPeaks({ lifetimeHigh: high(more) }), 'doubles');
		expect(rows.map((row) => row.label)).toEqual([
			'Highest in the last 12 months',
			'Lifetime high'
		]);
	});

	it('says that no match counts yet when the window has no high, and never fills it', () => {
		expect(highestRows(doublesPeaks({ windowPeak: null }), 'doubles')).toEqual([
			{
				label: 'Highest in the last 12 months',
				high: null,
				text: 'No match from the last 12 months counts here yet.'
			},
			{
				label: 'Lifetime high',
				high: high({ rating: 3.58, reliability: 71, reachedOn: '2025-06-14' })
			}
		]);
	});

	it('names another window by its days', () => {
		const days = { windowDays: 180 };
		expect(highestRows(doublesPeaks({ windowPeak: null }, days), 'doubles')[0]).toEqual({
			label: 'Highest in the last 180 days',
			high: null,
			text: 'No match from the last 180 days counts here yet.'
		});
		expect(highestRows(doublesPeaks({ lifetimeHigh: high() }, days), 'doubles')[0].label).toBe(
			'Lifetime high, reached in the last 180 days'
		);
	});

	it('has no line for a format with no high', () => {
		expect(highestRows(PEAKS, 'singles')).toEqual([]);
		expect(highestRows(NO_PEAKS, 'doubles')).toEqual([]);
	});
});

describe('the words', () => {
	it.each([
		[60, '60'],
		[62.5, '62.5']
	])('give the minimum of %s as sent', (minimumReliability, shown) => {
		expect(noHighestRating({ ...NO_PEAKS, minimumReliability }, 'doubles')).toBe(
			`No highest Doubles rating yet. It needs a match that leaves the reliability at ${shown} or more. A new match can take up to about a week to count here.`
		);
	});

	it('name the picked format', () => {
		expect(noHighestRating(NO_PEAKS, 'singles')).toMatch(/^No highest Singles rating yet\./);
	});

	it('give the reliability as a whole number', () => {
		expect(reliabilityText(high({ reliability: 64.4 }))).toBe('Reliability 64 out of 100');
	});

	it('give a date only when one was sent', () => {
		expect(reachedText(high())).toBe('After a match on 4 Oct 2026');
		expect(reachedText(high({ reachedOn: null }))).toBeNull();
	});
});
