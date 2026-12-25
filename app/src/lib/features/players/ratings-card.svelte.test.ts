import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import RatingsCard from './ratings-card.svelte';
import { RATING_TERMS } from './ratings.js';
import { ratingWithPath } from './reliability-path-testing.js';
import type { PlayerRatings, Rating } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

function rating(more: Partial<Rating>): Rating {
	return {
		format: 'singles',
		value: 3.05,
		reliability: 72,
		reliabilityLevel: 'reliable',
		established: true,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-02',
		percentile: null,
		...more
	};
}

const RATINGS: PlayerRatings = {
	demonstration: true,
	ratings: [
		rating({
			format: 'doubles',
			value: 3.42,
			reliability: 40.4,
			reliabilityLevel: 'building'
		}),
		rating({
			format: 'singles',
			value: 3.31,
			reliability: 65,
			reliabilityLevel: 'new',
			established: false
		})
	]
};

describe('RatingsCard', () => {
	it('shows every format in a tile of the same size', async () => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: RATINGS });
		const tiles = screen.getByTestId('ratings-main').getByRole('listitem');
		expect(tiles.elements()).toHaveLength(2);
		// No tile is singled out: each has the same classes, name, number and reliability.
		const [first, second] = tiles.elements();
		expect(first.className).toBe(second.className);
		expect(first.textContent).toContain('Doubles');
		expect(first.textContent).toContain('3.42');
		expect(second.textContent).toContain('Singles');
		expect(second.textContent).toContain('3.31');
		// Reliability is the shared meter, named with the backend's level, never the number.
		expect(first.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
			'Reliability: Building'
		);
		expect(second.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
			'Reliability: New'
		);
		expect(second.textContent).not.toContain('65');
	});

	it('takes another section title', async () => {
		const screen = await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: RATINGS,
			title: 'Current ratings'
		});
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Current ratings' }))
			.toBeVisible();
	});

	it('shows one Demonstration button for the section, which explains itself', async () => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: RATINGS });
		const label = screen.getByRole('button', { name: 'Demonstration, what this means' });
		await expect.element(label).toBeVisible();
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
		await label.click();
		await expect
			.element(screen.getByText('These numbers are for trying things out', { exact: false }))
			.toBeVisible();
	});

	it('shows no Demonstration label without ratings', async () => {
		const screen = await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: { demonstration: true, ratings: [] }
		});
		await expect
			.element(screen.getByRole('button', { name: 'Demonstration, what this means' }))
			.not.toBeInTheDocument();
	});

	it('shows every rating with its reliability and a demonstration label', async () => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: RATINGS });
		await expect.element(screen.getByText('Doubles', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('3.42')).toBeVisible();
		await expect.element(screen.getByRole('img', { name: 'Reliability: Building' })).toBeVisible();
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it('keeps the reliability when the backend sent no matches played or last played', async () => {
		const screen = await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: {
				demonstration: true,
				ratings: [rating({ format: 'doubles', matchesPlayed: null, lastPlayed: null })]
			}
		});
		await expect.element(screen.getByRole('img', { name: 'Reliability: Reliable' })).toBeVisible();
		await expect.element(screen.getByText(/match/)).not.toBeInTheDocument();
		await expect.element(screen.getByText(/Last played/)).not.toBeInTheDocument();
	});

	it('has no early estimate or provisional line', async () => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: RATINGS });
		await expect.element(screen.getByText('Early estimate.')).not.toBeInTheDocument();
		await expect.element(screen.getByText('May still change.')).not.toBeInTheDocument();
		await expect.element(screen.getByText(/rovisional/)).not.toBeInTheDocument();
	});

	it('explains reliability in one popover for the section', async () => {
		// No engine version, so each text is its term's alone, with no link after it.
		const screen = await render(RatingsCard, { ratings: RATINGS, engineVersion: async () => null });
		const buttons = screen.getByRole('button', { name: 'About these ratings' });
		expect(buttons.elements()).toHaveLength(1);
		await buttons.click();
		const popover = page.getByRole('dialog', { name: 'About these ratings' });
		for (const item of Object.values(RATING_TERMS)) {
			await expect.element(popover.getByText(item.text)).toBeVisible();
		}
	});

	describe('the link to how reliability is calculated', () => {
		const DOCS = 'https://github.com/openpickleball/engine/blob/v1.0.0/docs/model.md#reliability';
		const NAME = 'See exactly how it is calculated (opens in a new tab)';

		async function open(engineVersion: () => Promise<string | null>) {
			const screen = await render(RatingsCard, { ratings: RATINGS, engineVersion });
			await screen.getByRole('button', { name: 'About these ratings' }).click();
			const popover = page.getByRole('dialog', { name: 'About these ratings' });
			await expect.element(popover).toBeVisible();
			return popover;
		}

		it('links to the docs at the engine version the backend reports, in a new tab', async () => {
			const popover = await open(async () => '1.0.0');
			const link = popover.getByRole('link', { name: NAME });
			await expect.element(link).toHaveAttribute('href', DOCS);
			await expect.element(link).toHaveAttribute('target', '_blank');
			await expect.element(link).toHaveAttribute('rel', 'noopener');
		});

		it('is left out while the read is pending, and the rest shows', async () => {
			const popover = await open(() => new Promise<string | null>(() => {}));
			await expect.element(popover.getByText(RATING_TERMS.isNot.text)).toBeVisible();
			await expect.element(popover.getByRole('link')).not.toBeInTheDocument();
		});

		it('is left out when the read fails', async () => {
			let settled = false;
			const popover = await open(async () => {
				settled = true;
				return null;
			});
			await expect.poll(() => settled).toBe(true);
			await expect.element(popover.getByText(RATING_TERMS.isNot.text)).toBeVisible();
			await expect.element(popover.getByRole('link')).not.toBeInTheDocument();
		});

		it('is left out for a version that is not plain', async () => {
			const popover = await open(async () => 'main');
			await expect.element(popover.getByText(RATING_TERMS.isNot.text)).toBeVisible();
			await expect.element(popover.getByRole('link')).not.toBeInTheDocument();
		});

		it('reads nothing when there is no rating to explain', async () => {
			let reads = 0;
			const engineVersion = async () => {
				reads += 1;
				return '1.0.0';
			};
			const screen = await render(RatingsCard, {
				ratings: { demonstration: true, ratings: [] },
				engineVersion
			});
			await expect.element(screen.getByText(/You don't have a rating yet/)).toBeVisible();
			expect(reads).toBe(0);
		});
	});

	describe('the next step toward Reliable', () => {
		const ratings: PlayerRatings = { demonstration: true, ratings: [ratingWithPath()] };

		async function open(props: { yours?: boolean; name?: string }) {
			const screen = await render(RatingsCard, { engineVersion: noVersion, ratings, ...props });
			await screen.getByRole('button', { name: 'About these ratings' }).click();
			const popover = page.getByRole('dialog', { name: 'About these ratings' });
			await expect.element(popover.getByText('12 matches.', { exact: false })).toBeVisible();
			return popover;
		}

		it('is in the popover for your own ratings', async () => {
			const popover = await open({ yours: true });
			await expect.element(popover.getByText('Next step for Doubles')).toBeInTheDocument();
			await expect
				.element(popover.getByText(/^About 8 more matches with new partners and opponents/))
				.toBeInTheDocument();
		});

		it("is not in the popover for another player's ratings, though the backend sent a path", async () => {
			const popover = await open({ name: 'Oren Quill' });
			await expect.element(popover.getByText(/Next step/)).not.toBeInTheDocument();
			await expect.element(popover.getByText(/to reach Reliable/)).not.toBeInTheDocument();
		});
	});

	it('has no info button without ratings', async () => {
		const screen = await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: { demonstration: true, ratings: [] }
		});
		await expect.element(screen.getByText(/You don't have a rating yet/)).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'About these ratings' }))
			.not.toBeInTheDocument();
	});

	it('says so when the player has no rating yet', async () => {
		const screen = await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: { demonstration: true, ratings: [] }
		});
		await expect.element(screen.getByText(/You don't have a rating yet/)).toBeVisible();
		await expect.element(screen.getByText(/demonstration numbers/)).not.toBeInTheDocument();
	});

	it('says plainly when the backend has no ratings to show (404)', async () => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: null });
		await expect.element(screen.getByText('There are no ratings to show.')).toBeVisible();
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});

	it('shows a loading line, then a failure line', async () => {
		const loading = await render(RatingsCard, { engineVersion: noVersion, loading: true });
		await expect.element(loading.getByText(/Loading your ratings/)).toBeVisible();
		loading.unmount();
		const failed = await render(RatingsCard, { engineVersion: noVersion, failure: 'server' });
		await expect.element(failed.getByText(/We can't load your ratings right now/)).toBeVisible();
	});

	describe("with a player's name, for their profile", () => {
		it('says the player has no rating yet, by name', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				ratings: { demonstration: true, ratings: [] }
			});
			await expect
				.element(
					screen.getByText(
						"Oren Quill doesn't have a rating yet. Ratings come from matches that count."
					)
				)
				.toBeVisible();
			expect(screen.container.textContent).not.toMatch(/\byou(r)?\b/i);
		});

		it('loads and fails without speaking about your ratings', async () => {
			const loading = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				loading: true
			});
			await expect.element(loading.getByText('Loading ratings…')).toBeVisible();
			expect(loading.container.textContent).not.toMatch(/\byour\b/i);
			loading.unmount();
			const failed = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				failure: 'network'
			});
			await expect
				.element(
					failed.getByText(
						"We can't load these ratings right now. Check your connection and try again."
					)
				)
				.toBeVisible();
		});

		it('shows the tiles as without a name', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				ratings: RATINGS
			});
			expect(screen.getByTestId('ratings').getByRole('listitem').elements()).toHaveLength(2);
		});
	});

	describe('Doubles always has a tile, and Singles only with a singles rating', () => {
		const SINGLES_ONLY: PlayerRatings = {
			demonstration: true,
			ratings: [rating({ format: 'singles', value: 3.05 })]
		};

		it('says "No Doubles rating yet" in the tile of a format with no rating', async () => {
			const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: SINGLES_ONLY });
			const [doubles, singles] = screen
				.getByTestId('ratings-main')
				.getByRole('listitem')
				.elements();
			expect(singles.textContent).toContain('3.05');
			expect(doubles.textContent).toContain('Doubles');
			expect(doubles.textContent).toContain('No Doubles rating yet');
			expect(singles.textContent).not.toContain('No Singles rating yet');
		});

		it('shows one Doubles tile and no Singles tile when only Doubles is rated, for another player too', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				ratings: { demonstration: true, ratings: [rating({ format: 'doubles', value: 3.5 })] }
			});
			const tiles = screen.getByTestId('ratings-main').getByRole('listitem').elements();
			expect(tiles).toHaveLength(1);
			expect(tiles[0].textContent).toContain('3.50');
			expect(screen.container.textContent).not.toContain('Singles');
		});

		it('shows one empty Doubles tile, and where ratings come from, when there is no rating at all', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				name: 'Oren Quill',
				ratings: { demonstration: true, ratings: [] }
			});
			const tiles = screen.getByTestId('ratings-main').getByRole('listitem').elements();
			expect(tiles.map((tile) => tile.textContent?.trim())).toEqual([
				'Doubles No Doubles rating yet'
			]);
			await expect
				.element(
					screen.getByText(
						"Oren Quill doesn't have a rating yet. Ratings come from matches that count."
					)
				)
				.toBeVisible();
		});

		it('shows the empty Doubles tile, and no Singles tile, when the player has only breakdown ratings', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				ratings: {
					demonstration: true,
					ratings: [rating({ format: 'mixed_doubles' }), rating({ format: 'doubles_women' })]
				}
			});
			await expect.element(screen.getByText('No Singles rating yet')).not.toBeInTheDocument();
			await expect.element(screen.getByText('No Doubles rating yet')).toBeVisible();
			await expect.element(screen.getByText(/Ratings come from/)).not.toBeInTheDocument();
		});

		it('leads with Doubles and then shows Singles when the player has both', async () => {
			const screen = await render(RatingsCard, {
				engineVersion: noVersion,
				ratings: {
					demonstration: true,
					ratings: [
						rating({ format: 'singles', value: 3.62 }),
						rating({ format: 'doubles', value: 3.79 })
					]
				}
			});
			const tiles = screen.getByTestId('ratings-main').getByRole('listitem').elements();
			expect(tiles).toHaveLength(2);
			expect(tiles[0].textContent).toContain('Doubles');
			expect(tiles[1].textContent).toContain('Singles');
			expect(screen.container.textContent).not.toContain('No Singles rating yet');
		});

		it('shows no empty tiles while loading, after a failure or on a 404', async () => {
			for (const props of [{ loading: true }, { failure: 'server' as const }, { ratings: null }]) {
				const screen = await render(RatingsCard, props);
				await expect.element(screen.getByText(/rating yet/)).not.toBeInTheDocument();
				screen.unmount();
			}
		});
	});

	it.each([
		['ratings', RATINGS],
		['none', null]
	])('never says "OPEN rating", names no scale and uses no em dash (%s)', async (_, ratings) => {
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings });
		const text = screen.container.textContent ?? '';
		expect(text).not.toMatch(/OPEN rating/i);
		expect(text).not.toMatch(/2\.0|8\.0/);
		expect(text).not.toContain('—');
	});
});
