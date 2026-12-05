import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { RankingEntry, RankingPage } from './rankings.js';
import { RankingsView, type RankingsFetcher } from './rankings-view.svelte.js';

function entry(rank: number, random: string): RankingEntry {
	return {
		rank,
		code: buildCode('player', random) as PlayerCode,
		name: `Player ${rank}`,
		rating: 4,
		reliability: 80,
		provisional: false
	};
}

const page = (entries: RankingEntry[], more: Partial<RankingPage> = {}): RankingPage => ({
	entries,
	received: entries.length,
	hasMore: false,
	areaTooSmall: false,
	asOf: '2026-12-03',
	...more
});

const FIRST = [entry(1, '4RWN8TQ'), entry(2, '9HJD3XK')];
const SECOND = [entry(3, '7QK2H9W')];

/** A fetcher that answers when told, so a test can answer out of order. */
function deferred() {
	const waiting: { resolve: (page: RankingPage) => void; reject: (e: unknown) => void }[] = [];
	const calls: { format: string; area: unknown; offset: number; signal: AbortSignal }[] = [];
	const fetcher: RankingsFetcher = (format, area, offset, { signal }) =>
		new Promise((resolve, reject) => {
			calls.push({ format, area, offset, signal });
			waiting.push({ resolve, reject });
		});
	return { fetcher, waiting, calls };
}

describe('RankingsView', () => {
	it('shows the first page in the backend order', async () => {
		const view = new RankingsView(async () => page(FIRST, { hasMore: true }));
		expect(view.status).toBe('idle');
		const done = view.show('doubles', null);
		expect(view.status).toBe('loading');
		await done;
		expect(view.status).toBe('ready');
		expect(view.entries.map((e) => e.rank)).toEqual([1, 2]);
		expect(view.hasMore).toBe(true);
		expect(view.asOf).toBe('2026-12-03');
	});

	it('adds the next page after the entries shown, at the offset of the entries received', async () => {
		const offsets: number[] = [];
		const view = new RankingsView(async (_f, _a, offset) => {
			offsets.push(offset);
			return offset === 0 ? page(FIRST, { hasMore: true, received: 3 }) : page(SECOND);
		});
		await view.show('doubles', { region: 'Quenmarch' });
		await view.more();
		// 3 were sent on the first page, though only 2 are shown.
		expect(offsets).toEqual([0, 3]);
		expect(view.entries.map((e) => e.rank)).toEqual([1, 2, 3]);
		expect(view.hasMore).toBe(false);
	});

	it('does nothing for Show more with no more to show', async () => {
		let calls = 0;
		const view = new RankingsView(async () => {
			calls += 1;
			return page(FIRST);
		});
		await view.show('singles', null);
		await view.more();
		expect(calls).toBe(1);
	});

	it('keeps the entries when a Show more fails, and says so', async () => {
		let fail = false;
		const view = new RankingsView(async () => {
			if (fail)
				throw new AppError({
					kind: 'network',
					status: null,
					code: 'network',
					message: 'down',
					fields: {}
				});
			return page(FIRST, { hasMore: true });
		});
		await view.show('singles', null);
		fail = true;
		await view.more();
		expect(view.moreFailed).toBe(true);
		expect(view.loadingMore).toBe(false);
		expect(view.entries).toHaveLength(2);
		expect(view.status).toBe('ready');
	});

	it('reports a 429 apart from another failure', async () => {
		const view = new RankingsView(async () => {
			throw new AppError({
				kind: 'server',
				status: 429,
				code: 'throttled',
				message: 'slow',
				fields: {}
			});
		});
		await view.show('doubles', null);
		expect(view.status).toBe('throttled');
		const broken = new RankingsView(async () => {
			throw new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'down',
				fields: {}
			});
		});
		await broken.show('doubles', null);
		expect(broken.status).toBe('error');
	});

	it('keeps only the newest answer, and aborts the older request', async () => {
		const { fetcher, waiting, calls } = deferred();
		const view = new RankingsView(fetcher);
		const older = view.show('singles', null);
		const newer = view.show('doubles', null);
		expect(calls[0].signal.aborted).toBe(true);
		waiting[1].resolve(page(FIRST));
		await newer;
		waiting[0].resolve(page(SECOND));
		await older;
		expect(view.entries.map((e) => e.rank)).toEqual([1, 2]);
		expect(view.status).toBe('ready');
	});

	it('drops an answer that arrives after a cancel', async () => {
		const { fetcher, waiting } = deferred();
		const view = new RankingsView(fetcher);
		const shown = view.show('doubles', null);
		view.cancel();
		waiting[0].resolve(page(FIRST));
		await shown;
		expect(view.entries).toEqual([]);
	});

	it('shows an area with too few players as listing nobody', async () => {
		const view = new RankingsView(async () => page([], { areaTooSmall: true }));
		await view.show('doubles', { region: 'North Fen', city: 'Oxley Mead' });
		expect(view.areaTooSmall).toBe(true);
		expect(view.entries).toEqual([]);
	});
});
