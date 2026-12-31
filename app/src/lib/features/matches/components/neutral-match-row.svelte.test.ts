import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import type { RowMatch } from '../format.js';
import { bea, kit, oren, sampleMatch, tamsin, team } from '../testing.js';
import NeutralMatchRow from './neutral-match-row.svelte';

// Made-up players. Team B won this one 2 to 1.
const { code, format, playedOn, bestOf, games } = sampleMatch();
const ROW: RowMatch = {
	code,
	format,
	playedOn,
	bestOf,
	games: games.map(({ number, teamA, teamB }) => ({ number, teamA: teamB, teamB: teamA })),
	teamA: team('a', tamsin, oren),
	teamB: team('b', bea, kit),
	eventName: null
};

const row = page.getByTestId('feed-row');
const said = (testId: string) =>
	page
		.getByTestId(testId)
		.elements()
		.map((element) => element.textContent?.replace(/\s+/g, ' ').trim());

describe('NeutralMatchRow', () => {
	it('shows the format and date, team A first, and the points by game', async () => {
		await render(NeutralMatchRow, { match: ROW });
		await expect.element(row).toBeVisible();
		expect(said('feed-top')).toEqual(['Doubles · Sat 14 Nov']);
		expect(said('feed-names')).toEqual([
			'Tamsin Vale and Oren Quill',
			'Bea Marlowe and Kit Ashdown'
		]);
		const heard = page
			.getByTestId('feed-scores')
			.elements()
			.map((scores) => scores.querySelector(':scope > .sr-only')?.textContent);
		expect(heard).toEqual(['7, 11, 4', '11, 9, 11']);
	});

	it('names no winner, by a word or by weight, and shows no tag, rating, app or link', async () => {
		await render(NeutralMatchRow, { match: ROW });
		await expect.element(row).toBeVisible();
		for (const id of ['feed-result', 'feed-rating', 'feed-app', 'feed-event', 'match-tags']) {
			expect(page.getByTestId(id).elements()).toEqual([]);
		}
		expect(row.element().textContent).not.toMatch(/won|lost|you|confirmed|sent by|rating/i);
		expect(row.element().closest('a') ?? row.element().querySelector('a, button')).toBeNull();
		const [a, b] = page.getByTestId('feed-team').elements();
		expect(a.className).toBe(b.className);
		expect(getComputedStyle(a).fontWeight).toBe('400');
		expect(row.element().hasAttribute('data-status')).toBe(false);
	});

	it("shows the Event's name when there is one", async () => {
		await render(NeutralMatchRow, { match: { ...ROW, eventName: 'Larkspur Winter League' } });
		await expect
			.element(page.getByTestId('feed-event'))
			.toHaveTextContent('Larkspur Winter League');
	});
});
