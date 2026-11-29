import { describe, expect, it, vi } from 'vitest';
import { combineSections } from './player-profile.svelte.js';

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
