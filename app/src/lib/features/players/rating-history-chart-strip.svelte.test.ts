import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The reliability strip under the chart (frontend#791): the level the backend sent with each
// change, as runs whose height steps up with the level, and in the caption. Made-up changes,
// newest first as the backend sends them.

const PLAYER = buildCode('player', '4RWN8TQ');
const MATCH = buildCode('match', 'D9PW5KXE7RM');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.3,
		reliability: 20,
		established: false,
		reliabilityLevel: 'new',
		demonstration: true,
		recordedAt: '2026-10-01T09:00:00Z',
		match: MATCH,
		delta: 0.02,
		...more
	};
}

const CLIMB: RatingChange[] = [
	change({ value: 3.5, reliabilityLevel: 'reliable', recordedAt: '2026-11-22T09:00:00Z' }),
	change({ value: 3.45, reliabilityLevel: 'building', recordedAt: '2026-11-08T09:00:00Z' }),
	change({ value: 3.4, reliabilityLevel: 'building', recordedAt: '2026-10-20T09:00:00Z' }),
	change({ value: 3.35, recordedAt: '2026-10-10T09:00:00Z' }),
	change({})
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

const runs = () => page.getByTestId('chart-strip-run');
const words = () =>
	page
		.getByTestId('chart-strip-word')
		.elements()
		.map((word) => word.textContent?.trim());

describe('RatingHistoryChart reliability strip', () => {
	it('draws one run per level, oldest first, filling up with the level', async () => {
		await render(RatingHistoryChart, { series: await loaded(CLIMB), linkMatches: false });
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(
			runs()
				.elements()
				.map((run) => run.getAttribute('data-step'))
		).toEqual(['1', '2', '3']);
		const heights = runs()
			.elements()
			.map((run) => Number(run.getAttribute('height')));
		expect(heights[0]).toBeLessThan(heights[1]);
		expect(heights[1]).toBeLessThan(heights[2]);
		expect(words()).toEqual(['New', 'Building', 'Reliable']);
		expect(page.getByTestId('chart-strip').element().textContent).toContain('Reliability');
	});

	it('says each new level and its first date in the caption', async () => {
		await render(RatingHistoryChart, { series: await loaded(CLIMB), linkMatches: false });
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(
			page.getByTestId('rating-chart').element().querySelector('figcaption')?.textContent
		).toBe(
			'Doubles rating over time, 5 changes. Reliability: New at first, then Building from 20 Oct 2026, then Reliable from 22 Nov 2026.'
		);
	});

	it('shows with one change, as one run', async () => {
		await render(RatingHistoryChart, { series: await loaded([change({})]), linkMatches: false });
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(runs().elements()).toHaveLength(1);
		expect(words()).toEqual(['New']);
	});

	it('bolds the word of the run that holds the focused point', async () => {
		await render(RatingHistoryChart, { series: await loaded(CLIMB), linkMatches: true });
		const link = page
			.getByTestId('rating-chart')
			.getByRole('link', { name: '8 Nov 2026: 3.45, +0.02, Reliability Building' });
		(link.element() as HTMLElement).focus();
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		const bold = page
			.getByTestId('chart-strip-word')
			.elements()
			.filter((word) => word.classList.contains('font-semibold'))
			.map((word) => word.textContent?.trim());
		expect(bold).toEqual(['Building']);
	});

	it('breaks the strip where a removal breaks the line', async () => {
		await render(RatingHistoryChart, {
			series: await loaded([
				change({ recordedAt: '2026-11-20T09:00:00Z' }),
				change({
					kind: 'removed',
					recordedAt: '2026-11-01T09:00:00Z',
					match: null,
					delta: null
				}),
				change({})
			]),
			linkMatches: false
		});
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(runs().elements()).toHaveLength(2);
	});

	it('is hidden from screen readers, which get the caption and the point names', async () => {
		await render(RatingHistoryChart, { series: await loaded(CLIMB), linkMatches: false });
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(
			page.getByTestId('chart-strip').element().closest('[aria-hidden="true"]')
		).not.toBeNull();
	});
});
