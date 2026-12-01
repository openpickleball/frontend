import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import { MyRatings } from './my-ratings.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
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

it('keeps focus in Rating history when Try again on the chart finds nothing to plot', async () => {
	// The first read of the chart fails. Try again lands with an empty history, so the chart and
	// its Try again button give way to a sentence. Focus goes to the section, not the top.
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
		series,
		stats: new PlayerStatsView(async () => STATS)
	});
	const region = page.getByRole('region', { name: 'Rating history' });
	await region.getByRole('button', { name: 'Try again' }).click();
	await expect.element(region.getByText(/^Nothing has changed your ratings yet\./)).toBeVisible();
	await expect.element(region.getByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	await expect
		.poll(() => document.activeElement?.closest('section')?.getAttribute('aria-labelledby'))
		.toBeTruthy();
});
