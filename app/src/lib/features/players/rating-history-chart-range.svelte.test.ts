import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { ChartRange } from './chart-range.js';
import type { RatingChange } from './types.js';

// The time range select (frontend#566). Made-up Doubles changes, newest first, with "now" fixed
// at noon on 12 December 2026 in the device's time zone.

const PLAYER = buildCode('player', '4RWN8TQ');
const MATCH = buildCode('match', 'D9PW5KXE7RM');
const NOW = new Date(2026, 11, 12, 12, 0);
const now = () => NOW;

function change(recordedAt: Date, more: Partial<RatingChange> = {}): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: recordedAt.toISOString(),
		match: null,
		delta: 0.02,
		...more
	};
}

// One point in each step back: 1 in the last month, 2 in 3 months, 3 in 6, 4 in a year, 5 in all.
const EVERY_RANGE = [
	change(new Date(2026, 11, 1), { value: 3.2 }),
	change(new Date(2026, 9, 1), { value: 3.15 }),
	change(new Date(2026, 7, 1), { value: 3.1 }),
	change(new Date(2026, 1, 1), { value: 3.05 }),
	change(new Date(2025, 1, 1), { value: 3.0 })
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

const select = () => page.getByRole('combobox', { name: 'Time range' });
const points = () => page.getByTestId('chart-point');
const caption = () =>
	page
		.getByTestId('rating-chart')
		.element()
		.querySelector('figcaption')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

async function draw(
	items: RatingChange[],
	more: { range?: ChartRange; onrange?: (range: ChartRange) => void; linkMatches?: boolean } = {}
) {
	const series = await loaded(items);
	return render(RatingHistoryChart, {
		series,
		linkMatches: false,
		format: 'doubles',
		now,
		onrange: () => {},
		...more
	});
}

describe('RatingHistoryChart time range', () => {
	it('offers All time, 1 year, 6 months, 3 months and 1 month, opening on All time', async () => {
		await draw(EVERY_RANGE);
		await expect.element(select()).toBeVisible();
		const options = select().element().querySelectorAll('option');
		expect([...options].map((option) => option.textContent?.trim())).toEqual([
			'All time',
			'1 year',
			'6 months',
			'3 months',
			'1 month'
		]);
		await expect.element(select()).toHaveValue('all');
		expect(points().elements()).toHaveLength(5);
	});

	it('keeps only the points in each picked range, and tells the page', async () => {
		const onrange = vi.fn();
		await draw(EVERY_RANGE, { onrange });
		await expect.element(select()).toBeVisible();
		const counts: Record<ChartRange, number> = { all: 5, '1y': 4, '6m': 3, '3m': 2, '1m': 1 };
		for (const range of ['1y', '6m', '3m', '1m', 'all'] as const) {
			await userEvent.selectOptions(select(), range);
			await expect.poll(() => points().elements().length).toBe(counts[range]);
			expect(onrange).toHaveBeenLastCalledWith(range);
		}
		expect(caption()).toBe('Doubles rating over time, 5 changes. Reliability: Reliable.');
	});

	it('names the kept changes in the figcaption and labels the kept dates', async () => {
		await draw(EVERY_RANGE, { range: '3m' });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(caption()).toBe('Doubles rating over time, 2 changes. Reliability: Reliable.');
		expect(page.getByTestId('rating-chart').element().textContent).not.toMatch(/2025/);
	});

	it('leaves the select out when only All time is offered', async () => {
		await draw([change(new Date(2026, 11, 1)), change(new Date(2026, 11, 5))]);
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(select()).not.toBeInTheDocument();
	});

	it('leaves the select out when the page does not keep a range', async () => {
		await draw(EVERY_RANGE, { onrange: undefined });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(select()).not.toBeInTheDocument();
	});

	it('shows the shortest longer range for a pick that is not offered', async () => {
		// Nothing between 3 and 6 months ago, so 3 months shows what 6 months shows.
		await draw(
			[
				change(new Date(2026, 11, 1)),
				change(new Date(2026, 9, 1)),
				change(new Date(2026, 1, 1)),
				change(new Date(2025, 0, 1))
			],
			{ range: '3m' }
		);
		await expect.element(select()).toHaveValue('6m');
		expect(points().elements()).toHaveLength(2);
		const values = [...select().element().querySelectorAll('option')].map((o) => o.value);
		expect(values).toEqual(['all', '1y', '6m', '1m']);
	});

	it('says there is no change in a range with none, and keeps the select', async () => {
		await draw([change(new Date(2026, 10, 1)), change(new Date(2026, 9, 1))], { range: '1m' });
		await expect
			.element(page.getByText('No Doubles rating changes in the last month.'))
			.toBeVisible();
		await expect.element(select()).toHaveValue('1m');
		await expect.element(page.getByTestId('rating-chart')).not.toBeInTheDocument();
	});

	it('clears the hovered point when the range changes', async () => {
		const screen = await draw(EVERY_RANGE);
		await userEvent.hover(points().nth(0));
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		// The pointer stays where it is, so only the range change can clear the point.
		await screen.rerender({ range: '1m' });
		await expect.poll(() => points().elements().length).toBe(1);
		await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
	});

	it('clears the focused point when the range changes', async () => {
		const linked = EVERY_RANGE.map((item) => ({ ...item, match: MATCH }));
		const screen = await draw(linked, { linkMatches: true });
		// The oldest point, which no shorter range keeps.
		(points().nth(0).element() as HTMLElement).focus();
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(page.getByTestId('chart-tooltip').element().textContent).toContain('Feb 2025');
		await screen.rerender({ range: '1m' });
		await expect.poll(() => points().elements().length).toBe(1);
		await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
	});
});
