// Review finding: a code typed with "P-" and look-alike letters but no digit, such as
// "P-ABCD-EFLS" (L for 1), was searched as a name, and part of one, such as "P-JKL", was sent as
// a name search. "P-" with no space is a code's shape even without a digit. "P Smith" is a name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const PARTIAL = 'Enter the whole OPEN code.';

/** A made-up code with a 1 and no other digit, and the same code typed with L for the 1. */
function lettersOnlyCode(): { code: string; typed: string } {
	for (const random of ['ABCDEF1', 'ABCDEG1', 'ABCDEH1', 'ABCDEJ1', 'ABCDEK1', 'ABCDEM1']) {
		const code = buildCode('player', random);
		if (!/\d/.test(code.slice(-1))) return { code, typed: code.replace('1', 'L') };
	}
	throw new Error('no letters-only code');
}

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
			partial: PARTIAL,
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

describe('PlayerSearch with "P-" and look-alike letters, no digit', () => {
	it('looks up the whole code', async () => {
		const { code, typed } = lettersOnlyCode();
		expect(/\d/.test(typed)).toBe(false);
		expect(parsePlayerCode(typed).ok).toBe(true);
		const { finder, lookup, search } = setup();
		finder.query(typed);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup.mock.calls[0][0]).toBe(code);
	});

	it('gives the domain message for a whole one that fails the check', async () => {
		const { typed } = lettersOnlyCode();
		const wrong = typed.slice(0, -1) + (typed.endsWith('Z') ? 'Y' : 'Z');
		expect(parsePlayerCode(wrong).ok).toBe(false);
		const { finder, lookup, search } = setup();
		finder.query(wrong);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That OPEN code does not look right. Check each character.');
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
	});

	it('gives the partial hint for part of one, and sends nothing', async () => {
		const { finder, lookup, search } = setup();
		finder.query('P-JKL');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe(PARTIAL);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
	});

	it('still searches "P Smith" as a name', async () => {
		const { finder, lookup, search } = setup();
		finder.query('P Smith');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).toHaveBeenCalledTimes(1);
		expect(search.mock.calls[0][0]).toBe('P Smith');
		expect(lookup).not.toHaveBeenCalled();
	});
});
