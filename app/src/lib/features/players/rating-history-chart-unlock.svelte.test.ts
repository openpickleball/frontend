import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The rating history's empty states say what unlocks the chart (frontend#787), after their own
// words, unchanged. A history cut at 500 changes may hold older ones, so it says nothing more.
// Made-up changes.

const PLAYER = buildCode('player', '4RWN8TQ');
const UNLOCK = 'The chart starts with the first match that counts.';

function change(format: RatingChange['format'], hours: number): RatingChange {
	return {
		format,
		kind: 'replay',
		value: 3.4,
		reliability: 58,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, 1) - hours * 3_600_000).toISOString(),
		match: null,
		delta: null
	};
}

async function draw(
	read: ConstructorParameters<typeof RatingHistorySeries>[0],
	format?: 'singles' | 'doubles'
) {
	const series = new RatingHistorySeries(read);
	await series.load(PLAYER);
	await render(RatingHistoryChart, { series, linkMatches: false, format });
	return series;
}

const unlock = () => page.getByTestId('chart-unlock');

describe('RatingHistoryChart empty states', () => {
	it('with no change at all, says what starts the chart', async () => {
		await draw(async () => ({ items: [], count: 0 }));
		await expect.element(unlock().getByText('No rating changes yet.')).toBeVisible();
		await expect.element(unlock().getByText(UNLOCK)).toBeVisible();
	});

	it('with nothing in the picked format, says what starts the chart', async () => {
		await draw(async () => ({ items: [change('doubles', 1)], count: 1 }), 'singles');
		await expect.element(unlock().getByText('No Singles rating changes yet.')).toBeVisible();
		await expect.element(unlock().getByText(UNLOCK)).toBeVisible();
	});

	it('with only breakdown changes, says what starts the chart', async () => {
		await draw(async () => ({ items: [change('mixed_doubles', 1)], count: 1 }));
		await expect
			.element(unlock().getByText('No Singles or Doubles rating changes yet.'))
			.toBeVisible();
		await expect.element(unlock().getByText(UNLOCK)).toBeVisible();
	});

	it('cut at the latest 500, says nothing about what starts the chart', async () => {
		const series = await draw(async (_code, offset) => ({
			items: Array.from({ length: 100 }, (_, i) => change('mixed_doubles', offset + i)),
			count: 600
		}));
		expect(series.truncated).toBe(true);
		await expect
			.element(unlock().getByText('No Singles or Doubles rating changes in the latest 500.'))
			.toBeVisible();
		expect(unlock().element().querySelectorAll('p')).toHaveLength(1);
		expect(document.body.textContent).not.toContain(UNLOCK);
	});

	it('with a picked format and a read cut at 500, says nothing about what starts the chart', async () => {
		// The newest 500 are all Doubles, so older Singles changes may exist.
		const series = await draw(
			async (_code, offset) => ({
				items: Array.from({ length: 100 }, (_, i) => change('doubles', offset + i)),
				count: 600
			}),
			'singles'
		);
		expect(series.truncated).toBe(true);
		await expect.element(unlock().getByText('No Singles rating changes yet.')).toBeVisible();
		expect(document.body.textContent).not.toContain(UNLOCK);
	});

	it('with only removals in Singles and Doubles, says nothing about what starts the chart', async () => {
		// A recount removed the rating, so matches did count before.
		await draw(async () => ({
			items: [{ ...change('doubles', 1), kind: 'removed' }],
			count: 1
		}));
		await expect.element(unlock()).toBeVisible();
		expect(document.body.textContent).not.toContain(UNLOCK);
	});

	it('with only a removal in the picked format, says nothing about what starts the chart', async () => {
		await draw(
			async () => ({
				items: [change('doubles', 1), { ...change('singles', 2), kind: 'removed' }],
				count: 2
			}),
			'singles'
		);
		await expect.element(unlock().getByText('No Singles rating changes yet.')).toBeVisible();
		expect(document.body.textContent).not.toContain(UNLOCK);
	});
});
