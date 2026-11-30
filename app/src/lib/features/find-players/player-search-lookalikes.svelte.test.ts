// Review finding: a whole code typed with O for 0 (or I or L for 1) is a code the domain accepts,
// but it was searched as a name, because `looksLikeCode` refuses those letters.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const KIT = PLAYERS.find((p) => p.key === 'kit')!.code;
const PARTIAL = 'Enter the whole OPEN code.';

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

describe('PlayerSearch with look-alike letters in a code', () => {
	it('has a fixture code with a 0 to test with', () => {
		expect(KIT).toContain('0');
		expect(parsePlayerCode(KIT.replace('0', 'O')).ok).toBe(true);
	});

	for (const typed of [KIT.replace('0', 'O'), KIT.replace('0', 'o').toLowerCase()]) {
		it(`looks up ${typed} as the code it stands for`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(typed);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(search).not.toHaveBeenCalled();
			expect(lookup).toHaveBeenCalledTimes(1);
			expect(lookup.mock.calls[0][0]).toBe(KIT);
		});
	}

	it('still treats a prefixed code one short as partial, with a look-alike in it', async () => {
		const { finder, lookup, search } = setup();
		finder.query(KIT.replace('0', 'O').slice(0, -1));
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe(PARTIAL);
		expect(lookup).not.toHaveBeenCalled();
		expect(search).not.toHaveBeenCalled();
	});

	it('still searches a name with an O and a digit in it as a name', async () => {
		const { finder, lookup, search } = setup();
		finder.query('Jo3');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(lookup).not.toHaveBeenCalled();
		expect(search).toHaveBeenCalledTimes(1);
	});
});
