/** The label over the rankings once the pilot is open (frontend#911). Made-up players. */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { PILOT_ANY, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import { RankingFeed } from './ranking-feed.svelte.js';
import RankingsPage from './rankings-page.svelte';
import { rankingEntry, rankingPage } from './testing.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

const show = (demonstration: boolean) =>
	render(RankingsPage, {
		feed: new RankingFeed(async () =>
			rankingPage([{ ...rankingEntry(1), demonstration }], { demonstration })
		),
		format: 'doubles',
		area: 'everywhere',
		readPlace: async () => ({ region: '', city: '' })
	});

it('explains the ratings in the rankings, with no "your"', async () => {
	await show(true);
	expect(await labelSays(null)).toBe(PILOT_ANY);
});

it('has no label when the backend says the figures are no demonstration', async () => {
	await show(false);
	await expect.element(page.getByRole('list', { name: /rankings/ })).toBeVisible();
	expect(document.body.textContent).not.toMatch(/pilot|demonstration/i);
});
