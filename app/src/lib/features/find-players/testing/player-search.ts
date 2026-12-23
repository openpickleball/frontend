/**
 * For tests only. The `PlayerSearch` setup the code-reading tests share: a finder whose search and
 * lookup answer with no players, and the two messages they check.
 */
import { vi } from 'vitest';
import type { PlayerCode } from '#lib/domain/index.js';
import { PlayerSearch } from '../player-search.svelte.js';
import { looksLikeCode, type SearchResult } from '../search.js';

export const PARTIAL = 'Enter the whole OPEN Code.';

export function setup() {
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
			notFound: 'No player has that OPEN Code.'
		}
	});
	return { finder, lookup, search };
}
