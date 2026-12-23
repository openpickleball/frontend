import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DOUBLES, SINGLES, cardRating } from './player-card-testing.js';
import RatingsCard from './ratings-card.svelte';
import type { Rating } from './types.js';

// What a page puts under the rating tiles, such as Home's "Share your player card"
// (frontend#922). It shows only with a Doubles or Singles rating. The ratings are made up.

const foot = createRawSnippet<[Rating[]]>((ratings) => ({
	render: () => `<p data-testid="foot">${ratings().map(({ format }) => format)}</p>`
}));
const card = (ratings: Rating[]) => ({
	engineVersion: async () => null,
	ratings: { demonstration: true, ratings },
	foot
});

describe('RatingsCard foot', () => {
	it.each([
		['both ratings, Doubles first', [SINGLES, DOUBLES], 'doubles,singles'],
		['Singles alone', [SINGLES], 'singles'],
		['only the two main formats', [cardRating({ format: 'mixed_doubles' }), DOUBLES], 'doubles']
	])('is under the tiles, given %s', async (_, ratings, given) => {
		const screen = await render(RatingsCard, card(ratings));
		const shown = screen.getByTestId('foot');
		await expect.element(shown).toHaveTextContent(given);
		const tiles = screen.getByTestId('ratings-main').element();
		expect(
			tiles.compareDocumentPosition(shown.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it.each([
		['no rating', card([])],
		['only a rating with no tile', card([cardRating({ format: 'mixed_doubles' })])],
		['ratings that are still loading', { ...card([DOUBLES]), loading: true }],
		['ratings that failed', { ...card([DOUBLES]), failure: 'server' as const }],
		['ratings the player may not see', { ...card([DOUBLES]), ratings: null }]
	])('is not there with %s', async (_, props) => {
		const screen = await render(RatingsCard, props);
		await expect.element(screen.getByRole('heading', { name: 'Ratings' })).toBeVisible();
		expect(screen.getByTestId('foot').elements()).toHaveLength(0);
	});
});
