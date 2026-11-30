// Review finding: a code typed without hyphens and one character short, such as "p7k3mqx9", is
// 8 characters starting with P, so it was read as a whole code without its prefix. When that
// fails the check, the player is still typing: it gets the partial hint, not "does not look
// right". When it passes, it is a real code in a form the backend takes, so it is looked up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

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

describe('PlayerSearch with a hyphenless code one character short', () => {
	const shorts = PLAYERS.map((p) => p.code.replaceAll('-', '').toLowerCase().slice(0, -1));

	it('has at least one that fails the check', () => {
		expect(shorts.some((short) => !parsePlayerCode(short).ok)).toBe(true);
	});

	for (const short of shorts) {
		it(`reads ${short} as part of a code, or as the code it is`, async () => {
			const { finder, lookup, search } = setup();
			finder.query(short);
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
			expect(search).not.toHaveBeenCalled();
			const parsed = parsePlayerCode(short);
			if (parsed.ok) {
				expect(lookup).toHaveBeenCalledTimes(1);
				expect(lookup.mock.calls[0][0]).toBe(parsed.value);
			} else {
				expect(finder.status).toBe('hint');
				expect(finder.message).toBe(PARTIAL);
				expect(lookup).not.toHaveBeenCalled();
			}
		});
	}
});
