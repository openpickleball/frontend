import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The series reads at most 500 changes. When the newest 500 are all breakdown changes, older
// Singles or Doubles changes may exist, so the profile must not say there are none yet.
// Made-up changes.

const PLAYER = buildCode('player', '4RWN8TQ');

function mixed(day: number): RatingChange {
	return {
		format: 'mixed_doubles',
		kind: 'replay',
		value: 3.4,
		reliability: 58,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, 1) - day * 3_600_000).toISOString(),
		match: null,
		delta: null
	};
}

describe('RatingHistoryChart with breakdown={false} and a truncated history', () => {
	it('does not say there are no Singles or Doubles changes yet', async () => {
		// 600 changes: five pages of 100 are read, all mixed doubles, so the series is truncated.
		const series = new RatingHistorySeries(async (_code, offset) => ({
			items: Array.from({ length: 100 }, (_, i) => mixed(offset + i)),
			count: 600
		}));
		await series.load(PLAYER);
		expect(series.truncated).toBe(true);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect
			.element(page.getByText('No Singles or Doubles rating changes in the latest 500.'))
			.toBeVisible();
		await expect
			.element(page.getByText('No Singles or Doubles rating changes yet.'))
			.not.toBeInTheDocument();
	});
});
