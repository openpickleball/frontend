import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Each point is colored by the sign of its change, and one key under the chart says what the
// colors mean (frontend#567). Made-up changes, newest first as the backend sends them.

const PLAYER = buildCode('player', '4RWN8TQ');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.4,
		reliability: 60,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'building',
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

// Oldest to newest: a rise, a fall, no change, then a recount with no change sent.
const CHANGES: RatingChange[] = [
	change({ kind: 'replay', value: 3.38, recordedAt: '2026-11-15T09:00:00Z', delta: null }),
	change({ value: 3.38, recordedAt: '2026-11-12T09:00:00Z', delta: 0 }),
	change({ value: 3.38, recordedAt: '2026-11-10T09:00:00Z', delta: -0.05 }),
	change({ value: 3.43, recordedAt: '2026-11-08T09:00:00Z', delta: 0.04 })
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

/** The fill of each drawn point, oldest first. */
function fills(): string[] {
	return page
		.getByTestId('chart-point')
		.elements()
		.map((point) => {
			const dot = point.querySelector('circle[r="4"]');
			const fill = [...(dot?.classList ?? [])].find((name) => name.startsWith('fill-'));
			return fill ?? '';
		});
}

describe('RatingHistoryChart colors (frontend#567)', () => {
	it('fills a rise green, a fall red, and no change in the line color', async () => {
		const series = await loaded(CHANGES);
		await render(RatingHistoryChart, { series, linkMatches: false });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect
			.poll(() => fills())
			.toEqual(['fill-success', 'fill-danger', 'fill-secondary', 'fill-secondary']);
	});

	it('shows one key under the chart, Rise then Fall, hidden from screen readers', async () => {
		const series = await loaded(CHANGES);
		await render(RatingHistoryChart, { series, linkMatches: false });
		const key = page.getByTestId('chart-key');
		await expect.element(key).toBeVisible();
		await expect.element(key).toHaveAttribute('aria-hidden', 'true');
		const entries = [...key.element().querySelectorAll('li')];
		expect(entries.map((entry) => entry.textContent?.trim())).toEqual(['Rise', 'Fall']);
		expect(
			entries.map((entry) => entry.querySelector('span')?.classList.contains('bg-success'))
		).toEqual([true, false]);
		expect(entries[1].querySelector('span')?.classList.contains('bg-danger')).toBe(true);
	});

	it('shows no key while it loads', async () => {
		const series = new RatingHistorySeries(() => new Promise(() => {}));
		void series.load(PLAYER);
		await render(RatingHistoryChart, { series, linkMatches: false });
		await expect.element(page.getByText('Loading rating history…')).toBeInTheDocument();
		await expect.element(page.getByTestId('chart-key')).not.toBeInTheDocument();
	});

	it('shows no key when it fails', async () => {
		const series = new RatingHistorySeries(async () => {
			throw new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });
		});
		await series.load(PLAYER);
		await render(RatingHistoryChart, { series, linkMatches: false });
		await expect.element(page.getByText("This rating history didn't load.")).toBeVisible();
		await expect.element(page.getByTestId('chart-key')).not.toBeInTheDocument();
	});

	it('shows no key with nothing to plot', async () => {
		const series = await loaded([]);
		await render(RatingHistoryChart, { series, linkMatches: false });
		await expect.element(page.getByText('No rating changes yet.')).toBeVisible();
		await expect.element(page.getByTestId('chart-key')).not.toBeInTheDocument();
	});
});
