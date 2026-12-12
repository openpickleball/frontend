import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// With the breakdown left out, a removed singles rating has nothing to plot, but the player has
// changes, so the profile must not say there are no rating changes. Made-up changes, newest first.

const PLAYER = buildCode('player', '4RWN8TQ');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'mixed_doubles',
		kind: 'replay',
		value: 3.4,
		reliability: 58,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-14T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

describe('RatingHistoryChart with breakdown={false} and only a removed main rating', () => {
	it('says there are no Singles or Doubles changes, not no changes', async () => {
		const items = [
			change({ format: 'singles', kind: 'removed', recordedAt: '2026-11-16T09:00:00Z' }),
			change({})
		];
		const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
		await series.load(PLAYER);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect.element(page.getByText('No Singles or Doubles rating changes yet.')).toBeVisible();
		await expect.element(page.getByText('No rating changes yet.')).not.toBeInTheDocument();
	});
});
