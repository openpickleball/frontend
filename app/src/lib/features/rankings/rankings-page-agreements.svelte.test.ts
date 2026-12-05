/**
 * Rankings (PR #458) and the agreements hold: while the hold refused the ranking, the page said
 * something went wrong on our side. It points to the notice instead, for the first page and for
 * Show more.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError } from '#lib/api/index.js';
import { agreements } from '#lib/features/auth/index.js';
import { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
import RankingsPage from './rankings-page.svelte';
import { rankingEntry, rankingPage } from './testing.js';

const held = () =>
	new AppError({
		kind: 'forbidden',
		status: 403,
		code: 'agreements_required',
		message: 'x',
		fields: {}
	});

async function show(fetch: RankingFetcher) {
	const feed = new RankingFeed(fetch);
	await render(RankingsPage, {
		feed,
		format: 'doubles',
		area: 'everywhere',
		readPlace: async () => ({ region: '', city: '' })
	});
	return feed;
}

afterEach(() => agreements.reset());

describe('RankingsPage during the agreements hold', () => {
	it('points the first page to the notice', async () => {
		agreements.status = 'held';
		await show(async () => {
			throw held();
		});
		await expect.element(page.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
		expect(document.body.textContent).not.toMatch(/on our side/);
	});

	it('points Show more to the notice', async () => {
		agreements.status = 'held';
		await show(async (_format, _area, offset) => {
			if (offset > 0) throw held();
			return rankingPage([rankingEntry(1), rankingEntry(2)], { hasMore: true });
		});
		await page.getByRole('button', { name: /Show more/ }).click();
		await expect.element(page.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
		expect(document.body.textContent).not.toMatch(/on our side/);
	});
});
