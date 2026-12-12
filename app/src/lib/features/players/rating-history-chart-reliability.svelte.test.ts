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
		reliabilityLevel: 'reliable',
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
	it('shows no reliability in the tooltip or the table', async () => {
		const series = await loaded(CHANGES);
		const screen = await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			reliability: false
		});
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(page.getByTestId('chart-removed')).not.toBeInTheDocument();
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(page.getByTestId('chart-tooltip').element().textContent).not.toMatch(/Reliability/);
		await page.getByRole('radio', { name: 'Table' }).click();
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
			.element(page.getByTestId('chart-removed'))
			.toHaveTextContent('All matches were counted again and this rating no longer applies.');
	});

	it('shows reliability in the tooltip and the table by default, as the Ratings tab does', async () => {
		const series = await loaded(CHANGES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'tab' });
		// Not next to the chart: the tile above shows it (frontend#408).
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(page.getByTestId('chart-removed')).not.toBeInTheDocument();
		await userEvent.hover(page.getByTestId('chart-point').nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(page.getByTestId('chart-tooltip').element().textContent).toContain('Reliability');
		await page.getByRole('radio', { name: 'Table' }).click();
		await expect.element(page.getByRole('columnheader', { name: 'Reliability' })).toBeVisible();
	});
});

describe('RatingHistoryChart tooltip change color', () => {
	it('colors the change by its sign and leaves a recount plain', async () => {
		const series = await loaded([
			change({ delta: 0.03 }),
			change({ value: 3.02, recordedAt: '2026-11-12T09:00:00Z', delta: -0.02 }),
			change({ value: 3.04, recordedAt: '2026-11-10T09:00:00Z', kind: 'replay', delta: null })
		]);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			reliability: false
		});
		const tip = () => page.getByTestId('chart-tooltip').element();
		const changeSpan = () => tip().querySelector('span span') as HTMLElement;
		const classes: string[] = [];
		const texts: string[] = [];
		const points = page.getByTestId('chart-point');
		for (let i = 0; i < points.elements().length; i++) {
			await userEvent.hover(points.nth(i));
			await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
			texts.push(changeSpan().textContent?.trim() ?? '');
			classes.push(changeSpan().className);
		}
		const up = texts.indexOf('+0.03');
		const down = texts.indexOf('\u22120.02');
		const recount = texts.indexOf('Recounted');
		expect(up).toBeGreaterThan(-1);
		expect(down).toBeGreaterThan(-1);
		expect(recount).toBeGreaterThan(-1);
		expect(classes[up]).toMatch(/text-success/);
		expect(classes[down]).toMatch(/text-danger/);
		expect(classes[recount]).toMatch(/text-muted/);
	});
});
