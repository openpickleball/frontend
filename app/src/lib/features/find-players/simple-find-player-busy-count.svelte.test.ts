/**
 * Find a player in Simple view (frontend#762): no count while a search runs. The old results that
 * still fit the new text may stay, but they are not an answer. Review round 1, finding B: "kit"
 * then "kit v" showed "1 player found" before the backend answered. Made-up players only.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { SearchResult } from './search.js';
import { KIT, ROSA, openSearch } from './testing/simple-find.js';

const TWO: SearchResult = {
	ok: true,
	items: [
		{ code: KIT, name: 'Kit Vane' },
		{ code: ROSA, name: 'Kit Arbel' }
	]
};

describe('a Simple search under way', () => {
	it('shows no count until the answer, then moves focus to it', async () => {
		let calls = 0;
		let answer: (result: SearchResult) => void = () => {};
		const { box, press } = await openSearch(() => {
			calls += 1;
			return calls === 1
				? Promise.resolve(TWO)
				: new Promise<SearchResult>((done) => (answer = done));
		});
		await box.fill('kit');
		await press();
		await expect
			.element(page.getByRole('heading', { level: 2, name: '2 players found' }))
			.toBeVisible();
		await box.fill('kit v');
		await press();
		await expect.element(page.getByRole('status')).toHaveTextContent('Searching…');
		expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(0);
		answer({ ok: true, items: [{ code: KIT, name: 'Kit Vane' }] });
		await expect
			.element(page.getByRole('heading', { level: 2, name: '1 player found' }))
			.toHaveFocus();
	});
});
