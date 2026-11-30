import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import { MyRatings } from './my-ratings.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { RatingHistoryView } from './rating-history.svelte.js';
import RatingsPage from './ratings-page.svelte';
import { STATS } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	session.reset();
});

it('puts focus on the page title when Try again on the chart finds nothing to plot', async () => {
	// The first read of the chart fails. Try again lands with an empty history, so the Rating
	// history section, and the Try again button in it, go away.
	let reads = 0;
	const series = new RatingHistorySeries(async () => {
		reads++;
		if (reads === 1) {
			throw new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });
		}
		return { items: [], count: 0 };
	});
	await render(RatingsPage, {
		ratings: new MyRatings(async () => ({ demonstration: true, ratings: [] })),
		history: new RatingHistoryView(async () => ({ items: [], count: 0 })),
		series,
		stats: new PlayerStatsView(async () => STATS)
	});
	const region = page.getByRole('region', { name: 'Rating history' });
	await region.getByRole('button', { name: 'Try again' }).click();
	await expect.element(region).not.toBeInTheDocument();
	await expect.element(page.getByRole('heading', { level: 1, name: 'Ratings' })).toHaveFocus();
});
