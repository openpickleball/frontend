import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import { MyRatings } from './my-ratings.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { RatingHistoryView } from './rating-history.svelte.js';
import RatingsPage from './ratings-page.svelte';
import { STATS } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerStats, RatingChange } from './types.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

const CHANGES: RatingChange[] = [1, 2].map((i) => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + i / 10,
	reliability: 50,
	importedReliability: null,
	established: true,
	provisional: false,
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 12 - i, 9)).toISOString(),
	match: buildCode('match', `7QK2H9WD3N${i}`),
	delta: 0.1
}));

function loaders(stats: PlayerStats | null = STATS, changes: RatingChange[] = CHANGES) {
	return {
		ratings: new MyRatings(async () => ({ demonstration: true, ratings: [] })),
		history: new RatingHistoryView(async () => ({ items: changes, count: changes.length })),
		series: new RatingHistorySeries(async () => ({ items: changes, count: changes.length })),
		stats: new PlayerStatsView(async () => stats)
	};
}

const headings = () =>
	page
		.getByRole('heading', { level: 2 })
		.elements()
		.map((h) => h.textContent?.trim());

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	session.reset();
});

describe('RatingsPage', () => {
	it('shows Current ratings, Stats, Rating history, then What moved it', async () => {
		await render(RatingsPage, loaders());
		await expect.element(page.getByTestId('format-stats')).toBeVisible();
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(headings()).toEqual(['Current ratings', 'Stats', 'Rating history', 'What moved it']);
	});

	it('loads the stats for your code', async () => {
		const asked: string[] = [];
		const parts = loaders();
		parts.stats = new PlayerStatsView(async (code) => {
			asked.push(code);
			return STATS;
		});
		await render(RatingsPage, parts);
		await expect.element(page.getByTestId('format-stats')).toBeVisible();
		expect(asked).toEqual([TAMSIN]);
	});

	it('keeps the chart in Rating history and the list in What moved it', async () => {
		await render(RatingsPage, loaders());
		const chart = page.getByRole('region', { name: 'Rating history' });
		await expect.element(chart.getByTestId('rating-chart')).toBeVisible();
		await expect.element(chart.getByTestId('rating-history')).not.toBeInTheDocument();
		const moved = page.getByRole('region', { name: 'What moved it' });
		await expect.element(moved.getByTestId('rating-history')).toBeVisible();
	});

	it('draws What moved it with the snippet the route passes, given the page to show', async () => {
		let given: unknown;
		const moved = createRawSnippet<[{ history: RatingHistoryView; onpage: unknown }]>((args) => {
			given = args().history;
			return { render: () => '<p data-testid="moved-stand-in">Moved</p>' };
		});
		const parts = loaders();
		await render(RatingsPage, { ...parts, moved });
		const region = page.getByRole('region', { name: 'What moved it' });
		await expect.element(region.getByTestId('moved-stand-in')).toBeVisible();
		expect(given).toBe(parts.history);
	});

	it('leaves Stats out, with no word about why, when the stats are hidden (404)', async () => {
		await render(RatingsPage, loaders(null));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(headings()).toEqual(['Current ratings', 'Rating history', 'What moved it']);
	});

	it('leaves Rating history out when nothing has changed the ratings, and says so once', async () => {
		await render(RatingsPage, loaders(STATS, []));
		await expect
			.element(page.getByText('Nothing has changed your ratings yet.', { exact: false }))
			.toBeVisible();
		expect(headings()).toEqual(['Current ratings', 'Stats', 'What moved it']);
	});
});
