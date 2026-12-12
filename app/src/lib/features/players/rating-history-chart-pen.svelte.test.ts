import { describe, expect, it } from 'vitest';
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
	match: buildCode('match', `PENX000000${i}`),
	delta: 0.1
}));

async function chart() {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	const svg = page.getByTestId('rating-chart').element().querySelector('svg')!;
	const dots = [...svg.querySelectorAll('circle[r="4"]')].map((dot) => {
		const box = dot.getBoundingClientRect();
		return { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true };
	});
	return { svg, dots };
}

describe('a pen on the chart acts like a mouse', () => {
	it('takes focus off a point the keyboard left there when it presses', async () => {
		const { svg, dots } = await chart();
		// The keyboard is on the newest point.
		const focused = svg.querySelector('a[tabindex="0"]') as HTMLElement;
		focused.focus();
		svg.dispatchEvent(new PointerEvent('pointerdown', { ...dots[0], pointerType: 'pen' }));
		expect(document.activeElement).not.toBe(focused);
	});

	it('clears its point when it leaves the plot', async () => {
		const { svg, dots } = await chart();
		svg.dispatchEvent(new PointerEvent('pointermove', { ...dots[0], pointerType: 'pen' }));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		svg.dispatchEvent(new PointerEvent('pointerleave', { ...dots[0], pointerType: 'pen' }));
		await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
	});
});
