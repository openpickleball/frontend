import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Two made-up live updates, newest first.
const items: RatingChange[] = [2, 1].map((i) => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + i / 10,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 10 + i, 9)).toISOString(),
	match: null,
	delta: 0.1
}));

it('narrows with its column after it was drawn wide', async () => {
	await page.viewport(1280, 800);
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	const screen = await render(RatingHistoryChart, {
		series,
		linkMatches: false,
		variant: 'profile'
	});
	const column = screen.container as HTMLElement;
	column.style.width = '700px';
	const svg = () => page.getByTestId('rating-chart').element().querySelector('svg');
	await expect.poll(() => svg()?.getBoundingClientRect().width).toBeGreaterThan(600);

	// The column narrows, as when the window does, without a reload.
	column.style.width = '320px';
	await expect.poll(() => svg()?.getBoundingClientRect().width).toBeLessThanOrEqual(320);
	expect(column.scrollWidth).toBeLessThanOrEqual(320);
});
