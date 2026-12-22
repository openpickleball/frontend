import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ActivityView } from './activity-view.svelte.js';
import type { Activity } from './types.js';

// Made-up codes and days.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';

const played = (matches: number): Activity => ({
	start: '2025-12-12',
	end: '2026-12-12',
	days: [{ date: '2026-11-08', matches }]
});

/** A fetch whose calls the test settles by hand, in any order. */
function held() {
	const calls: { resolve: (value: Activity) => void; reject: (error: unknown) => void }[] = [];
	const fetch = () =>
		new Promise<Activity>((resolve, reject) => {
			calls.push({ resolve, reject });
		});
	return { calls, fetch };
}

describe('ActivityView', () => {
	it('is idle until it is loaded, then loading, then ready', async () => {
		const { calls, fetch } = held();
		const view = new ActivityView(fetch);
		expect(view.status).toBe('idle');
		const loading = view.load(PLAYER_A);
		expect(view.status).toBe('loading');
		calls[0].resolve(played(2));
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.activity).toEqual(played(2));
	});

	it('asks for nothing without a player, and clears what it had', async () => {
		const { calls, fetch } = held();
		const view = new ActivityView(fetch);
		const loading = view.load(PLAYER_A);
		calls[0].resolve(played(2));
		await loading;
		await view.load(null);
		expect(view.status).toBe('idle');
		expect(view.activity).toBeNull();
		await expect(view.retry()).resolves.toBe(false);
		expect(calls).toHaveLength(1);
	});

	it.each([
		[new AppError({ kind: 'network', status: 0, code: 'x', message: 'x', fields: {} }), 'network'],
		[new Error('bad json'), 'server']
	])('keeps why it failed: %s', async (error, kind) => {
		const view = new ActivityView(async () => {
			throw error;
		});
		await expect(view.load(PLAYER_A)).resolves.toBe(true);
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe(kind);
	});

	it('drops a late answer and a late failure for another account', async () => {
		const { calls, fetch } = held();
		const view = new ActivityView(fetch);
		const first = view.load(PLAYER_A);
		const second = view.load(PLAYER_A);
		const last = view.load(PLAYER_B);
		calls[2].resolve(played(3));
		await last;
		calls[0].resolve(played(1));
		calls[1].reject(new Error('late'));
		await expect(first).resolves.toBe(false);
		await expect(second).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.activity).toEqual(played(3));
	});

	it('drops an answer that lands after cancel()', async () => {
		const { calls, fetch } = held();
		const view = new ActivityView(fetch);
		const loading = view.load(PLAYER_A);
		view.cancel();
		calls[0].resolve(played(1));
		await expect(loading).resolves.toBe(false);
		expect(view.activity).toBeNull();
	});

	it('loads again on retry()', async () => {
		const { calls, fetch } = held();
		const view = new ActivityView(fetch);
		const loading = view.load(PLAYER_A);
		calls[0].reject(new Error('down'));
		await loading;
		const again = view.retry();
		expect(view.status).toBe('loading');
		calls[1].resolve(played(1));
		await expect(again).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.errorKind).toBeNull();
	});
});
