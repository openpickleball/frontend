import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

const PLAYER = buildCode('player', '4RWN8TQ');
const MATCH_A = buildCode('match', 'D9PW5KXE7RM');
const MATCH_B = buildCode('match', 'H2ZA6TQN4CJ');

// Made-up changes, newest first as the backend sends them.
function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'mixed_doubles',
		kind: 'live_update',
		value: 3.4,
		reliability: 58,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: '2026-11-14T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

const MIXED_AND_SINGLES: RatingChange[] = [
	change({
		value: 3.42,
		reliability: 65,
		recordedAt: '2026-11-17T09:00:00Z',
		match: MATCH_A,
		delta: 0.04
	}),
	change({
		format: 'singles',
		kind: 'removed',
		value: 2.95,
		reliability: 12,
		importedReliability: 30,
		recordedAt: '2026-11-16T09:00:00Z'
	}),
	change({ kind: 'replay', value: 3.38, reliability: 60, recordedAt: '2026-11-16T09:00:00Z' }),
	change({
		value: 3.4,
		reliability: 58,
		recordedAt: '2026-11-14T09:00:00Z',
		match: MATCH_B,
		delta: -0.05
	}),
	change({
		format: 'singles',
		value: 2.95,
		reliability: 12,
		importedReliability: 30,
		recordedAt: '2026-11-09T09:00:00Z',
		delta: 0.1
	})
];

async function loaded(items: RatingChange[], count = items.length): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => ({ items, count }));
	await series.load(PLAYER);
	return series;
}

/** The element's text with its whitespace collapsed, once it is in the page. */
async function textOf(locator: ReturnType<typeof page.getByTestId>): Promise<string> {
	await expect.element(locator).toBeInTheDocument();
	return (locator.element().textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Show mixed doubles in the chart, whichever format it opened on. */
async function showMixed() {
	await page.getByRole('radio', { name: 'Mixed doubles' }).click();
	await expect
		.element(page.getByTestId('rating-chart'))
		.toHaveAttribute('data-format', 'mixed_doubles');
}

const failing = (kind: AppErrorKind) =>
	new RatingHistorySeries(async () => {
		throw new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
	});

describe('RatingHistoryChart', () => {
	it('opens on mixed doubles, still rated, when a recount removed the singles rating', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		const group = page.getByRole('group', { name: 'Format' });
		await expect.element(group).toBeVisible();
		expect(
			group
				.getByRole('radio')
				.elements()
				.map((radio) => radio.textContent?.trim())
		).toEqual(['Singles', 'Mixed doubles']);
		await expect.element(page.getByRole('radio', { name: 'Mixed doubles' })).toBeChecked();
		await expect
			.element(page.getByTestId('rating-chart'))
			.toHaveAttribute('data-format', 'mixed_doubles');
		expect(page.getByTestId('chart-point').elements()).toHaveLength(3);
	});

	it('switches the line to another format', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await showMixed();
		expect(page.getByTestId('chart-point').elements()).toHaveLength(3);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect
			.element(page.getByTestId('rating-chart'))
			.toHaveAttribute('data-format', 'singles');
		// The removed singles rating is not plotted.
		expect(page.getByTestId('chart-point').elements()).toHaveLength(1);
		// The newest singles change is a removal, so there is no current reliability.
		expect(await textOf(page.getByTestId('chart-reliability'))).toBe(
			'All matches were counted again and this rating no longer applies.'
		);
	});

	it('names a single format in text, with no switcher', async () => {
		const series = await loaded([change({ format: 'doubles_men', value: 3.84, reliability: 91 })]);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		expect(page.getByRole('radio').elements()).toHaveLength(0);
		await expect.element(page.getByTestId('chart-format')).toHaveTextContent("Men's doubles");
	});

	it('labels a demonstration, and never calls it an OPEN rating', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		const screen = await render(RatingHistoryChart, {
			series,
			linkMatches: false,
			variant: 'profile'
		});
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/OPEN rating/i);
	});

	it('shows no Demonstration label when no change is one', async () => {
		const series = await loaded([change({ demonstration: false })]);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
	});

	it('shows the newest reliability of the shown format next to the chart', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await showMixed();
		expect(await textOf(page.getByTestId('chart-reliability'))).toContain(
			'Reliability: 65 out of 100'
		);
		expect(await textOf(page.getByTestId('chart-reliability'))).not.toContain('external');
	});

	it('links a point to its match only when told to, and only with a match code', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
		await showMixed();
		const links = page.getByTestId('rating-chart').getByRole('link');
		expect(links.elements()).toHaveLength(2);
		await expect
			.element(page.getByRole('link', { name: '17 Nov 2026: 3.42, +0.04' }))
			.toHaveAttribute('href', `/matches/${MATCH_A}`);
		await expect
			.element(page.getByRole('link', { name: '14 Nov 2026: 3.40, −0.05' }))
			.toHaveAttribute('href', `/matches/${MATCH_B}`);
	});

	it('has no links and no tab stops in the chart without linkMatches', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		const chart = page.getByTestId('rating-chart').element();
		expect(chart.querySelectorAll('a, [tabindex]')).toHaveLength(0);
	});

	it('shows the date, rating, change and reliability of a point on keyboard focus', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
		await showMixed();
		(page.getByRole('link', { name: '14 Nov 2026: 3.40, −0.05' }).element() as HTMLElement).focus();
		const tip = page.getByTestId('chart-tooltip');
		await expect.element(tip).toBeVisible();
		expect(await textOf(tip)).toContain('14 Nov 2026');
		expect(await textOf(tip)).toContain('3.40');
		expect(await textOf(tip)).toContain('−0.05');
		expect(await textOf(tip)).toContain('Reliability: 58 out of 100');
	});

	it('shows the kind for a point with no change, on hover', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await showMixed();
		await userEvent.hover(page.getByTestId('chart-point').nth(1));
		const tip = page.getByTestId('chart-tooltip');
		await expect.element(tip).toBeVisible();
		expect(await textOf(tip)).toContain('3.38');
		expect(await textOf(tip)).toContain('Recounted');
	});

	it('swaps the chart for a table of every change, newest first, removed ones included', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await page.getByRole('radio', { name: 'Singles' }).click();
		const toggle = page.getByRole('button', { name: 'Show as table' });
		await expect.element(toggle).toHaveAttribute('aria-pressed', 'false');
		await toggle.click();
		await expect.element(toggle).toHaveAttribute('aria-pressed', 'true');
		await expect.element(page.getByRole('button', { name: 'Show as table' })).toBeVisible();
		expect(page.getByTestId('rating-chart').elements()).toHaveLength(0);
		const table = page.getByRole('table');
		const rows = table.getByRole('row').elements().slice(1);
		expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
			'16 Nov 2026 2.95 Removed 12 out of 100',
			'9 Nov 2026 2.95 +0.10 12 out of 100'
		]);
		expect(table.getByRole('link').elements()).toHaveLength(0);
		await toggle.click();
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
	});

	it('links each match in the table when allowed', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
		await showMixed();
		await page.getByRole('button', { name: 'Show as table' }).click();
		const links = page.getByRole('table').getByRole('link');
		expect(links.elements().map((link) => link.getAttribute('href'))).toEqual([
			`/matches/${MATCH_A}`,
			`/matches/${MATCH_B}`
		]);
		await expect
			.element(page.getByRole('link', { name: 'Open the match of 17 Nov 2026: 3.42, +0.04' }))
			.toBeVisible();
	});

	it('says when it shows only the latest 500 changes', async () => {
		const series = new RatingHistorySeries(async (_code, offset) => ({
			items: Array.from({ length: 100 }, (_, i) =>
				change({
					value: 3 + (offset + i) / 1000,
					recordedAt: new Date(Date.UTC(2026, 0, 1) - (offset + i) * 864e5).toISOString()
				})
			),
			count: 640
		}));
		await series.load(PLAYER);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await expect.element(page.getByText('Showing the latest 500 changes.')).toBeVisible();
	});

	it('shows no note when it has every change', async () => {
		const series = await loaded(MIXED_AND_SINGLES);
		await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByText(/Showing the latest/).elements()).toHaveLength(0);
	});

	it('fits a 320px column without scrolling sideways, chart and table', async () => {
		await page.viewport(320, 800);
		const series = await loaded(MIXED_AND_SINGLES);
		const screen = await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
		const svg = page.getByTestId('rating-chart').element().querySelector('svg') as SVGSVGElement;
		expect(svg.getBoundingClientRect().width).toBeLessThanOrEqual(320);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		await page.getByRole('button', { name: 'Show as table' }).click();
		await expect.element(page.getByRole('table')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});

	it('runs no animation', async () => {
		// Mixed doubles only, so the chart opens on its linked points with no click first.
		const series = await loaded(MIXED_AND_SINGLES.filter((c) => c.format === 'mixed_doubles'));
		await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
		(page.getByRole('link').first().element() as HTMLElement).focus();
		await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
		expect(document.getAnimations()).toHaveLength(0);
	});

	describe('states', () => {
		it('shows a loading state while it reads', async () => {
			const series = new RatingHistorySeries(() => new Promise(() => {}));
			void series.load(PLAYER);
			await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
			await expect.element(page.getByText('Loading rating history…')).toBeInTheDocument();
		});

		it('says there are no changes yet on a profile', async () => {
			const series = await loaded([]);
			await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
			await expect.element(page.getByText('No rating changes yet.')).toBeVisible();
		});

		it('says there are no changes yet when every change was removed', async () => {
			const series = await loaded([change({ kind: 'removed' })]);
			await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
			await expect.element(page.getByText('No rating changes yet.')).toBeVisible();
		});

		it('leaves the empty and hidden words to the list on the Ratings tab', async () => {
			for (const series of [await loaded([]), new RatingHistorySeries(async () => null)]) {
				await series.load(PLAYER);
				const screen = await render(RatingHistoryChart, {
					series,
					linkMatches: true,
					variant: 'tab'
				});
				expect(screen.container.textContent?.trim()).toBe('');
				await screen.unmount();
			}
		});

		it.each([
			[
				'network',
				"You're offline.",
				'This rating history needs a connection. Check it, then try again.'
			],
			[
				'throttled',
				"This rating history didn't load.",
				'Too many requests in a short time. Wait a minute, then try again.'
			],
			[
				'server',
				"This rating history didn't load.",
				'Something went wrong on our side. Wait a moment, then try again.'
			]
		] as const)('words a %s failure on a profile', async (kind, title, text) => {
			const series = failing(kind);
			await series.load(PLAYER);
			await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
			await expect.element(page.getByText(title)).toBeVisible();
			await expect.element(page.getByText(text)).toBeVisible();
		});

		it('words a failure on the Ratings tab as the chart', async () => {
			const series = failing('server');
			await series.load(PLAYER);
			await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
			await expect.element(page.getByText("The chart didn't load.")).toBeVisible();
		});
	});
});
