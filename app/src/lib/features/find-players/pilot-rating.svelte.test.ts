/**
 * Finding a player once the pilot is open (frontend#911). The ratings in a search are other players',
 * so nothing there says "your". Made-up players only.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { PILOT_ANY, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import PlayersSearch from './players-search.svelte';
import type { SearchResult } from './search.js';
import { KIT, openSearch } from './testing/simple-find.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

afterEach(async () => {
	await cleanup();
	document.documentElement.style.fontSize = '';
	await page.viewport(1280, 800);
});

const found = (demonstration = true): SearchResult => ({
	ok: true,
	items: [
		{
			code: KIT,
			name: 'Kit Arbel',
			ratings: [{ format: 'doubles', value: 3.4, reliabilityLevel: 'building', demonstration }]
		}
	]
});

describe('finding a player with the pilot open', () => {
	const search = (demonstration: boolean) =>
		render(PlayersSearch, {
			search: async () => found(demonstration),
			lookup: async () => found(demonstration),
			query: 'kit'
		});

	it('explains the ratings over the search results', async () => {
		await search(true);
		expect(await labelSays(null)).toBe(PILOT_ANY);
	});

	it('has no label when no rating found is a demonstration', async () => {
		await search(false);
		await expect.element(page.getByText('3.40')).toBeVisible();
		expect(document.body.textContent).not.toMatch(/pilot|demonstration/i);
	});

	it('explains them in Simple view too, inside a 320px screen with 200% text', async () => {
		await page.viewport(320, 568);
		document.documentElement.style.fontSize = '200%';
		const opened = await openSearch(found());
		await opened.box.fill('kit');
		await opened.press();
		const title = page.getByText('Pilot rating', { exact: true });
		await expect.element(title).toBeVisible();
		expect(title.elements()).toHaveLength(1);
		await expect.element(page.getByText(PILOT_ANY, { exact: true })).toBeVisible();
		expect(document.body.textContent).not.toMatch(/demonstration/i);
		const root = document.documentElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
	});
});
