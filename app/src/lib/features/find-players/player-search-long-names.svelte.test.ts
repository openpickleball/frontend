// Review finding (round 4): a one-word name of 8 or 9 letters, using code letters plus I, L or O,
// read as a code once those became digits, so it said the code did not look right and was never
// searched. The look-alike reading without "P-" needs a digit as typed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerCode } from '#lib/domain/index.js';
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

describe('PlayerSearch with a long one-word name', () => {
	const names = [
		'Kimberly',
		'Williams',
		'Anderson',
		'Jennifer',
		'Robinson',
		'Mitchell',
		'Isabella',
		'Danielle',
		'Pemberton'
	];
	for (const name of names) {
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
