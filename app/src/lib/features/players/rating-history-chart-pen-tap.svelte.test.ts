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
	match: buildCode('match', `PNTP000000${i}`),
	delta: 0.1
}));

it('keeps the point after a pen tap lifts, so the tap can open it', async () => {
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
		pointerType: 'pen'
	};
	// A stylus that cannot hover: it leaves the plot as it lifts, before the tap's click.
	svg.dispatchEvent(new PointerEvent('pointerdown', at));
	svg.dispatchEvent(new PointerEvent('pointerup', at));
	svg.dispatchEvent(new PointerEvent('pointerleave', at));
	await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
	await expect.element(page.getByTestId('chart-pointer-link')).toBeInTheDocument();
});
