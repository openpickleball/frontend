// Review finding: a 429 with `Retry-After: 0` (or a date in the past) searched again at once, so
// a server that kept answering 429 got a request loop. A wait too long for `setTimeout` also
// fired at once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import type { SearchFn } from './search.js';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('PlayerSearch after a 429 with an odd wait', () => {
	it('waits a minute when the server says to wait 0 seconds', async () => {
		const search = vi.fn<SearchFn>().mockResolvedValue({
			ok: false,
			kind: 'throttled',
			retryAfter: 0
		});
		const finder = new PlayerSearch({ search });
		finder.query('bea');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.message).toBe('Too many searches. Try again in a minute.');
		await vi.advanceTimersByTimeAsync(59_000);
		expect(search).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1_000 + SEARCH_DELAY);
		expect(search).toHaveBeenCalledTimes(2);
	});

	it('does not search again at once for a wait too long for a timer', async () => {
		const search = vi.fn<SearchFn>().mockResolvedValue({
			ok: false,
			kind: 'throttled',
			retryAfter: 3_000_000_000
		});
		const finder = new PlayerSearch({ search });
		finder.query('bea');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('throttled');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(search).toHaveBeenCalledTimes(1);
		// The longest wait a timer can hold, in whole seconds, and the words say that wait.
		expect(finder.message).toBe('Too many searches. Try again in 597 hours.');
	});
});
