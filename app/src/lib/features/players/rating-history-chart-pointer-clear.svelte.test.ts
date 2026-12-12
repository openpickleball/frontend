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
	match: buildCode('match', `CXRP000000${i}`),
	delta: 0.1
}));

async function chart() {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	const svg = page.getByTestId('rating-chart').element().querySelector('svg')!;
	const dot = svg.querySelector('circle[r="4"]')!.getBoundingClientRect();
	const at = { clientX: dot.x + dot.width / 2, clientY: dot.y + dot.height / 2, bubbles: true };
	return { svg, at };
}

const tooltip = () => page.getByTestId('chart-tooltip');

describe('the chart lets go of its point', () => {
	it('when a mouse leaves the plot', async () => {
		const { svg, at } = await chart();
		svg.dispatchEvent(new PointerEvent('pointermove', { ...at, pointerType: 'mouse' }));
		await expect.element(tooltip()).toBeVisible();
		svg.dispatchEvent(new PointerEvent('pointerleave', { ...at, pointerType: 'mouse' }));
		await expect.element(tooltip()).not.toBeInTheDocument();
		await expect.element(page.getByTestId('chart-pointer-link')).not.toBeInTheDocument();
	});

	it('keeps a touch point when the finger lifts, so the tap can open it', async () => {
		const { svg, at } = await chart();
		svg.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'touch' }));
		svg.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerType: 'touch' }));
		svg.dispatchEvent(new PointerEvent('pointerleave', { ...at, pointerType: 'touch' }));
		await expect.element(tooltip()).toBeVisible();
		await expect.element(page.getByTestId('chart-pointer-link')).toBeInTheDocument();
	});

	it('when a press lands outside the chart after a touch', async () => {
		const { svg, at } = await chart();
		svg.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'touch' }));
		svg.dispatchEvent(new PointerEvent('pointerleave', { ...at, pointerType: 'touch' }));
		await expect.element(tooltip()).toBeVisible();
		const outside = page.getByRole('radio', { name: 'Chart' }).element();
		outside.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
		await expect.element(tooltip()).not.toBeInTheDocument();
	});

	it('not when the press lands on the chart itself', async () => {
		const { svg, at } = await chart();
		svg.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'touch' }));
		svg.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'touch' }));
		await expect.element(tooltip()).toBeVisible();
	});
});
