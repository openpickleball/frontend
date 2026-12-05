// Review finding: while a new search was pending, the list filtered the old results at once and
// the status line announced that count ("4 players found"), then the real answer announced
// another. Only a settled answer may be announced.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchFn, SearchResult } from './search.js';
import PlayersSearch from './players-search.svelte';

// Made-up players. Four of the ten fit "alic".
const NAMES = [
	'Alice Penhale',
	'Alicia Wren',
	'Malick Doe',
	'Talicia Moor',
	'Alina Brook',
	'Alison Kerr',
	'Kalina Fry',
	'Natalie Ash',
	'Alix Rowe',
	'Galia Stone'
];
const RANDOM = ['2345678', '3456789', '456789A', '56789AB', '6789ABC', '789ABCD', '89ABCDE'];
const hits = NAMES.map((name, i) => ({
	code: buildCode('player', (RANDOM[i % RANDOM.length] + String(i)).slice(-7)) as PlayerCode,
	name
}));

describe('PlayersSearch announcements', () => {
	it('announces a count only once the answer for the text has come', async () => {
		let release: (result: SearchResult) => void = () => {};
		const search = vi
			.fn<SearchFn>()
			.mockResolvedValueOnce({ ok: true, items: hits })
			.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
		const screen = await render(PlayersSearch, { search });
		const box = screen.getByRole('searchbox', { name: 'Name or OPEN code' });
		const status = screen.getByRole('status');

		await box.fill('ali');
		await expect.element(status).toHaveTextContent('10 players found');

		await box.fill('alic');
		// The list may already show the four that still fit, but nothing is announced for them.
		await expect.poll(() => screen.getByRole('list').getByRole('link').elements().length).toBe(4);
		await expect.element(status).not.toHaveTextContent('4 players found');
		await expect.poll(() => search.mock.calls.length).toBe(2);
		await expect.element(status).not.toHaveTextContent('4 players found');

		release({ ok: true, items: hits.slice(0, 3) });
		await expect.element(status).toHaveTextContent('3 players found');
	});
});
