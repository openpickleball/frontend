import { afterEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The tooltip has the least room beside a point near the middle. Made-up changes.

/** A change on a day in November, so the days place the points from left to right. */
function change(day: number): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3 + day / 100,
		reliability: 72,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
		match: null,
		delta: 0.03
	};
}

// The far left, just left of the middle, just right of it, and the far right.
const DAYS = [1, 12, 14, 29];

afterEach(() => document.body.removeAttribute('style'));

it('keeps the tooltip on a 320px screen for a point at the left, middle and right', async () => {
	await page.viewport(320, 700);
	// The page gutters of a phone.
	document.body.style.paddingInline = '20px';
	const items = DAYS.toReversed().map(change);
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load('P-4RWN-8TQX');
	await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
	await expect.element(page.getByTestId('rating-chart')).toBeVisible();
	const boxes: { left: number; right: number; cut: boolean }[] = [];
	for (const index of DAYS.keys()) {
		await userEvent.hover(page.getByTestId('chart-point').nth(index));
		const tip = page.getByTestId('chart-tooltip');
		await expect.element(tip).toMatchTextContent(`${DAYS[index]} Nov 2026`);
		const element = tip.element();
		const { left, right } = element.getBoundingClientRect();
		boxes.push({
			left: Math.round(left),
			right: Math.round(right),
			cut: element.scrollWidth > element.clientWidth
		});
	}
	const bad = boxes.filter((box) => box.left < 0 || box.right > 320 || box.cut);
	expect(bad, JSON.stringify(boxes)).toEqual([]);
});
