import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// One reading of "now" for both the ranges on offer and the points kept (frontend#566, plan
// Decision 6). Made-up Doubles changes, newest first. The seam returns noon on 12 December 2026 in
// the device's time zone, then an hour later on every later call, as a clock does.

const PLAYER = buildCode('player', '4RWN8TQ');
const FIRST = new Date(2026, 11, 12, 12, 0);
const LATER = new Date(2026, 11, 12, 13, 0);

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

describe('RatingHistoryChart now', () => {
	it('keeps the point that made a range worth offering', async () => {
		let calls = 0;
		const now = () => (calls++ === 0 ? FIRST : LATER);
		// Half an hour after the first reading's 1 month cutoff, and before the later one's.
		const items = [change(new Date(2026, 10, 12, 12, 30)), change(new Date(2026, 9, 1))];
		const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
		await series.load(PLAYER);
		render(RatingHistoryChart, {
			series,
			linkMatches: false,
			format: 'doubles',
			now,
			range: '1m',
			onrange: () => {}
		});
		await expect.element(page.getByRole('combobox', { name: 'Time range' })).toHaveValue('1m');
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByTestId('chart-point').elements()).toHaveLength(1);
	});
});
