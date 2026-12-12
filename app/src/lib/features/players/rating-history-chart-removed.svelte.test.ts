import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Made-up singles history, newest first: a recount took the rating away after one live update.
function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 2.95,
		reliability: 12,
		importedReliability: 30,
		established: false,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-09T09:00:00Z',
		match: null,
		delta: -0.05,
		...more
	};
}

it('shows no current reliability for a rating a recount removed, and says it was removed', async () => {
	const items = [
		change({ kind: 'removed', recordedAt: '2026-11-16T09:00:00Z', delta: null }),
		change({})
	];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
	const line = page.getByTestId('chart-removed');
	await expect.element(line).toBeInTheDocument();
	const text = (line.element().textContent ?? '').replace(/\s+/g, ' ').trim();
	expect(text).toBe('All matches were counted again and this rating no longer applies.');
	expect(text).not.toContain('Reliability');
});
