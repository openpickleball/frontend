import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import RatingsCard from './ratings-card.svelte';
import { RATING_TERMS } from './ratings.js';
import type { PlayerRatings, Rating, RatingFormat } from './types.js';

function rating(more: Partial<Rating>): Rating {
	return {
		format: 'singles',
		value: 3.05,
		reliability: 72,
		reliabilityLevel: 'reliable',
		importedReliability: null,
		established: true,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-02',
		...more
	};
}

const RATINGS: PlayerRatings = {
	demonstration: true,
	ratings: [
		rating({
			format: 'mixed_doubles',
			value: 3.42,
			reliability: 40.4,
			reliabilityLevel: 'building'
		}),
		rating({
			format: 'doubles_women',
			value: 3.31,
			reliability: 65,
			reliabilityLevel: 'new',
			established: false,
			importedReliability: 30
		})
	]
};

describe('RatingsCard', () => {
	it('shows every format in a tile of the same size', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		const tiles = screen.getByRole('group', { name: 'Doubles breakdown' }).getByRole('listitem');
		expect(tiles.elements()).toHaveLength(2);
		// No tile is singled out: each has the same classes, name, number and reliability.
		const [first, second] = tiles.elements();
		expect(first.className).toBe(second.className);
		expect(first.textContent).toContain('Mixed doubles');
		expect(first.textContent).toContain('3.42');
		expect(second.textContent).toContain("Women's doubles");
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
		const screen = await render(RatingsCard, { ratings: RATINGS, title: 'Current ratings' });
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Current ratings' }))
			.toBeVisible();
	});

	it('shows one Demonstration button for the section, which explains itself', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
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
			ratings: { demonstration: true, ratings: [] }
		});
		await expect
			.element(screen.getByRole('button', { name: 'Demonstration, what this means' }))
			.not.toBeInTheDocument();
	});

	it('shows every rating with its reliability and a demonstration label', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		await expect.element(screen.getByText('Mixed doubles')).toBeVisible();
		await expect.element(screen.getByText('3.42')).toBeVisible();
		await expect.element(screen.getByRole('img', { name: 'Reliability: Building' })).toBeVisible();
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it('shows matches played and last played beside the reliability', async () => {
		const screen = await render(RatingsCard, {
			ratings: {
				demonstration: true,
				ratings: [
					rating({ format: 'doubles', matchesPlayed: 1, lastPlayed: '2026-11-03' }),
					rating({ format: 'singles', matchesPlayed: 212, lastPlayed: '2026-11-02' })
				]
			}
		});
		const [doubles, singles] = screen.getByRole('listitem').elements();
		expect(singles.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
			'Reliability: Reliable'
		);
		expect(singles.textContent).toContain('212 matches');
		expect(singles.textContent).toContain('Last played 2 Nov 2026');
		expect(doubles.textContent).toContain('1 match');
		expect(doubles.textContent).not.toContain('1 matches');
	});

	it('hides both when the backend sent none, and keeps the reliability', async () => {
		const screen = await render(RatingsCard, {
			ratings: {
				demonstration: true,
				ratings: [rating({ format: 'mixed_doubles', matchesPlayed: null, lastPlayed: null })]
			}
		});
		await expect.element(screen.getByRole('img', { name: 'Reliability: Reliable' })).toBeVisible();
		await expect.element(screen.getByText(/match/)).not.toBeInTheDocument();
		await expect.element(screen.getByText(/Last played/)).not.toBeInTheDocument();
	});

	it('names imported reliability, and no early estimate or provisional line', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		await expect.element(screen.getByText('Early estimate.')).not.toBeInTheDocument();
		await expect.element(screen.getByText('May still change.')).not.toBeInTheDocument();
		await expect.element(screen.getByText(/rovisional/)).not.toBeInTheDocument();
		await expect
			.element(screen.getByText('Reliability from an external rating: 30 out of 100'))
			.toBeVisible();
	});

	it('explains reliability and the tile lines in one popover for the section', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		const buttons = screen.getByRole('button', { name: 'What does reliability mean?' });
		expect(buttons.elements()).toHaveLength(1);
		await buttons.click();
		const popover = page.getByRole('dialog', { name: 'What does reliability mean?' });
		for (const item of Object.values(RATING_TERMS)) {
			await expect.element(popover.getByText(item.text)).toBeVisible();
		}
	});

	it('explains only the lines the tiles show', async () => {
		const screen = await render(RatingsCard, {
			ratings: { demonstration: true, ratings: [rating({})] }
		});
		await screen.getByRole('button', { name: 'What does reliability mean?' }).click();
		const popover = page.getByRole('dialog', { name: 'What does reliability mean?' });
		await expect.element(popover.getByText(RATING_TERMS.reliability.text)).toBeVisible();
		for (const item of [RATING_TERMS.imported]) {
			await expect.element(popover.getByText(item.text)).not.toBeInTheDocument();
		}
	});

	it('has no info button without ratings', async () => {
		const screen = await render(RatingsCard, { ratings: { demonstration: true, ratings: [] } });
		await expect.element(screen.getByText(/You don't have a rating yet/)).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'What does reliability mean?' }))
			.not.toBeInTheDocument();
	});

	it('says so when the player has no rating yet', async () => {
		const screen = await render(RatingsCard, { ratings: { demonstration: true, ratings: [] } });
		await expect.element(screen.getByText(/You don't have a rating yet/)).toBeVisible();
		await expect.element(screen.getByText(/demonstration numbers/)).not.toBeInTheDocument();
	});

	it('says plainly when the backend has no ratings to show (404)', async () => {
		const screen = await render(RatingsCard, { ratings: null });
		await expect.element(screen.getByText('There are no ratings to show.')).toBeVisible();
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});

	it('shows a loading line, then a failure line', async () => {
		const loading = await render(RatingsCard, { loading: true });
		await expect.element(loading.getByText(/Loading your ratings/)).toBeVisible();
		loading.unmount();
		const failed = await render(RatingsCard, { failed: true });
		await expect.element(failed.getByText(/We can't load your ratings right now/)).toBeVisible();
	});

	describe("with a player's name, for their profile", () => {
		it('says the player has no rating yet, by name', async () => {
			const screen = await render(RatingsCard, {
				name: 'Oren Quill',
				ratings: { demonstration: true, ratings: [] }
			});
			await expect
				.element(
					screen.getByText(
						"Oren Quill doesn't have a rating yet. Ratings come from confirmed matches."
					)
				)
				.toBeVisible();
			expect(screen.container.textContent).not.toMatch(/\byou(r)?\b/i);
		});

		it('loads and fails without speaking about your ratings', async () => {
			const loading = await render(RatingsCard, { name: 'Oren Quill', loading: true });
			await expect.element(loading.getByText('Loading ratings…')).toBeVisible();
			expect(loading.container.textContent).not.toMatch(/\byour\b/i);
			loading.unmount();
			const failed = await render(RatingsCard, { name: 'Oren Quill', failed: true });
			await expect
				.element(
					failed.getByText(
						"We can't load these ratings right now. Check your connection and try again."
					)
				)
				.toBeVisible();
		});

		it('shows the tiles as without a name', async () => {
			const screen = await render(RatingsCard, { name: 'Oren Quill', ratings: RATINGS });
			expect(screen.getByTestId('ratings').getByRole('listitem').elements()).toHaveLength(3);
		});
	});

	describe('Doubles always has a tile, and Singles only with a singles rating', () => {
		const SINGLES_ONLY: PlayerRatings = {
			demonstration: true,
			ratings: [rating({ format: 'singles', value: 3.05 })]
		};

		it('says "No Doubles rating yet" in the tile of a format with no rating', async () => {
			const screen = await render(RatingsCard, { ratings: SINGLES_ONLY, breakdown: false });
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
				name: 'Oren Quill',
				breakdown: false,
				ratings: { demonstration: true, ratings: [rating({ format: 'doubles', value: 3.5 })] }
			});
			const tiles = screen.getByTestId('ratings-main').getByRole('listitem').elements();
			expect(tiles).toHaveLength(1);
			expect(tiles[0].textContent).toContain('3.50');
			expect(screen.container.textContent).not.toContain('Singles');
		});

		it('shows one empty Doubles tile, and where ratings come from, when there is no rating at all', async () => {
			const screen = await render(RatingsCard, {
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
						"Oren Quill doesn't have a rating yet. Ratings come from confirmed matches."
					)
				)
				.toBeVisible();
		});

		it('shows the empty Doubles tile, and no Singles tile, when the player has only breakdown ratings', async () => {
			const screen = await render(RatingsCard, { ratings: RATINGS, breakdown: false });
			await expect.element(screen.getByText('No Singles rating yet')).not.toBeInTheDocument();
			await expect.element(screen.getByText('No Doubles rating yet')).toBeVisible();
			await expect.element(screen.getByText(/Ratings come from/)).not.toBeInTheDocument();
		});

		it('leads with Doubles and then shows Singles when the player has both', async () => {
			const screen = await render(RatingsCard, {
				breakdown: false,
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

		it("keeps the tile's own matches line for a format with no record", async () => {
			const under = createRawSnippet<[RatingFormat]>(() => ({ render: () => '<span></span>' }));
			const screen = await render(RatingsCard, {
				ratings: SINGLES_ONLY,
				breakdown: false,
				under,
				hasRecord: () => false
			});
			expect(screen.container.textContent).toContain('31 matches');
		});

		it('shows no empty tiles while loading, after a failure or on a 404', async () => {
			for (const props of [{ loading: true }, { failed: true }, { ratings: null }]) {
				const screen = await render(RatingsCard, props);
				await expect.element(screen.getByText(/rating yet/)).not.toBeInTheDocument();
				screen.unmount();
			}
		});

		it('puts what the parent gives at the foot of every Singles and Doubles tile, empty or not', async () => {
			const under = createRawSnippet<[RatingFormat]>((format) => ({
				render: () => `<span data-testid="under">${format()}</span>`
			}));
			const screen = await render(RatingsCard, {
				ratings: SINGLES_ONLY,
				breakdown: false,
				under,
				hasRecord: () => true
			});
			expect(
				screen
					.getByTestId('under')
					.elements()
					.map((one) => one.textContent)
			).toEqual(['doubles', 'singles']);
			// The record replaces the tile's own matches-played line.
			expect(screen.container.textContent).not.toContain('31 matches');
		});
	});

	it.each([
		['ratings', RATINGS],
		['none', null]
	])('never says "OPEN rating", names no scale and uses no em dash (%s)', async (_, ratings) => {
		const screen = await render(RatingsCard, { ratings });
		const text = screen.container.textContent ?? '';
		expect(text).not.toMatch(/OPEN rating/i);
		expect(text).not.toMatch(/2\.0|8\.0/);
		expect(text).not.toContain('—');
	});
});
