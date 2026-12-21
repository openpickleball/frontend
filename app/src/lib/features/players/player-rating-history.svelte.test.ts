import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerRatingHistory from './player-rating-history.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

const OREN = buildCode('player', '9HJD3XK');
const TAMSIN = buildCode('player', '4RWN8TQ');
const MATCH = buildCode('match', 'D9PW5KXE7RM');

// A made-up change, from a singles match.
const CHANGE: RatingChange = {
	format: 'singles',
	kind: 'live_update',
	value: 3.05,
	reliability: 72,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: '2026-11-15T09:00:00Z',
	match: MATCH,
	delta: 0.03
};

async function loaded(items: RatingChange[] | null): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () =>
		items === null ? null : { items, count: items.length }
	);
	await series.load(OREN);
	return series;
}

describe('PlayerRatingHistory', () => {
	it('shows a Rating history section with the chart', async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		await expect.element(page.getByRole('region', { name: 'Rating history' })).toBeVisible();
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
	});

	it('shows one Demonstration label by the section title, and none without one', async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		const region = page.getByRole('region', { name: 'Rating history' });
		await expect
			.element(region.getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
		expect(region.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it("links no match on another player's profile", async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		// No match link: the only link is How this works (frontend#787), to openpb.org.
		expect(
			page
				.getByRole('link')
				.elements()
				.map((link) => link.getAttribute('href'))
		).toEqual(['https://openpb.org/#how']);
	});

	it('links the matches on your own profile, whatever the case of the code', async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN.toLowerCase(), mine: OREN });
		await expect
			.element(page.getByRole('link', { name: '15 Nov 2026: 3.05, +0.03, Reliability Reliable' }))
			.toHaveAttribute('href', `/matches/${MATCH}`);
	});

	it('links nothing while your own code is unknown', async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: null });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		// No match link: the only link is How this works (frontend#787), to openpb.org.
		expect(
			page
				.getByRole('link')
				.elements()
				.map((link) => link.getAttribute('href'))
		).toEqual(['https://openpb.org/#how']);
	});

	it('leaves the section out for a hidden history, and never says why', async () => {
		const series = await loaded(null);
		const screen = await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		expect(screen.container.textContent?.trim()).toBe('');
		expect(screen.container.textContent).not.toMatch(/private/i);
	});

	it('charts only Singles and Doubles, even when the backend sent the breakdown', async () => {
		const series = await loaded([
			{ ...CHANGE, format: 'mixed_doubles', recordedAt: '2026-11-17T09:00:00Z' },
			CHANGE
		]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		await expect
			.element(page.getByTestId('rating-chart'))
			.toHaveAttribute('data-format', 'singles');
		expect(page.getByText('Mixed doubles').elements()).toHaveLength(0);
	});

	it('shows the reliability level under the chart, never the number', async () => {
		const series = await loaded([CHANGE]);
		const screen = await render(PlayerRatingHistory, { series, player: OREN, mine: OREN });
		await expect.element(page.getByTestId('chart-strip')).toBeInTheDocument();
		expect(page.getByTestId('chart-strip').element().textContent).toContain('Reliable');
		expect(screen.container.textContent).not.toMatch(/\b72\b|out of 100/);
	});

	it('has no Chart or Table switch, and keeps the table behind a closed See the numbers', async () => {
		const series = await loaded([CHANGE]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: OREN });
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByRole('radio', { name: 'Table' }).elements()).toHaveLength(0);
		const numbers = page.getByTestId('chart-numbers').element() as HTMLDetailsElement;
		expect(numbers.open).toBe(false);
		await expect.element(numbers.querySelector('table')!).not.toBeVisible();
		await page.getByText('See the numbers').click();
		await expect.element(numbers.querySelector('table')!).toBeVisible();
	});

	it('shows the link the page puts in the header', async () => {
		const series = await loaded([CHANGE]);
		const aside = createRawSnippet(() => ({ render: () => '<a href="/x">All changes</a>' }));
		await render(PlayerRatingHistory, { series, player: OREN, mine: OREN, aside });
		await expect.element(page.getByRole('link', { name: 'All changes' })).toBeVisible();
	});

	it('says when there are no changes yet', async () => {
		const series = await loaded([]);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		await expect.element(page.getByText('No rating changes yet.')).toBeVisible();
	});

	it('tries again, then moves focus to the section', async () => {
		let fail = true;
		const series = new RatingHistorySeries(async () => {
			if (fail) {
				throw new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });
			}
			return { items: [CHANGE], count: 1 };
		});
		await series.load(OREN);
		await render(PlayerRatingHistory, { series, player: OREN, mine: TAMSIN });
		fail = false;
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(page.getByRole('region', { name: 'Rating history' })).toHaveFocus();
	});
});
