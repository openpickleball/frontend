import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingsCard from './ratings-card.svelte';
import { RATING_TERMS } from './ratings.js';
import type { PlayerRatings, Rating } from './types.js';

// A tile says two things: the rating, and how much to trust it. What else the backend sent about
// a rating is in the section's info popover (frontend#562). Made-up numbers.

function rating(more: Partial<Rating>): Rating {
	return {
		format: 'doubles',
		value: 3.51,
		reliability: 80,
		reliabilityLevel: 'reliable',
		importedReliability: null,
		established: true,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-03',
		...more
	};
}

const sent = (...ratings: Rating[]): PlayerRatings => ({ demonstration: true, ratings });

const BOTH = sent(
	rating({ importedReliability: 30 }),
	rating({
		format: 'singles',
		value: 3.05,
		reliabilityLevel: 'building',
		lastPlayed: '2026-11-02'
	})
);

/** No engine version, so no link: the texts here are the terms alone. */
const noVersion = async () => null;

/** The reliability terms, which come first in the popover. */
const RELIABILITY: [string, string][] = [
	['Reliability', RATING_TERMS.reliability.text],
	['What raises reliability', RATING_TERMS.raises.text],
	['What lowers reliability', RATING_TERMS.lowers.text],
	['What reliability is not', RATING_TERMS.isNot.text]
];

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const tiles = () => page.getByTestId('ratings').getByRole('listitem').elements();

/** Opens the info popover and gives each term with its text. */
async function info(): Promise<[string, string][]> {
	await page.getByRole('button', { name: 'About these ratings' }).click();
	const popover = page.getByRole('dialog', { name: 'About these ratings' });
	await expect.element(popover).toBeVisible();
	return [...popover.element().querySelectorAll('dt')].map((term) => [
		text(term),
		text(term.nextElementSibling!)
	]);
}

describe('a rating tile', () => {
	it('holds the format, the rating and the reliability mark, and nothing else', async () => {
		await render(RatingsCard, { engineVersion: noVersion, ratings: BOTH });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		expect(tiles().map(text)).toEqual(['Doubles 3.51 Reliable', 'Singles 3.05 Building']);
	});

	it('puts the mark on the same line as the rating where it fits', async () => {
		await page.viewport(1280, 720);
		await render(RatingsCard, { engineVersion: noVersion, ratings: BOTH });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		for (const [index, value] of ['3.51', '3.05'].entries()) {
			const tile = page.getByTestId('ratings').getByRole('listitem').nth(index);
			const number = tile.getByText(value, { exact: true }).element().getBoundingClientRect();
			const mark = tile.getByRole('img').element().getBoundingClientRect();
			expect(mark.left).toBeGreaterThanOrEqual(number.right);
			expect(mark.top).toBeLessThan(number.bottom);
			expect(mark.bottom).toBeGreaterThan(number.top);
		}
	});

	it('cuts nothing at 320px', async () => {
		await page.viewport(320, 700);
		await render(RatingsCard, { engineVersion: noVersion, ratings: BOTH });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		for (const tile of tiles()) {
			const box = tile.getBoundingClientRect();
			const mark = tile.querySelector('[role="img"]')!.getBoundingClientRect();
			expect(box.right).toBeLessThanOrEqual(320);
			expect(mark.right).toBeLessThanOrEqual(box.right);
			expect(tile.scrollWidth).toBeLessThanOrEqual(tile.clientWidth);
		}
	});
});

describe('the info popover of the ratings', () => {
	it('says when each format was last played, and the reliability from an external rating', async () => {
		await render(RatingsCard, { engineVersion: noVersion, ratings: BOTH });
		expect(await info()).toEqual([
			...RELIABILITY,
			['Reliability from an external rating', RATING_TERMS.imported.text],
			[
				'Doubles',
				'31 matches. Last played 3 Nov 2026. Reliability from an external rating: 30 out of 100.'
			],
			['Singles', '31 matches. Last played 2 Nov 2026.']
		]);
	});

	it('leaves a format out when the backend sent neither for it', async () => {
		await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: sent(
				rating({ matchesPlayed: null, lastPlayed: null }),
				rating({ format: 'singles', lastPlayed: null, importedReliability: 45 })
			)
		});
		expect(await info()).toEqual([
			...RELIABILITY,
			['Reliability from an external rating', RATING_TERMS.imported.text],
			['Singles', '31 matches. Reliability from an external rating: 45 out of 100.']
		]);
	});

	it('only explains reliability when the backend sent neither for any format', async () => {
		await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: sent(rating({ matchesPlayed: null, lastPlayed: null }))
		});
		expect(await info()).toEqual(RELIABILITY);
	});

	it('says nothing about a format that has no tile', async () => {
		await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: sent(rating({}), rating({ format: 'mixed_doubles', importedReliability: 30 }))
		});
		expect(await info()).toEqual([
			...RELIABILITY,
			['Doubles', '31 matches. Last played 3 Nov 2026.']
		]);
	});
});
