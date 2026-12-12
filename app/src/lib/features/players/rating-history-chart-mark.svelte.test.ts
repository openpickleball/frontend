import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Where the chart shows reliability, it shows the same mark as the tiles and rows (frontend#562).
// Made-up changes, newest first.

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: null,
		delta: 0.03,
		...more
	};
}

const CHANGES = [
	change({}),
	change({ value: 3.02, reliabilityLevel: 'building', recordedAt: '2026-11-10T09:00:00Z' })
];

async function show(reliability: boolean) {
	const series = new RatingHistorySeries(async () => ({ items: CHANGES, count: CHANGES.length }));
	await series.load('P-4RWN-8TQX');
	await render(RatingHistoryChart, {
		series,
		linkMatches: false,
		variant: 'profile',
		reliability
	});
	await expect.element(page.getByTestId('rating-chart')).toBeVisible();
}

const marks = (element: Element) =>
	[...element.querySelectorAll('[data-slot="reliability-meter"]')].map((mark) =>
		mark.getAttribute('data-level')
	);

describe('RatingHistoryChart reliability mark', () => {
	it('is in the tooltip, which screen readers never hear', async () => {
		await show(true);
		// The points are drawn oldest first.
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		const tip = page.getByTestId('chart-tooltip');
		await expect.element(tip).toBeVisible();
		expect(marks(tip.element())).toEqual(['building']);
		expect(tip.element().getAttribute('aria-hidden')).toBe('true');
		expect(page.getByRole('img', { name: /^Reliability/ }).elements()).toHaveLength(0);
	});

	it('is in each row of the table, read once', async () => {
		await show(true);
		await page.getByRole('radio', { name: 'Table' }).click();
		const table = page.getByRole('table');
		await expect.element(table).toBeVisible();
		expect(marks(table.element())).toEqual(['reliable', 'building']);
		expect(
			table
				.getByRole('img')
				.elements()
				.map((mark) => mark.getAttribute('aria-label'))
		).toEqual(['Reliability: Reliable', 'Reliability: Building']);
	});

	it('shows nowhere when the chart shows no reliability', async () => {
		await show(false);
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(marks(document.body)).toEqual([]);
		await page.getByRole('radio', { name: 'Table' }).click();
		await expect.element(page.getByRole('table')).toBeVisible();
		expect(marks(document.body)).toEqual([]);
	});
});
