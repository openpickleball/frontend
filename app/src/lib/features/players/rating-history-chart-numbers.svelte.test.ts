import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerRatingHistory from './player-rating-history.svelte';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// The summary, the table behind See the numbers and How this works (frontend#787). Made-up
// Doubles changes, newest first, with "now" fixed at noon on 12 December 2026.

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
		match: MATCH,
		delta: 0.02,
		...more
	};
}

const HISTORY = [
	change(new Date(2026, 11, 1), { value: 3.62, delta: 0.04 }),
	change(new Date(2026, 10, 20), { value: 3.58, delta: -0.03, reliabilityLevel: 'building' }),
	change(new Date(2026, 6, 1), { value: 3.61, delta: 0.01, reliabilityLevel: 'building' }),
	change(new Date(2026, 1, 1), { value: 3.4, delta: 0.05, reliabilityLevel: 'new' }),
	change(new Date(2026, 1, 1), { format: 'singles', value: 2.9, delta: 0.01 })
];

async function loaded(items: RatingChange[]): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	return series;
}

async function draw(items: RatingChange[], format: 'doubles' | 'singles' = 'doubles') {
	const series = await loaded(items);
	return render(RatingHistoryChart, {
		series,
		linkMatches: true,
		format,
		now,
		onrange: () => {}
	});
}

const summary = () => page.getByTestId('chart-summary');
const details = () => page.getByTestId('chart-numbers').element() as HTMLDetailsElement;
const open = async () => {
	await page.getByText('See the numbers').click();
	await expect.element(page.getByRole('table')).toBeVisible();
};
const tableRows = () =>
	page
		.getByRole('table')
		.element()
		.querySelectorAll('tbody tr')
		.values()
		.map((row) => [...row.children].map((cell) => cell.textContent?.trim() ?? ''))
		.toArray();
const pointNames = () =>
	page
		.getByTestId('chart-point')
		.elements()
		.map((point) => point.getAttribute('aria-label'));

describe('RatingHistoryChart summary and numbers', () => {
	it('sums the chart up from the first and last points, as sent', async () => {
		await draw(HISTORY);
		await expect
			.element(summary())
			.toHaveTextContent('The Doubles rating was 3.40 on 1 Feb 2026 and 3.62 on 1 Dec 2026.');
		// Above the plot.
		const chart = page.getByTestId('rating-chart').element();
		expect(
			summary().element().compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('names one point alone', async () => {
		await draw(HISTORY, 'singles');
		await expect.element(summary()).toHaveTextContent('The Singles rating was 2.90 on 1 Feb 2026.');
	});

	it('keeps the table closed, then lists the same changes as the points, newest first', async () => {
		await draw(HISTORY);
		expect(details().open).toBe(false);
		await open();
		await expect
			.element(page.getByRole('table', { name: 'Doubles rating changes, newest first' }))
			.toBeVisible();
		const fromTable = tableRows().map(
			([date, rating, delta, level]) => `${date}: ${rating}, ${delta}, Reliability ${level}`
		);
		expect(fromTable).toEqual(pointNames().reverse());
		expect(tableRows().map((row) => row[3])).toEqual(['Reliable', 'Building', 'Building', 'New']);
		expect(page.getByRole('rowheader').elements()).toHaveLength(4);
	});

	it('follows the range picker', async () => {
		await draw(HISTORY);
		await open();
		await userEvent.selectOptions(page.getByRole('combobox', { name: 'Time range' }), '3m');
		await expect.poll(() => tableRows().length).toBe(2);
		expect(tableRows().map((row) => row[0])).toEqual(['1 Dec 2026', '20 Nov 2026']);
		await expect
			.element(summary())
			.toHaveTextContent('The Doubles rating was 3.58 on 20 Nov 2026 and 3.62 on 1 Dec 2026.');
	});

	it('lists a removal with no rating and no level', async () => {
		await draw([
			change(new Date(2026, 11, 1), { value: 3.3, delta: 0.02 }),
			change(new Date(2026, 10, 1), { kind: 'removed', value: 3.2, delta: null, match: null }),
			change(new Date(2026, 9, 1), { value: 3.2, delta: 0.01 })
		]);
		await open();
		expect(tableRows()[1]).toEqual(['1 Nov 2026', '', 'Removed', '']);
		expect(pointNames()).toHaveLength(2);
	});

	it('ends with How this works, opening openpb.org in a new tab', async () => {
		await draw(HISTORY);
		const link = page.getByRole('link', { name: 'How this works (opens in a new tab)' });
		await expect.element(link).toHaveAttribute('href', 'https://openpb.org/#how');
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(link).toHaveAttribute('rel', 'noopener');
		expect(
			details().compareDocumentPosition(link.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('says what is empty through the unlock state, with the same words', async () => {
		await draw([]);
		await expect
			.element(page.getByTestId('chart-unlock').getByText('No rating changes yet.'))
			.toBeVisible();
		expect(page.getByTestId('chart-numbers').elements()).toHaveLength(0);
		expect(page.getByTestId('chart-summary').elements()).toHaveLength(0);
	});

	it('says a picked format is empty through the unlock state', async () => {
		await draw([change(new Date(2026, 1, 1), { format: 'singles' })]);
		await expect
			.element(page.getByTestId('chart-unlock').getByText('No Doubles rating changes yet.'))
			.toBeVisible();
	});

	it('keeps one Demonstration label on the section', async () => {
		const series = await loaded(HISTORY);
		await render(PlayerRatingHistory, { series, player: PLAYER, mine: PLAYER, format: 'doubles' });
		await expect.element(page.getByTestId('chart-summary')).toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
		expect(document.body.textContent).not.toContain('OPEN rating');
	});
});
