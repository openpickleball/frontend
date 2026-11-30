// Review finding: a code typed with its "P-" up to the second-last character (8 characters
// without the hyphens) was read as a whole code without its prefix. It then said the code did not
// look right, or, about 1 time in 32, looked up a different player. And a whole code with the
// wrong prefix was told to enter the whole code.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const PARTIAL = 'Enter the whole OPEN code.';

function setup() {
	const lookup = vi.fn(async (): Promise<SearchResult> => ({ ok: true, items: [] }));
	const search = vi.fn(async (): Promise<SearchResult> => ({ ok: true, items: [] }));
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

describe('PlayerSearch with a prefixed code one character short', () => {
	for (const player of PLAYERS) {
		for (const short of [player.code.slice(0, -1), player.code.slice(0, -1).replaceAll('-', ' ')]) {
			it(`asks for the whole code for ${short}, and sends nothing`, async () => {
				const { finder, lookup, search } = setup();
				finder.query(short);
				await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
				expect(finder.status).toBe('hint');
				expect(finder.message).toBe(PARTIAL);
				expect(lookup).not.toHaveBeenCalled();
				expect(search).not.toHaveBeenCalled();
			});
		}
	}
});

describe('PlayerSearch with a whole code of the wrong kind', () => {
	it('says it is not the right kind of OPEN code', async () => {
		const { finder, lookup } = setup();
		const bea = PLAYERS.find((p) => p.key === 'bea')!.code;
		finder.query(`M${bea.slice(1)}`);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe('That is not the right kind of OPEN code.');
		expect(lookup).not.toHaveBeenCalled();
	});
});
