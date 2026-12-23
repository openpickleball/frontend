/**
 * An answer that found nobody is never shown for the next text, and text that reads like a code
 * with no digit in it is not taken for a name nobody has (frontend#899).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchFn } from './search.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const nobody = () => vi.fn<SearchFn>(async () => ({ ok: true, items: [] }));

/** The record form's search, which looks up no code. */
async function searched(text: string, search = nobody()) {
	const finder = new PlayerSearch({ search, skip: looksLikeCode });
	finder.query(text);
	await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
	return { finder, search };
}

describe('new text after a name nobody has', () => {
	it('is searching at once, before its search is sent', async () => {
		const { finder, search } = await searched('zzqx');
		expect(finder.status).toBe('empty');
		for (const text of ['Bea', 'Bea M', 'Bea Marlowe']) {
			finder.query(text);
			expect([finder.status, finder.message, finder.pending]).toEqual(['loading', '', true]);
		}
		expect(search).toHaveBeenCalledTimes(1);
	});

	it.each([
		['too short', 'Be'],
		['a code', '7K3M']
	])('is not searching when it is %s', async (_, text) => {
		const { finder } = await searched('zzqx');
		finder.query(text);
		expect([finder.status, finder.message, finder.pending]).toEqual(['idle', '', false]);
	});
});

describe('a code with no digit', () => {
	it.each(['P-ABCD EFGH', 'P-ABCD EF', 'p-abcd efgh', 'P-OLIB EFGH'])(
		'"%s" is not a name nobody has',
		async (text) => {
			const { finder, search } = await searched(text);
			expect(search).toHaveBeenCalledTimes(1);
			expect(finder.status).toBe('empty');
			expect(finder.nameNotFound).toBe(false);
		}
	);

	// The last two are the known limit: they can't be told from "Mary-Kate" and "P Jane Dean".
	it.each([
		'P-J Harvey',
		'P Smith',
		'P-Smithson Vale',
		'Mary-Kate',
		'P Jane Dean',
		'ABCD-EFGH',
		'P ABCD EFGH'
	])('"%s" still reads like a name', async (text) => {
		const { finder } = await searched(text);
		expect(finder.nameNotFound).toBe(true);
	});
});
