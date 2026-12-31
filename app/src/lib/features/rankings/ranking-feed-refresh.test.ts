/**
 * What a club's page needs from a ranking (frontend#993): the first page again with the rows as they
 * are meanwhile, and the whole error, for the wait after a 429. Made-up players only.
 */
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
import type { RankingPage } from './rankings.js';
import { deferred, rankingEntry, rankingPage } from './testing.js';

const throttled = () =>
	new AppError({
		kind: 'throttled',
		status: 429,
		code: 'throttled',
		message: 'x',
		fields: {},
		retryAfter: 40
	});
const BEFORE = rankingPage([rankingEntry(1), rankingEntry(2)], { hasMore: true });
const AFTER = rankingPage([rankingEntry(3)]);

/** A feed that has loaded `BEFORE`, whose next answer is `next`. */
async function loaded() {
	const next = deferred<RankingPage>();
	const fetch = vi.fn<RankingFetcher>().mockResolvedValueOnce(BEFORE);
	fetch.mockReturnValueOnce(next.promise);
	const feed = new RankingFeed(fetch);
	await feed.load('singles');
	return { feed, fetch, next };
}

describe('why a read failed', () => {
	it('is kept whole for the first page, until the next read', async () => {
		const fetch = vi.fn<RankingFetcher>().mockRejectedValueOnce(throttled());
		fetch.mockResolvedValue(BEFORE);
		const feed = new RankingFeed(fetch);
		await feed.load('doubles');
		expect(feed.error).toMatchObject({ kind: 'throttled', retryAfter: 40 });
		await feed.retry();
		expect(feed.error).toBeNull();
	});

	it('is kept whole for Show more, until the next one', async () => {
		const { feed, fetch, next } = await loaded();
		next.reject(throttled());
		await feed.more();
		expect(feed.moreError).toMatchObject({ kind: 'throttled', retryAfter: 40 });
		fetch.mockResolvedValue(AFTER);
		await feed.more();
		expect(feed.moreError).toBeNull();
	});
});

describe('refresh', () => {
	it('keeps the rows until the first page is here, then shows only that', async () => {
		const { feed, fetch, next } = await loaded();
		const done = feed.refresh();
		expect(fetch.mock.lastCall).toEqual(['singles', feed.area, 0]);
		expect([feed.status, feed.entries, feed.refreshing]).toEqual(['ready', BEFORE.entries, true]);
		next.resolve(AFTER);
		expect(await done).toBe(true);
		expect([feed.entries, feed.hasMore, feed.refreshing]).toEqual([AFTER.entries, false, false]);
		expect(feed.kept?.entries).toEqual(AFTER.entries);
	});

	it('gives nothing to keep and adds no page while it is out', async () => {
		const { feed, fetch } = await loaded();
		void feed.refresh();
		expect(feed.kept).toBeNull();
		expect(await feed.more()).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('drops the page that Show more waits for', async () => {
		const { feed, fetch, next } = await loaded();
		const more = feed.more();
		fetch.mockResolvedValueOnce(AFTER);
		await feed.refresh();
		next.resolve(rankingPage([rankingEntry(9)]));
		expect(await more).toBe('dropped');
		expect([feed.entries, feed.moreStatus]).toEqual([AFTER.entries, 'idle']);
	});

	it('shows why it failed, with no rows from before', async () => {
		const { feed, next } = await loaded();
		const done = feed.refresh();
		next.reject(throttled());
		await done;
		expect([feed.status, feed.error?.kind, feed.entries]).toEqual(['error', 'throttled', []]);
		expect([feed.kept, feed.refreshing]).toEqual([null, false]);
	});

	it.each([
		['load', (feed: RankingFeed) => feed.load('doubles')],
		['refresh', (feed: RankingFeed) => feed.refresh()]
	])('gives way to a newer %s', async (_, newer) => {
		const { feed, fetch, next } = await loaded();
		const old = feed.refresh();
		fetch.mockResolvedValueOnce(AFTER);
		await newer(feed);
		next.resolve(BEFORE);
		expect(await old).toBe(false);
		expect([feed.entries, feed.refreshing]).toEqual([AFTER.entries, false]);
	});

	it('gives way to a kept list', async () => {
		const { feed, next } = await loaded();
		const kept = { ...feed.kept!, entries: [rankingEntry(7)] };
		const old = feed.refresh();
		feed.restore(kept);
		next.resolve(AFTER);
		expect(await old).toBe(false);
		expect([feed.entries, feed.refreshing]).toEqual([kept.entries, false]);
	});

	it('drops its answer after cancel(), and still gives nothing to keep', async () => {
		const { feed, next } = await loaded();
		const old = feed.refresh();
		feed.cancel();
		next.resolve(AFTER);
		expect(await old).toBe(false);
		expect([feed.entries, feed.kept]).toEqual([BEFORE.entries, null]);
	});

	it('is a first load when nothing shows yet', async () => {
		const fetch = vi.fn<RankingFetcher>().mockRejectedValueOnce(throttled());
		const next = deferred<RankingPage>();
		fetch.mockReturnValueOnce(next.promise);
		const feed = new RankingFeed(fetch);
		await feed.load('singles');
		const done = feed.refresh();
		expect([feed.status, feed.error]).toEqual(['loading', null]);
		next.resolve(AFTER);
		await done;
		expect([feed.status, feed.format, feed.entries]).toEqual(['ready', 'singles', AFTER.entries]);
	});
});
