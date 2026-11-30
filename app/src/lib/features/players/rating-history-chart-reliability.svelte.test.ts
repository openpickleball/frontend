import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Another player's profile shows reliability once, on the rating tiles, so its chart shows none.
// Made-up changes, newest first.

const PLAYER = buildCode('player', '4RWN8TQ');
const MATCH = buildCode('match', 'D9PW5KXE7RM');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		importedReliability: 30,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: MATCH,
		delta: 0.03,
		...more
	};
}

const CHANGES: RatingChange[] = [
	change({}),
	change({ value: 3.02, reliability: 70, recordedAt: '2026-11-10T09:00:00Z', delta: null })
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

describe('RatingHistoryChart with reliability={false}', () => {
	it('shows no reliability line, tooltip line or table column', async () => {
		const series = await loaded(CHANGES);
		const screen = await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			reliability: false
		});
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(page.getByTestId('chart-reliability')).not.toBeInTheDocument();
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(page.getByTestId('chart-tooltip').element().textContent).not.toMatch(/Reliability/);
		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.element(page.getByRole('table')).toBeVisible();
		expect(page.getByRole('columnheader', { name: 'Reliability' }).elements()).toHaveLength(0);
		expect(screen.container.textContent).not.toMatch(/Reliability|out of 100/);
	});

	it('names linked points with no reliability', async () => {
		const series = await loaded(CHANGES);
		await render(RatingHistoryChart, {
			series,
			linkMatches: true,
			variant: 'profile',
			reliability: false
		});
		const names = page
			.getByTestId('rating-chart')
			.getByRole('link')
			.elements()
			.map((link) => link.getAttribute('aria-label') ?? '');
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) expect(name).not.toMatch(/reliab|out of 100/i);
	});

	it('keeps the line that says a recount removed the rating', async () => {
		const series = await loaded([
			change({ kind: 'removed', recordedAt: '2026-11-20T09:00:00Z', match: null, delta: null }),
			...CHANGES
		]);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			reliability: false
		});
		await expect
			.element(page.getByTestId('chart-reliability'))
			.toHaveTextContent('All matches were counted again and this rating no longer applies.');
	});

	it('shows every reliability by default, as the Ratings tab does', async () => {
		const series = await loaded(CHANGES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'tab' });
		const line = page.getByTestId('chart-reliability');
		await expect.element(line).toBeVisible();
		const text = (line.element().textContent ?? '').replace(/\s+/g, ' ');
		expect(text).toContain('Reliability: 72 out of 100');
		expect(text).toContain('Reliability from an external rating: 30 out of 100');
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(page.getByTestId('chart-tooltip').element().textContent).toContain('Reliability');
		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.element(page.getByRole('columnheader', { name: 'Reliability' })).toBeVisible();
	});
});
