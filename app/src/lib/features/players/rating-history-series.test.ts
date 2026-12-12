import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { RatingHistorySeries, type SeriesFetcher } from './rating-history-series.svelte.js';
import type { RatingChange, RatingHistoryPage } from './types.js';

const CODE_A = buildCode('player', '4RWN8TQ');
const CODE_B = buildCode('player', '9HJD3XK');

function change(index: number): RatingChange {
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3 + index / 1000,
		reliability: 50,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-15T09:00:00Z',
		match: null,
		delta: 0.01
	};
}

/** A made-up history of `count` changes, served `limit` at a time like the backend. */
function history(count: number, asked: [string, number, number][] = []): SeriesFetcher {
	return async (code, offset, limit) => {
		asked.push([code, offset, limit]);
		const items = Array.from({ length: Math.max(0, Math.min(limit, count - offset)) }, (_, i) =>
			change(offset + i)
		);
		return { items, count } satisfies RatingHistoryPage;
	};
}

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((yes) => {
		resolve = yes;
	});
	return { promise, resolve };
}

describe('RatingHistorySeries', () => {
	it('reads pages of 100 until it has every change', async () => {
		const asked: [string, number, number][] = [];
		const series = new RatingHistorySeries(history(230, asked));
		expect(series.status).toBe('idle');
		await expect(series.load(CODE_A)).resolves.toBe(true);
		expect(asked).toEqual([
			[CODE_A, 0, 100],
			[CODE_A, 100, 100],
			[CODE_A, 200, 100]
		]);
		expect(series.status).toBe('ready');
		expect(series.items).toHaveLength(230);
		expect(series.items[229].value).toBe(change(229).value);
		expect(series.count).toBe(230);
		expect(series.truncated).toBe(false);
	});

	it('reads one page for a short history, and none past an empty one', async () => {
		const asked: [string, number, number][] = [];
		const series = new RatingHistorySeries(history(0, asked));
		await series.load(CODE_A);
		expect(asked).toHaveLength(1);
		expect(series.status).toBe('ready');
		expect(series.items).toEqual([]);
		expect(series.count).toBe(0);
	});

	it('stops at 5 pages and says there are more', async () => {
		const asked: [string, number, number][] = [];
		const series = new RatingHistorySeries(history(640, asked));
		await series.load(CODE_A);
		expect(asked).toHaveLength(5);
		expect(series.items).toHaveLength(500);
		expect(series.count).toBe(640);
		expect(series.truncated).toBe(true);
	});

	it('is not cut short at exactly 500', async () => {
		const series = new RatingHistorySeries(history(500));
		await series.load(CODE_A);
		expect(series.items).toHaveLength(500);
		expect(series.truncated).toBe(false);
	});

	it('stops when a page comes back empty, as when the history got shorter', async () => {
		const asked: [string, number, number][] = [];
		const series = new RatingHistorySeries(async (code, offset, limit) => {
			asked.push([code, offset, limit]);
			return offset === 0
				? { items: Array.from({ length: 100 }, (_, i) => change(i)), count: 300 }
				: { items: [], count: 300 };
		});
		await series.load(CODE_A);
		expect(asked).toHaveLength(2);
		expect(series.status).toBe('ready');
		expect(series.items).toHaveLength(100);
		expect(series.truncated).toBe(false);
	});

	it('is hidden on a 404 on the first page, with nothing kept', async () => {
		const series = new RatingHistorySeries(async () => null);
		await expect(series.load(CODE_A)).resolves.toBe(true);
		expect(series.status).toBe('hidden');
		expect(series.items).toEqual([]);
	});

	it('keeps why it failed, never rejects, and tries again', async () => {
		let fail = true;
		const series = new RatingHistorySeries(async (code, offset, limit) => {
			if (fail) throw failure('network');
			return history(3)(code, offset, limit);
		});
		await expect(series.load(CODE_A)).resolves.toBe(true);
		expect(series.status).toBe('error');
		expect(series.errorKind).toBe('network');
		fail = false;
		await expect(series.retry()).resolves.toBe(true);
		expect(series.status).toBe('ready');
		expect(series.errorKind).toBeNull();
		expect(series.items).toHaveLength(3);
	});

	it('fails as a whole when a later page fails, keeping nothing half read', async () => {
		const series = new RatingHistorySeries(async (code, offset, limit) => {
			if (offset > 0) throw failure('throttled');
			return history(150)(code, offset, limit);
		});
		await series.load(CODE_A);
		expect(series.status).toBe('error');
		expect(series.errorKind).toBe('throttled');
		expect(series.items).toEqual([]);
	});

	it('treats anything that is not an AppError as on our side', async () => {
		const series = new RatingHistorySeries(async () => {
			throw new TypeError('bad body');
		});
		await series.load(CODE_A);
		expect(series.errorKind).toBe('server');
	});

	it('drops a late answer for an earlier code', async () => {
		const slow = deferred<RatingHistoryPage | null>();
		const series = new RatingHistorySeries(async (code, offset, limit) =>
			code === CODE_A ? slow.promise : history(2)(code, offset, limit)
		);
		const first = series.load(CODE_A);
		await series.load(CODE_B);
		slow.resolve({ items: [change(9)], count: 1 });
		await expect(first).resolves.toBe(false);
		expect(series.status).toBe('ready');
		expect(series.items).toHaveLength(2);
	});

	it('drops an answer that lands after cancel', async () => {
		const slow = deferred<RatingHistoryPage | null>();
		const series = new RatingHistorySeries(() => slow.promise);
		const load = series.load(CODE_A);
		series.cancel();
		slow.resolve({ items: [change(1)], count: 1 });
		await expect(load).resolves.toBe(false);
		expect(series.items).toEqual([]);
		expect(series.status).toBe('loading');
	});

	it('clears to idle for no code, and has nothing to retry before a load', async () => {
		const series = new RatingHistorySeries(history(2));
		await expect(series.retry()).resolves.toBe(false);
		await series.load(CODE_A);
		await series.load(null);
		expect(series.status).toBe('idle');
		expect(series.items).toEqual([]);
	});
});
