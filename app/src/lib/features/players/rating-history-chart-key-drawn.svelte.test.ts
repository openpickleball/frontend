import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The key shows only while the chart is drawn (frontend#567). The plot is drawn once its column
// has a width, so while the column has none (here, hidden) there is no chart and no key.
// Made-up changes.

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.4,
		reliability: 60,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'building',
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: null,
		delta: 0.04,
		...more
	};
}

it('shows the key only while the chart is drawn, not while its column has no width', async () => {
	const items = [change({}), change({ value: 3.36, recordedAt: '2026-11-10T09:00:00Z' })];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	const screen = await render(RatingHistoryChart, { series, linkMatches: false });
	const column = screen.container as HTMLElement;
	const svg = () => page.getByTestId('rating-chart').element().querySelector('svg');

	// Hidden, the column measures 0 wide, so the plot is not drawn.
	column.style.display = 'none';
	await expect.poll(svg).toBeNull();
	await expect.element(page.getByTestId('chart-key')).not.toBeInTheDocument();

	column.style.display = '';
	column.style.width = '600px';
	await expect.poll(svg).not.toBeNull();
	await expect.element(page.getByTestId('chart-key')).toBeVisible();
});
