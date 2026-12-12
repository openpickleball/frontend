import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Made-up recounts: no row names a match.
const recount = (day: number): RatingChange => ({
	format: 'doubles',
	kind: 'replay',
	value: 3.2,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
	match: null,
	delta: null
});

it('has no Match column when no change in the format names a match', async () => {
	const items = [recount(16), recount(12)];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	await page.getByRole('radio', { name: 'Table' }).click();
	const headers = page
		.getByRole('columnheader')
		.elements()
		.map((th) => th.textContent?.trim());
	expect(headers).toEqual(['Date', 'Rating', 'Change', 'Reliability']);
});
