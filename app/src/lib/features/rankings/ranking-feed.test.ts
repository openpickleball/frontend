import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { RankingFeed } from './ranking-feed.svelte.js';
import type { RankingEntry, RankingPage } from './rankings.js';
import { deferred, rankingEntry, rankingPage } from './testing.js';

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const range = (from: number, to: number): RankingEntry[] =>
	Array.from({ length: to - from }, (_, index) => rankingEntry(from + index + 1));

describe('RankingFeed', () => {
	it('loads the first page for the format, at offset 0', async () => {
		const asked: unknown[] = [];
		const feed = new RankingFeed(async (format, _area, offset) => {
			asked.push([format, offset]);
			return rankingPage(range(0, 25), { hasMore: true });
		});
		expect(feed.status).toBe('idle');
		await feed.load('singles');
		expect(asked).toEqual([['singles', 0]]);
		expect(feed.status).toBe('ready');
		expect(feed.entries).toHaveLength(25);
		expect(feed.hasMore).toBe(true);
		expect(feed.format).toBe('singles');
	});

	it('keeps why the first page failed, never rejects, and tries again with the same pick', async () => {
		const asked: unknown[] = [];
		let fail = true;
		const feed = new RankingFeed(async (format, _area, offset) => {
			asked.push([format, offset]);
			if (fail) throw failure('network');
			return rankingPage(range(0, 3));
		});
		await expect(feed.load('singles')).resolves.toBe(true);
		expect(feed.status).toBe('error');
		expect(feed.errorKind).toBe('network');
		fail = false;
		expect(await feed.retry()).toBe(true);
		expect(feed.status).toBe('ready');
		expect(feed.errorKind).toBeNull();
		expect(asked).toEqual([
			['singles', 0],
			['singles', 0]
		]);
	});

	it('asks for the area with every page, and again on Try again', async () => {
		const asked: unknown[] = [];
		const area = { region: 'Quenmarch', city: 'Zorvale' };
		let fail = true;
		const feed = new RankingFeed(async (format, picked, offset) => {
			asked.push([format, picked, offset]);
			if (offset === 0 && fail) throw failure('server');
			return rankingPage(range(offset, offset + 25), { hasMore: offset === 0 });
		});
		await feed.load('doubles', area);
		expect(feed.area).toBe(area);
		fail = false;
		await feed.retry();
		await feed.more();
		expect(asked).toEqual([
			['doubles', area, 0],
			['doubles', area, 0],
			['doubles', area, 25]
		]);
	});

	it('loads everywhere when no area is given', async () => {
		const asked: unknown[] = [];
		const feed = new RankingFeed(async (_format, area) => {
			asked.push(area);
			return rankingPage([]);
		});
		await feed.load('doubles');
		expect(asked).toEqual([{ region: '', city: '' }]);
	});

	it('says when the area has too few players, and clears it on the next load', async () => {
		const feed = new RankingFeed(async (_format, area) =>
			rankingPage([], { areaTooSmall: area.region !== '' })
		);
		await feed.load('doubles', { region: 'Quenmarch', city: 'Zorvale' });
		expect(feed.areaTooSmall).toBe(true);
		expect(feed.entries).toEqual([]);
		const next = feed.load('doubles');
		expect(feed.areaTooSmall).toBe(false);
		await next;
		expect(feed.areaTooSmall).toBe(false);
	});

	it('counts an error that is not an AppError as ours', async () => {
		const feed = new RankingFeed(async () => {
			throw new TypeError('bad json');
		});
		await feed.load('doubles');
		expect(feed.errorKind).toBe('server');
	});

	it('appends the next page at the offset read so far, and says where the new rows start', async () => {
		const asked: number[] = [];
		const feed = new RankingFeed(async (_format, _area, offset) => {
			asked.push(offset);
			return offset === 0
				? rankingPage(range(0, 25), { hasMore: true })
				: rankingPage(range(25, 50), { hasMore: false });
		});
		await feed.load('doubles');
		expect(await feed.more()).toBe(25);
		expect(asked).toEqual([0, 25]);
		expect(feed.entries).toHaveLength(50);
		expect(feed.hasMore).toBe(false);
	});

	it('keeps a repeated player, in the order sent', async () => {
		const first = range(0, 2);
		const feed = new RankingFeed(async (_format, _area, offset) =>
			offset === 0
				? rankingPage(first, { hasMore: true })
				: rankingPage([first[1], rankingEntry(3)], { hasMore: false })
		);
		await feed.load('doubles');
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
		await feed.load('doubles');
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
		await feed.load('doubles');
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
		await feed.load('doubles');
		expect(await feed.more()).toBeNull();
		expect(calls).toBe(1);
	});

	it('drops an answer for an older format', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (format) =>
			format === 'singles' ? slow.promise : rankingPage(range(0, 2))
		);
		const first = feed.load('singles');
		await feed.load('doubles');
		slow.resolve(rankingPage(range(10, 30), { hasMore: true }));
		expect(await first).toBe(false);
		expect(feed.format).toBe('doubles');
		expect(feed.entries).toHaveLength(2);
		expect(feed.hasMore).toBe(false);
	});

	it('drops a late failure for an older pick', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async (format) =>
			format === 'singles' ? slow.promise : rankingPage(range(0, 2))
		);
		const first = feed.load('singles');
		await feed.load('doubles');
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
		await feed.load('doubles');
		const more = feed.more();
		await feed.load('singles');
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
		await feed.load('doubles');
		const more = feed.more();
		feed.cancel();
		slow.reject(failure());
		expect(await more).toBe('dropped');
		expect(feed.moreStatus).toBe('loading');
	});

	it('drops answers after cancel()', async () => {
		const slow = deferred<RankingPage>();
		const feed = new RankingFeed(async () => slow.promise);
		const pending = feed.load('doubles');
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
		await feed.load('doubles');
		const first = feed.more();
		expect(feed.moreStatus).toBe('loading');
		expect(await feed.more()).toBeNull();
		slow.resolve(rankingPage(range(25, 26)));
		expect(await first).toBe(25);
		expect(calls).toBe(2);
	});

	it('shows a kept list again with no read, and pages on from it', async () => {
		const asked: number[] = [];
		const fetch = async (_format: unknown, _area: unknown, offset: number) => {
			asked.push(offset);
			return rankingPage(range(offset, offset + 25), { hasMore: offset < 75 });
		};
		const before = new RankingFeed(fetch);
		expect(before.kept).toBeNull();
		await before.load('singles');
		await before.more();

		const feed = new RankingFeed(fetch);
		// A first page still on its way is dropped.
		const pending = feed.load('singles');
		feed.restore(before.kept!);
		expect(await pending).toBe(false);
		expect(feed.status).toBe('ready');
		expect(feed.format).toBe('singles');
		expect(feed.demonstration).toBe(true);
		expect(feed.entries).toEqual(before.entries);
		expect(await feed.more()).toBe(50);
		expect(asked).toEqual([0, 25, 0, 50]);
	});
});
