// Review finding: after the look-alike fix, a name with a digit and 8 or 9 letters and digits,
// such as "Bill 2024", read as a code once I and L became 1, so it got a code message and was
// never searched. Text that is a code only through the look-alike letters is looked up when the
// domain accepts it, and is otherwise a name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

function setup() {
	const lookup = vi
		.fn<(code: PlayerCode) => Promise<SearchResult>>()
		.mockResolvedValue({ ok: true, items: [] });
	const search = vi
		.fn<(text: string) => Promise<SearchResult>>()
		.mockResolvedValue({ ok: true, items: [] });
	const finder = new PlayerSearch({
		search,
		code: {
			looksLike: looksLikeCode,
			lookup,
			partial: 'Enter the whole OPEN code.',
			notFound: 'No player has that OPEN code.'
		}
	});
	return { finder, lookup, search };
}

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('PlayerSearch with a name that has a digit', () => {
	for (const name of ['Bill 2024', 'Kelli 2nd', 'Lola 12345']) {
		it(`searches "${name}" as a name`, async () => {
			expect(looksLikeCode(name)).toBe(false);
			expect(parsePlayerCode(name).ok).toBe(false);
			const { finder, lookup, search } = setup();
			finder.query(name);
			expect(finder.status).not.toBe('hint');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).toHaveBeenCalledTimes(1);
			expect(search.mock.calls[0][0]).toBe(name);
			expect(lookup).not.toHaveBeenCalled();
			expect(finder.status).toBe('empty');
		});
	}
});
