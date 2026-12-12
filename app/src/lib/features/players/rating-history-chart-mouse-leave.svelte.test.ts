import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Two made-up live updates, newest first, each from its own match.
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
	match: buildCode('match', `MSXV000000${i}`),
	delta: 0.1
}));

it('clears the point when a mouse leaves right after a click', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	const svg = page.getByTestId('rating-chart').element().querySelector('svg')!;
	const dot = svg.querySelector('circle[r="4"]')!.getBoundingClientRect();
	const at = {
		clientX: dot.x + dot.width / 2,
		clientY: dot.y + dot.height / 2,
		bubbles: true,
		pointerId: 7,
		pointerType: 'mouse'
	};
	// A mouse lift never leaves the plot: a leave after a click, with no move first, is the mouse going.
	svg.dispatchEvent(new PointerEvent('pointerdown', at));
	svg.dispatchEvent(new PointerEvent('pointerup', at));
	svg.dispatchEvent(new PointerEvent('pointerleave', at));
	await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
	await expect.element(page.getByTestId('chart-pointer-link')).not.toBeInTheDocument();
});
