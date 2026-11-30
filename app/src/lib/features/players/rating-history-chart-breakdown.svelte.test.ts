import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Another player's profile charts only Singles and Doubles. Made-up changes, newest first.

const PLAYER = buildCode('player', '4RWN8TQ');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'mixed_doubles',
		kind: 'live_update',
		value: 3.4,
		reliability: 58,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: false,
		recordedAt: '2026-11-14T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

// Mixed doubles is the newest change and the only demonstration.
const MIXED_NEWEST: RatingChange[] = [
	change({ value: 3.42, reliability: 65, recordedAt: '2026-11-17T09:00:00Z', demonstration: true }),
	change({ format: 'doubles', value: 3.21, reliability: 44, recordedAt: '2026-11-12T09:00:00Z' }),
	change({ format: 'singles', value: 2.95, reliability: 12, recordedAt: '2026-11-10T09:00:00Z' })
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

const radios = () =>
	page
		.getByRole('group', { name: 'Format' })
		.getByRole('radio')
		.elements()
		.map((radio) => radio.textContent?.trim());

describe('RatingHistoryChart with breakdown={false}', () => {
	it('offers only Singles and Doubles, and opens on one of them', async () => {
		const series = await loaded(MIXED_NEWEST);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect.element(page.getByRole('group', { name: 'Format' })).toBeVisible();
		expect(radios()).toEqual(['Singles', 'Doubles']);
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect
			.element(page.getByTestId('rating-chart'))
			.toHaveAttribute('data-format', 'doubles');
		await expect
			.element(page.getByTestId('chart-reliability'))
			.toHaveTextContent('Reliability: 44 out of 100');
	});

	it('takes the Demonstration label and the table from Singles and Doubles only', async () => {
		const series = await loaded(MIXED_NEWEST);
		const screen = await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		// Only the mixed doubles change is a demonstration, and it is left out.
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.element(page.getByRole('table')).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/Mixed doubles|3\.42/);
	});

	it('moves between Singles and Doubles by keyboard', async () => {
		const series = await loaded(MIXED_NEWEST);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		const doubles = page.getByRole('radio', { name: 'Doubles' });
		await expect.element(doubles).toBeChecked();
		(doubles.element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect
			.element(page.getByTestId('rating-chart'))
			.toHaveAttribute('data-format', 'singles');
	});

	it('says so when the history has only breakdown changes', async () => {
		const series = await loaded([
			change({ recordedAt: '2026-11-17T09:00:00Z' }),
			change({ format: 'doubles_women', recordedAt: '2026-11-15T09:00:00Z' })
		]);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect.element(page.getByText('No Singles or Doubles rating changes yet.')).toBeVisible();
		await expect.element(page.getByTestId('rating-history-chart')).not.toBeInTheDocument();
		await expect.element(page.getByText('No rating changes yet.')).not.toBeInTheDocument();
	});

	it('keeps the plain line when the history is empty', async () => {
		const series = await loaded([]);
		await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile',
			breakdown: false
		});
		await expect.element(page.getByText('No rating changes yet.')).toBeVisible();
	});

	it('keeps every format by default', async () => {
		const series = await loaded(MIXED_NEWEST);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await expect.element(page.getByRole('group', { name: 'Format' })).toBeVisible();
		expect(radios()).toEqual(['Singles', 'Doubles', 'Mixed doubles']);
	});
});
