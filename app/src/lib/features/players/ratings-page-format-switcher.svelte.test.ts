import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import { MyRatings } from './my-ratings.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { RatingHistoryView } from './rating-history.svelte.js';
import RatingsPage from './ratings-page.svelte';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerStats, RatingChange, RatingFormat } from './types.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

let made = 0;

/** Two made-up live updates in `format`, the newer on day `day` of November 2026. */
function changes(format: RatingFormat, day: number): RatingChange[] {
	return [0, 1].map((i) => ({
		format,
		kind: 'live_update',
		value: 3 + i / 10,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day - i, 9)).toISOString(),
		match: buildCode('match', `7QK2H9WD${String(++made).padStart(3, '2')}`),
		delta: 0.1
	}));
}

// Singles changed most recently, so the page opens on Singles. Doubles has stats too.
const BOTH = [...changes('singles', 12), ...changes('doubles', 8)];

function loaders(stats: PlayerStats | null, history: RatingChange[]) {
	return {
		ratings: new MyRatings(async () => ({ demonstration: true, ratings: [] })),
		history: new RatingHistoryView(async () => ({ items: history, count: history.length })),
		series: new RatingHistorySeries(async () => ({ items: history, count: history.length })),
		stats: new PlayerStatsView(async () => stats)
	};
}

const statsRegion = () => page.getByRole('region', { name: 'Stats' });
const historyRegion = () => page.getByRole('region', { name: 'Rating history' });
const shownStats = () =>
	statsRegion().getByRole('listitem').element().getAttribute('data-format') as string;
const chartFormat = () =>
	page.getByTestId('rating-chart').element().getAttribute('data-format') as string;

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	session.reset();
});

describe('RatingsPage format switcher', () => {
	it('shows one format at a time, and one switcher moves Stats and the chart together', async () => {
		await render(RatingsPage, loaders(STATS, BOTH));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		// One Format switcher on the page, in Stats, which shows first.
		await expect.element(statsRegion().getByRole('radiogroup')).toBeVisible();
		expect(page.getByRole('radiogroup').elements()).toHaveLength(1);
		expect(statsRegion().getByRole('listitem').elements()).toHaveLength(1);
		expect(shownStats()).toBe('singles');
		expect(chartFormat()).toBe('singles');
		await expect.element(historyRegion().getByTestId('chart-format')).toHaveTextContent('Singles');

		await statsRegion().getByRole('radio', { name: 'Doubles' }).click();
		await expect.poll(shownStats).toBe('doubles');
		await expect.poll(chartFormat).toBe('doubles');
		await expect.element(historyRegion().getByTestId('chart-format')).toHaveTextContent('Doubles');
	});

	it('moves both with the arrow keys', async () => {
		await render(RatingsPage, loaders(STATS, BOTH));
		const singles = statsRegion().getByRole('radio', { name: 'Singles' });
		await expect.element(singles).toBeChecked();
		(singles.element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(statsRegion().getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.poll(shownStats).toBe('doubles');
		await expect.poll(chartFormat).toBe('doubles');
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(shownStats).toBe('singles');
		await expect.poll(chartFormat).toBe('singles');
	});

	it('shows no switcher for a player with one format', async () => {
		const doublesOnly: PlayerStats = { demonstration: true, formats: [formatStats()] };
		await render(RatingsPage, loaders(doublesOnly, changes('doubles', 8)));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(page.getByRole('radio').elements()).toHaveLength(0);
		expect(shownStats()).toBe('doubles');
		expect(chartFormat()).toBe('doubles');
	});

	it('drops the Doubles breakdown label, since the switcher names the format', async () => {
		const mixed: PlayerStats = {
			demonstration: true,
			formats: [formatStats(), formatStats({ format: 'mixed_doubles' })]
		};
		await render(RatingsPage, loaders(mixed, changes('mixed_doubles', 8)));
		await expect.poll(shownStats).toBe('mixed_doubles');
		await expect
			.element(statsRegion().getByRole('heading', { name: 'Mixed doubles' }))
			.toBeVisible();
		await expect.element(statsRegion().getByText('Doubles breakdown')).not.toBeInTheDocument();
	});

	it('says when the picked format has stats but no rating change', async () => {
		await render(RatingsPage, loaders(STATS, changes('singles', 12)));
		await statsRegion().getByRole('radio', { name: 'Doubles' }).click();
		await expect.poll(shownStats).toBe('doubles');
		await expect.element(historyRegion().getByText('No Doubles rating changes yet.')).toBeVisible();
		await expect.element(page.getByTestId('rating-chart')).not.toBeInTheDocument();
	});

	it('puts the switcher in the chart when the stats are hidden (404)', async () => {
		await render(RatingsPage, loaders(null, BOTH));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		await expect.element(statsRegion()).not.toBeInTheDocument();
		const group = historyRegion().getByRole('radiogroup');
		await expect.element(group).toBeVisible();
		expect(page.getByRole('radiogroup').elements()).toHaveLength(1);
		await historyRegion().getByRole('radio', { name: 'Doubles' }).click();
		await expect.poll(chartFormat).toBe('doubles');
	});
});
