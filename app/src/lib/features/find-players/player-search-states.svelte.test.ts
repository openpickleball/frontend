/**
 * How the player search words and times what it shows while it waits: a 429's wait, and the
 * message that must not outlive the text it was for. Each block starts with the review finding it
 * covers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchFn, type SearchResult } from './search.js';

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

// Review finding: a 429 with `Retry-After: 0` (or a date in the past) searched again at once, so
// a server that kept answering 429 got a request loop. A wait too long for `setTimeout` also
// fired at once.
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

// Review finding: on the Players page an old message stayed up while new text waited for its
// search: after the hint, a finished whole code still said "Enter the whole OPEN code" for the
// wait, and an old "No players found" or error stayed up the same way.
const KIT = PLAYERS.find((p) => p.key === 'kit')!.code;

function setup(answer: SearchResult) {
	return new PlayerSearch({
		search: async () => answer,
		code: {
			looksLike: looksLikeCode,
			lookup: async () => ({ ok: true, items: [] }),
			partial: 'Enter the whole OPEN Code.',
			notFound: 'No player has that OPEN Code.'
		}
	});
}

describe('PlayerSearch on the Players page, while new text waits', () => {
	it('drops the hint at once when the code is finished', () => {
		const finder = setup({ ok: true, items: [] });
		finder.query(KIT.slice(0, -1));
		expect(finder.status).toBe('hint');
		finder.query(KIT);
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});

	it('drops an old "No players found" at once for new text', async () => {
		const finder = setup({ ok: true, items: [] });
		finder.query('zzqx');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('empty');
		finder.query('zzqxy');
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});

	it('drops an old error at once for new text', async () => {
		const finder = setup({ ok: false, kind: 'offline', retryAfter: null });
		finder.query('bea');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('error');
		finder.query('bea m');
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});
});
