import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Two made-up live updates on the same day, from two matches. Newest first.
const change = (hour: number, value: number, delta: number, random: string): RatingChange => ({
	format: 'singles',
	kind: 'live_update',
	value,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 14, hour)).toISOString(),
	match: buildCode('match', random),
	delta
});

it('gives each match link in the table its own name, even two on one day', async () => {
	const items = [change(18, 3.1, 0.05, 'SMDY0000002'), change(9, 3.05, 0.04, 'SMDY0000001')];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	await page.getByRole('radio', { name: 'Table' }).click();
	const links = page.getByRole('table').getByRole('link').elements();
	expect(links).toHaveLength(2);
	const names = links.map((link) => link.textContent?.replace(/\s+/g, ' ').trim());
	expect(new Set(names).size).toBe(2);
});
