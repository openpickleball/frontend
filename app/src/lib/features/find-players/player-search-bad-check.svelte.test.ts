// Found in the live drive: a code of the right length with a wrong check character (a typo)
// was told to "enter the whole OPEN code", which it already is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALPHABET } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const BEA = PLAYERS.find((p) => p.key === 'bea')!.code;
/** Bea's code with its check character changed, as a typo would. */
const TYPO = BEA.slice(0, -1) + ALPHABET[(ALPHABET.indexOf(BEA.slice(-1)) + 1) % ALPHABET.length];

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('PlayerSearch with a mistyped whole code', () => {
	it('says the code does not look right, not to enter the whole code, and sends nothing', async () => {
		const lookup = vi.fn(async (): Promise<SearchResult> => ({ ok: true, items: [] }));
		const search = vi.fn(async (): Promise<SearchResult> => ({ ok: true, items: [] }));
		const finder = new PlayerSearch({
			search,
			code: {
				looksLike: looksLikeCode,
				lookup,
				partial: 'Enter the whole OPEN code.',
				notFound: 'No player has that OPEN code.'
			}
		});
		expect(looksLikeCode(TYPO)).toBe(true);
		finder.query(TYPO);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That OPEN code does not look right. Check each character.');
		expect(lookup).not.toHaveBeenCalled();
		expect(search).not.toHaveBeenCalled();
	});
});
