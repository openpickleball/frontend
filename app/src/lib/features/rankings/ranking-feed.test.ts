import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { RankingFeed } from './ranking-feed.svelte.js';
import { EVERYWHERE, type RankingArea, type RankingEntry, type RankingPage } from './rankings.js';
import { deferred, rankingEntry, rankingPage } from './testing.js';

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const range = (from: number, to: number): RankingEntry[] =>
	Array.from({ length: to - from }, (_, index) => rankingEntry(from + index + 1));
const QUEN: RankingArea = { region: 'Quenmarch', city: '' };

describe('RankingFeed', () => {
	it('loads the first page for the format and area, at offset 0', async () => {
		const asked: unknown[] = [];
		const feed = new RankingFeed(async (format, area, offset) => {
			asked.push([format, area, offset]);
			return rankingPage(range(0, 25), { hasMore: true });
		});
		expect(feed.status).toBe('idle');
		await feed.load('singles', QUEN);
		expect(asked).toEqual([['singles', QUEN, 0]]);
		expect(feed.status).toBe('ready');
		expect(feed.entries).toHaveLength(25);
		expect(feed.hasMore).toBe(true);
		expect(feed.asOf).toBe('2026-12-02');
		expect(feed.format).toBe('singles');
		expect(feed.area).toEqual(QUEN);
	});

	it('keeps area_too_small with no rows', async () => {
		const feed = new RankingFeed(async () => rankingPage([], { areaTooSmall: true }));
		await feed.load('doubles', QUEN);
		expect(feed.status).toBe('ready');
		expect(feed.areaTooSmall).toBe(true);
		expect(feed.entries).toEqual([]);
		expect(feed.hasMore).toBe(false);
	});

	it('keeps why the first page failed, never rejects, and tries again with the same pick', async () => {
		const asked: unknown[] = [];
		let fail = true;
		const feed = new RankingFeed(async (format, area, offset) => {
			asked.push([format, area, offset]);
			if (fail) throw failure('network');
			return rankingPage(range(0, 3));
		});
		await expect(feed.load('singles', QUEN)).resolves.toBe(true);
		expect(feed.status).toBe('error');
		expect(feed.errorKind).toBe('network');
		fail = false;
		expect(await feed.retry()).toBe(true);
		expect(feed.status).toBe('ready');
		expect(feed.errorKind).toBeNull();
		expect(asked).toEqual([
			['singles', QUEN, 0],
			['singles', QUEN, 0]
		]);
	});

	it('counts an error that is not an AppError as ours', async () => {
		const feed = new RankingFeed(async () => {
			throw new TypeError('bad json');
		});
		await feed.load('doubles', EVERYWHERE);
		expect(feed.errorKind).toBe('server');
	});

	it('appends the next page at the offset read so far, and says where the new rows start', async () => {
		const asked: number[] = [];
		const feed = new RankingFeed(async (_format, _area, offset) => {
			asked.push(offset);
			return offset === 0
				? rankingPage(range(0, 25), { hasMore: true })
				: rankingPage(range(25, 50), { hasMore: false, asOf: '2026-12-03' });
		});
		await feed.load('doubles', EVERYWHERE);
		expect(await feed.more()).toBe(25);
		expect(asked).toEqual([0, 25]);
		expect(feed.entries).toHaveLength(50);
		expect(feed.hasMore).toBe(false);
		// The latest page's date.
		expect(feed.asOf).toBe('2026-12-03');
	});

	it('keeps a repeated player, in the order sent', async () => {
		const first = range(0, 2);
		const feed = new RankingFeed(async (_format, _area, offset) =>
			offset === 0
				? rankingPage(first, { hasMore: true })
				: rankingPage([first[1], rankingEntry(3)], { hasMore: false })
		);
		await feed.load('doubles', EVERYWHERE);
		await feed.more();
		expect(feed.entries.map((entry) => entry.code)).toEqual([
			first[0].code,
			first[1].code,
			first[1].code,
			rankingEntry(3).code
		]);
	});

	it('keeps the rows when Show more fails, and says why', async () => {
		let fail = false;
		const feed = new RankingFeed(async () => {
			if (fail) throw failure('throttled');
			return rankingPage(range(0, 25), { hasMore: true });
		});
		await feed.load('doubles', EVERYWHERE);
		fail = true;
		expect(await feed.more()).toBeNull();
		expect(feed.moreStatus).toBe('error');
		expect(feed.moreErrorKind).toBe('throttled');
		expect(feed.entries).toHaveLength(25);
		expect(feed.status).toBe('ready');
		expect(feed.hasMore).toBe(true);
		fail = false;
		expect(await feed.more()).toBe(25);
		expect(feed.moreStatus).toBe('idle');
		expect(feed.moreErrorKind).toBeNull();
	});

	it('returns null and stops offering more when the next page is empty', async () => {
		const feed = new RankingFeed(async (_format, _area, offset) =>
			offset === 0 ? rankingPage(range(0, 25), { hasMore: true }) : rankingPage([])
		);
		await feed.load('doubles', EVERYWHERE);
		expect(await feed.more()).toBeNull();
		expect(feed.hasMore).toBe(false);
		expect(feed.entries).toHaveLength(25);
	});

	it('does nothing on more() with nothing more to read', async () => {
		let calls = 0;
		const feed = new RankingFeed(async () => {
			calls++;
			return rankingPage(range(0, 3));
		});
		await feed.load('doubles', EVERYWHERE);
		expect(await feed.more()).toBeNull();
		expect(calls).toBe(1);
	});

	it('drops an answer for an older format or area', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (format) =>
			format === 'singles' ? slow.promise : rankingPage(range(0, 2))
		);
		const first = feed.load('singles', EVERYWHERE);
		await feed.load('doubles', QUEN);
		slow.resolve(rankingPage(range(10, 30), { hasMore: true }));
		expect(await first).toBe(false);
		expect(feed.format).toBe('doubles');
		expect(feed.area).toEqual(QUEN);
		expect(feed.entries).toHaveLength(2);
		expect(feed.hasMore).toBe(false);
	});

	it('drops a late failure for an older pick', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (format) =>
			format === 'singles' ? slow.promise : rankingPage(range(0, 2))
		);
		const first = feed.load('singles', EVERYWHERE);
		await feed.load('doubles', EVERYWHERE);
		slow.reject(failure());
		expect(await first).toBe(false);
		expect(feed.status).toBe('ready');
	});

	it('drops a Show more answer after a newer load', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (format, _area, offset) => {
			if (offset > 0) return slow.promise;
			return rankingPage(range(0, format === 'doubles' ? 25 : 3), {
				hasMore: format === 'doubles'
			});
		});
		await feed.load('doubles', EVERYWHERE);
		const more = feed.more();
		await feed.load('singles', EVERYWHERE);
		slow.resolve(rankingPage(range(25, 50)));
		// Told apart from "nothing was added", so the page moves no focus for it.
		expect(await more).toBe('dropped');
		expect(feed.entries).toHaveLength(3);
		expect(feed.moreStatus).toBe('idle');
	});

	it('says a failed Show more was dropped after a newer load', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (_format, _area, offset) =>
			offset > 0 ? slow.promise : rankingPage(range(0, 25), { hasMore: true })
		);
		await feed.load('doubles', EVERYWHERE);
		const more = feed.more();
		feed.cancel();
		slow.reject(failure());
		expect(await more).toBe('dropped');
		expect(feed.moreStatus).toBe('loading');
	});

	it('drops answers after cancel()', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async () => slow.promise);
		const pending = feed.load('doubles', EVERYWHERE);
		feed.cancel();
		slow.resolve(rankingPage(range(0, 2)));
		expect(await pending).toBe(false);
		expect(feed.entries).toEqual([]);
		expect(feed.status).toBe('loading');
	});

	it('sends only one Show more at a time', async () => {
		const slow = deferred<RankingPage>();
		let calls = 0;
		const feed = new RankingFeed(async (_format, _area, offset) => {
			calls++;
			return offset === 0 ? rankingPage(range(0, 25), { hasMore: true }) : slow.promise;
		});
		await feed.load('doubles', EVERYWHERE);
		const first = feed.more();
		expect(feed.moreStatus).toBe('loading');
		expect(await feed.more()).toBeNull();
		slow.resolve(rankingPage(range(25, 26)));
		expect(await first).toBe(25);
		expect(calls).toBe(2);
	});
});
