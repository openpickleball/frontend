import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import Fixture from './format-choice-fixture.test.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerStats, RatingChange, RatingFormat } from './types.js';

const OREN = buildCode('player', '9HJD3XK');

let made = 0;

/** Two made-up changes in `format`, the newer on day `day` of November 2026, with no match. */
function changes(format: RatingFormat, day: number): RatingChange[] {
	made++;
	return [0, 1].map((i) => ({
		format,
		kind: 'live_update',
		value: 3 + i / 10 + made / 100,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day - i, 9)).toISOString(),
		match: null,
		delta: 0.1
	}));
}

async function parts(stats: PlayerStats | null, history: RatingChange[]) {
	const view = new PlayerStatsView(async () => stats);
	const series = new RatingHistorySeries(async () => ({ items: history, count: history.length }));
	await Promise.all([view.load(OREN), series.load(OREN)]);
	return { stats: view, series };
}

const statsRegion = () => page.getByRole('region', { name: 'Stats' });
const historyRegion = () => page.getByRole('region', { name: 'Rating history' });
const chartFormat = () =>
	page.getByTestId('rating-chart').element().getAttribute('data-format') as string;

describe("another player's profile with one format switcher", () => {
	it('offers only Singles and Doubles, in Stats, and moves the chart too', async () => {
		const sent: PlayerStats = {
			demonstration: true,
			formats: [...STATS.formats, formatStats({ format: 'mixed_doubles' })]
		};
		await render(Fixture, await parts(sent, [...changes('doubles', 12), ...changes('singles', 8)]));
		const radios = statsRegion().getByRole('radio');
		await expect.element(radios.first()).toBeVisible();
		expect(radios.elements().map((radio) => radio.textContent?.trim())).toEqual([
			'Singles',
			'Doubles'
		]);
		expect(page.getByRole('radiogroup').elements()).toHaveLength(1);
		expect(chartFormat()).toBe('doubles');
		await statsRegion().getByRole('radio', { name: 'Singles' }).click();
		await expect.poll(chartFormat).toBe('singles');
		await expect
			.element(statsRegion().getByRole('listitem'))
			.toHaveAttribute('data-format', 'singles');
		await expect.element(page.getByText(/Mixed doubles|Doubles breakdown/)).not.toBeInTheDocument();
	});

	it('shows no switcher for a player with only Doubles', async () => {
		const doublesOnly: PlayerStats = { demonstration: true, formats: [formatStats()] };
		await render(Fixture, await parts(doublesOnly, changes('doubles', 12)));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByRole('radio').elements()).toHaveLength(0);
		await expect.element(historyRegion().getByTestId('chart-format')).toHaveTextContent('Doubles');
	});

	it('puts the switcher in the chart when the stats are hidden (404)', async () => {
		await render(Fixture, await parts(null, [...changes('doubles', 12), ...changes('singles', 8)]));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(statsRegion()).not.toBeInTheDocument();
		await expect.element(historyRegion().getByRole('radiogroup')).toBeVisible();
		await historyRegion().getByRole('radio', { name: 'Singles' }).click();
		await expect.poll(chartFormat).toBe('singles');
	});
});
