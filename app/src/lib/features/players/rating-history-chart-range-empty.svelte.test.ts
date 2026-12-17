import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { ChartRange } from './chart-range.js';
import type { RatingChange } from './types.js';

// The empty range's two texts (frontend#566). Made-up Doubles changes, newest first, with "now" fixed
// at noon on 12 December 2026 in the device's time zone.

const PLAYER = buildCode('player', '4RWN8TQ');
const NOW = new Date(2026, 11, 12, 12, 0);
const now = () => NOW;

function change(recordedAt: Date, more: Partial<RatingChange> = {}): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: recordedAt.toISOString(),
		match: null,
		delta: 0.02,
		...more
	};
}

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

async function draw(items: RatingChange[], range: ChartRange) {
	const series = await loaded(items);
	return render(RatingHistoryChart, {
		series,
		linkMatches: false,
		format: 'doubles',
		now,
		range,
		onrange: () => {}
	});
}

describe('RatingHistoryChart empty range', () => {
	it('says nothing changed when the range holds no change at all', async () => {
		await draw([change(new Date(2026, 9, 1)), change(new Date(2026, 8, 1))], '1m');
		await expect
			.element(page.getByTestId('chart-range-empty'))
			.toHaveTextContent('No Doubles rating changes in the last month.');
	});

	it('says there is nothing to chart when the range holds only a removal', async () => {
		await draw(
			[
				change(new Date(2026, 11, 1), { kind: 'removed', delta: null }),
				change(new Date(2026, 9, 1)),
				change(new Date(2026, 8, 1))
			],
			'1m'
		);
		await expect
			.element(page.getByTestId('chart-range-empty'))
			.toHaveTextContent('Nothing to chart in the last month.');
		await expect.element(page.getByTestId('chart-removed')).toBeVisible();
	});

	it('names each span when there is nothing to chart', async () => {
		await draw(
			[
				change(new Date(2026, 11, 1), { kind: 'removed', delta: null }),
				change(new Date(2025, 0, 1)),
				change(new Date(2024, 0, 1))
			],
			'1y'
		);
		await expect
			.element(page.getByTestId('chart-range-empty'))
			.toHaveTextContent('Nothing to chart in the last year.');
	});
});
