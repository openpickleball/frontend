/**
 * For tests only. Opens the Simple search page with a stand-in search and lookup, and gives the
 * parts the tests press and read. Made-up players and codes only.
 */
import { vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchFn, SearchOptions, SearchResult } from '../search.js';
import Fixture from '../simple-find-player-fixture.test.svelte';

export type LookupFn = (code: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;

export const KIT = buildCode('player', 'KQ3M7XW') as PlayerCode;
export const ROSA = buildCode('player', 'TR8N4HD') as PlayerCode;

export async function openSearch(
	answer: SearchResult | Promise<SearchResult> | (() => Promise<SearchResult>) = {
		ok: true,
		items: []
	},
	more: { query?: string; found?: SearchResult } = {}
) {
	const search = vi
		.fn<SearchFn>()
		.mockImplementation(async () => (typeof answer === 'function' ? answer() : answer));
	const lookup = vi
		.fn<LookupFn>()
		.mockImplementation(async () => more.found ?? { ok: true, items: [] });
	const searched: string[] = [];
	const screen = await render(Fixture, { search, lookup, searched, query: more.query ?? '' });
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	const press = () => page.getByRole('button', { name: 'Search', exact: true }).click();
	return { screen, search, lookup, searched, box, press };
}
