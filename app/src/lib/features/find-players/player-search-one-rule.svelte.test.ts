// Review finding (round 3): the code rules still disagreed with each other. "Bert 2024" said the
// code did not look right while "Bill 2024" was searched, "Ann 7" and "Tex 2" got the partial
// hint and sent nothing, "Bill 2028" passed the check and was looked up as a code, and
// "PT6BZONQX" (O for 0) was searched as a name while "PT6BZ0NQX" got the domain's message.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerCode } from '#lib/domain/index.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const BAD_CHECK = 'That OPEN code does not look right. Check each character.';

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

describe('PlayerSearch reads text with a space as a name unless it starts with "P "', () => {
	for (const name of ['Bert 2024', 'Ann 7', 'Tex 2', 'Bill 2028']) {
		it(`searches "${name}" as a name`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(name);
			expect(finder.status).not.toBe('hint');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).toHaveBeenCalledTimes(1);
			expect(search.mock.calls[0][0]).toBe(name);
			expect(lookup).not.toHaveBeenCalled();
		});
	}
});

describe('PlayerSearch reads a whole code with O for 0 like the same code with 0', () => {
	for (const text of ['PT6BZONQX', 'PT6BZ0NQX']) {
		it(`says ${text} does not look right, and sends nothing`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(text);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
			expect(finder.status).toBe('hint');
			expect(finder.message).toBe(BAD_CHECK);
			expect(search).not.toHaveBeenCalled();
			expect(lookup).not.toHaveBeenCalled();
		});
	}
});
