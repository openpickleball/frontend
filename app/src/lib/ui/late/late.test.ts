import { afterEach, describe, expect, it, vi } from 'vitest';
import { Late } from './late.svelte.js';

afterEach(() => vi.unstubAllGlobals());

const online = (onLine: boolean) => vi.stubGlobal('navigator', { onLine });

describe('Late', () => {
	it('loads once, and keeps the component', async () => {
		const load = vi.fn(async () => ({ default: 'dialog' }));
		const late = new Late(load);
		expect(late.current).toBeNull();
		// Two asks at once share one load.
		expect(await Promise.all([late.load(), late.load()])).toEqual([true, true]);
		expect(await late.load()).toBe(true);
		expect(late.current).toBe('dialog');
		expect(load).toHaveBeenCalledOnce();
	});

	it('says when it fails, without throwing, and can try again', async () => {
		const load = vi
			.fn<() => Promise<{ default: string }>>()
			.mockRejectedValueOnce(new TypeError('Failed to fetch'))
			.mockResolvedValue({ default: 'dialog' });
		const late = new Late(load);
		expect(await late.load()).toBe(false);
		expect(late.failed).toBe(true);
		const again = late.load();
		expect(late.failed).toBe(false);
		expect(await again).toBe(true);
		expect(late.failed).toBe(false);
	});

	it('reloads the page when Try again fails with a connection, and only then', async () => {
		const reload = vi.fn();
		const late = new Late(() => Promise.reject(new TypeError('Failed to fetch')));
		online(false);
		await late.retry(reload);
		expect(reload).not.toHaveBeenCalled();
		online(true);
		await late.retry(reload);
		expect(reload).toHaveBeenCalledOnce();
	});

	it('does not reload when Try again works', async () => {
		const reload = vi.fn();
		online(true);
		await new Late(async () => ({ default: 'dialog' })).retry(reload);
		expect(reload).not.toHaveBeenCalled();
	});
});
