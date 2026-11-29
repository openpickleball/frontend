import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode, type MatchPage } from '#lib/domain/index.js';
import { PlayerMatchFeed } from './player-feed.svelte.js';
import { OREN, sampleMatch } from './testing.js';

// Made-up matches, each with its own code.
const match = (index: number): Match =>
	sampleMatch({
		code: buildCode('match', `FEED${String(index).padStart(7, '0')}`) as MatchCode,
		status: 'confirmed'
	});
const range = (from: number, to: number) =>
	Array.from({ length: to - from }, (_, index) => match(from + index));
const page = (items: Match[], count: number): MatchPage => ({ items, count });
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

describe('PlayerMatchFeed', () => {
	it('loads the first page with the code as given', async () => {
		const asked: [string, number][] = [];
		const feed = new PlayerMatchFeed(async (code, offset) => {
			asked.push([code, offset]);
			return page(range(0, 20), 26);
		});
		expect(feed.status).toBe('idle');
		await feed.load(OREN.toLowerCase());
		expect(asked).toEqual([[OREN.toLowerCase(), 0]]);
		expect(feed.status).toBe('ready');
		expect(feed.items).toHaveLength(20);
		expect(feed.count).toBe(26);
		expect(feed.hasMore).toBe(true);
	});

	it('is hidden on a 404, with nothing listed', async () => {
		const feed = new PlayerMatchFeed(async () => null);
		await feed.load(OREN);
		expect(feed.status).toBe('hidden');
		expect(feed.items).toEqual([]);
		expect(feed.hasMore).toBe(false);
	});

	it('keeps why the first page failed, never rejects, and tries again', async () => {
		let fail = true;
		const feed = new PlayerMatchFeed(async () => {
			if (fail) throw failure('network');
			return page([], 0);
		});
		await expect(feed.load(OREN)).resolves.toBe(true);
		expect(feed.status).toBe('error');
		expect(feed.errorKind).toBe('network');
		fail = false;
		expect(await feed.retry()).toBe(true);
		expect(feed.status).toBe('ready');
		expect(feed.errorKind).toBeNull();
		expect(feed.count).toBe(0);
	});

	it('counts an error that is not an AppError as ours', async () => {
		const feed = new PlayerMatchFeed(async () => {
			throw new TypeError('bad json');
		});
		await feed.load(OREN);
		expect(feed.errorKind).toBe('server');
	});

	it('adds the next page below and says where the new rows start', async () => {
		const asked: number[] = [];
		const feed = new PlayerMatchFeed(async (_code, offset) => {
			asked.push(offset);
			return offset === 0 ? page(range(0, 20), 26) : page(range(20, 26), 26);
		});
		await feed.load(OREN);
		expect(await feed.more()).toBe(20);
		expect(asked).toEqual([0, 20]);
		expect(feed.items).toHaveLength(26);
		expect(feed.hasMore).toBe(false);
		expect(await feed.more()).toBeNull();
		expect(asked).toEqual([0, 20]);
	});

	it('drops a match the next page repeats, and reads on from the backend offset', async () => {
		const asked: number[] = [];
		const feed = new PlayerMatchFeed(async (_code, offset) => {
			asked.push(offset);
			if (offset === 0) return page(range(0, 20), 45);
			if (offset === 20) return page(range(19, 39), 45);
			return page(range(39, 45), 45);
		});
		await feed.load(OREN);
		expect(await feed.more()).toBe(20);
		expect(feed.items).toHaveLength(39);
		expect(new Set(feed.items.map((m) => m.code)).size).toBe(39);
		await feed.more();
		expect(asked).toEqual([0, 20, 40]);
		expect(feed.items).toHaveLength(45);
	});

	it('stops offering more when a later page comes back empty', async () => {
		const feed = new PlayerMatchFeed(async (_code, offset) =>
			offset === 0 ? page(range(0, 20), 26) : page([], 20)
		);
		await feed.load(OREN);
		expect(await feed.more()).toBeNull();
		expect(feed.items).toHaveLength(20);
		expect(feed.hasMore).toBe(false);
	});

	it('keeps the rows when Show more fails, then tries the same page again', async () => {
		const asked: number[] = [];
		let fail = true;
		const feed = new PlayerMatchFeed(async (_code, offset) => {
			asked.push(offset);
			if (offset === 0) return page(range(0, 20), 26);
			if (fail) throw failure('throttled');
			return page(range(20, 26), 26);
		});
		await feed.load(OREN);
		expect(await feed.more()).toBeNull();
		expect(feed.moreStatus).toBe('error');
		expect(feed.moreErrorKind).toBe('throttled');
		expect(feed.status).toBe('ready');
		expect(feed.items).toHaveLength(20);
		fail = false;
		expect(await feed.more()).toBe(20);
		expect(feed.moreStatus).toBe('idle');
		expect(feed.moreErrorKind).toBeNull();
		expect(asked).toEqual([0, 20, 20]);
	});

	it('treats a 404 on Show more as its failure, keeping the rows', async () => {
		const feed = new PlayerMatchFeed(async (_code, offset) =>
			offset === 0 ? page(range(0, 20), 26) : null
		);
		await feed.load(OREN);
		expect(await feed.more()).toBeNull();
		expect(feed.status).toBe('ready');
		expect(feed.items).toHaveLength(20);
		expect(feed.moreStatus).toBe('error');
	});

	it('asks for one more page at a time', async () => {
		const next = deferred<MatchPage>();
		let calls = 0;
		const feed = new PlayerMatchFeed(async (_code, offset) => {
			calls++;
			return offset === 0 ? page(range(0, 20), 26) : next.promise;
		});
		await feed.load(OREN);
		const first = feed.more();
		expect(feed.moreStatus).toBe('loading');
		expect(await feed.more()).toBeNull();
		next.resolve(page(range(20, 26), 26));
		expect(await first).toBe(20);
		expect(calls).toBe(2);
	});

	it('drops a first page that lands after a newer load', async () => {
		const slow = deferred<MatchPage>();
		const feed = new PlayerMatchFeed(async (code) =>
			code === 'first' ? slow.promise : page(range(0, 2), 2)
		);
		const first = feed.load('first');
		await feed.load('second');
		slow.resolve(page(range(10, 30), 99));
		expect(await first).toBe(false);
		expect(feed.count).toBe(2);
		expect(feed.items).toHaveLength(2);
	});

	it('drops a Show more page that lands after a newer load or cancel', async () => {
		const slow = deferred<MatchPage>();
		const feed = new PlayerMatchFeed(async (_code, offset) =>
			offset === 0 ? page(range(0, 20), 26) : slow.promise
		);
		await feed.load(OREN);
		const more = feed.more();
		feed.cancel();
		slow.resolve(page(range(20, 26), 26));
		expect(await more).toBeNull();
		expect(feed.items).toHaveLength(20);
	});

	it('drops a failure that lands after cancel', async () => {
		const slow = deferred<MatchPage>();
		const feed = new PlayerMatchFeed(() => slow.promise);
		const load = feed.load(OREN);
		feed.cancel();
		slow.reject(failure());
		expect(await load).toBe(false);
		expect(feed.status).toBe('loading');
		expect(feed.errorKind).toBeNull();
	});
});
