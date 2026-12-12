import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Made-up recounts: matches may be linked, but no row names one.
const recount = (day: number): RatingChange => ({
	format: 'doubles',
	kind: 'replay',
	value: 3.2 + day / 100,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
	match: null,
	delta: null
});

it('names no empty group of points when no point links to a match', async () => {
	const items = [recount(16), recount(12)];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	await expect.element(page.getByTestId('rating-chart')).toBeVisible();
	const svg = page.getByTestId('rating-chart').element().querySelector('svg')!;
	expect(svg.getAttribute('role')).toBeNull();
	expect(svg.getAttribute('aria-hidden')).toBe('true');
	expect(page.getByRole('group', { name: /rating points/ }).elements()).toHaveLength(0);
});
