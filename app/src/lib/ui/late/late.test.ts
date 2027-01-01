import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Late } from './late.svelte.js';

// SvelteKit's `navigating`, and the address bar. `to` is set while a navigation is under way.
const navigating = vi.hoisted(() => ({ to: null as object | null }));
vi.mock('$app/state', () => ({ navigating }));
const address = { href: '' };

beforeEach(() => {
	navigating.to = null;
	address.href = 'https://app.example/players?q=tam';
	vi.stubGlobal('location', address);
});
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

	describe('a second failure with a connection, by where the player is by then', () => {
		/** Press Try again, do `meanwhile`, then let the load fail. */
		async function failAfter(meanwhile: () => void) {
			online(true);
			const reload = vi.fn();
			const answer = Promise.withResolvers<{ default: string }>();
			const retried = new Late(() => answer.promise).retry(reload);
			meanwhile();
			answer.reject(new TypeError('Failed to fetch'));
			await retried;
			return reload;
		}

		it('reloads the page they are still on', async () => {
			expect(await failAfter(() => {})).toHaveBeenCalledOnce();
		});

		it('leaves another page alone', async () => {
			const reload = await failAfter(() => (address.href = 'https://app.example/settings'));
			expect(reload).not.toHaveBeenCalled();
		});

		it('does not bring them back while the next page opens', async () => {
			const reload = await failAfter(() => (navigating.to = {}));
			expect(reload).not.toHaveBeenCalled();
		});
	});
});
