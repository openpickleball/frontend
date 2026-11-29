import { describe, expect, it, vi } from 'vitest';
import { combineSections, viewerCode } from './player-profile.svelte.js';

describe('combineSections', () => {
	it('loads every section with the code and settles once all have', async () => {
		let releaseFeed!: () => void;
		const feed = {
			load: vi.fn(() => new Promise<void>((done) => (releaseFeed = done))),
			cancel: vi.fn()
		};
		const series = { load: vi.fn(async () => true), cancel: vi.fn() };
		const both = combineSections(feed, series);
		let settled = false;
		const load = both.load('P-9HJD-3XKB').then(() => (settled = true));
		expect(feed.load).toHaveBeenCalledWith('P-9HJD-3XKB');
		expect(series.load).toHaveBeenCalledWith('P-9HJD-3XKB');
		await Promise.resolve();
		expect(settled).toBe(false);
		releaseFeed();
		await load;
		expect(settled).toBe(true);
	});

	it('cancels every section', () => {
		const a = { load: vi.fn(async () => {}), cancel: vi.fn() };
		const b = { load: vi.fn(async () => {}), cancel: vi.fn() };
		combineSections(a, b).cancel();
		expect(a.cancel).toHaveBeenCalledOnce();
		expect(b.cancel).toHaveBeenCalledOnce();
	});
});

describe('viewerCode', () => {
	it('uses the code already known, without asking', async () => {
		const read = vi.fn();
		expect(await viewerCode('P-4RWN-8TQ3', read)).toBe('P-4RWN-8TQ3');
		expect(read).not.toHaveBeenCalled();
	});

	it('reads your player when the code is not known yet', async () => {
		const read = vi.fn(async () => ({ code: 'P-4RWN-8TQ3', displayName: 'Tamsin Vale' }));
		expect(await viewerCode(null, read as never)).toBe('P-4RWN-8TQ3');
		expect(read).toHaveBeenCalledOnce();
	});

	it('is null for an account with no player, and when the read fails', async () => {
		expect(await viewerCode(null, async () => 'none')).toBeNull();
		expect(
			await viewerCode(null, async () => {
				throw new Error('offline');
			})
		).toBeNull();
	});
});
