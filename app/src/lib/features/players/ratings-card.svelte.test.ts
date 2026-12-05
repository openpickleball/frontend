import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import RatingsCard from './ratings-card.svelte';
import { RATING_TERMS } from './ratings.js';
import type { PlayerRatings, Rating } from './types.js';

function rating(more: Partial<Rating>): Rating {
	return {
		format: 'singles',
		value: 3.05,
		reliability: 72,
		importedReliability: null,
		established: true,
		provisional: false,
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
		rating({ format: 'mixed_doubles', value: 3.42, reliability: 40.4, provisional: true }),
		rating({
			format: 'doubles_women',
			value: 3.31,
			reliability: 65,
			established: false,
			importedReliability: 30
		})
	]
};

describe('RatingsCard', () => {
	it('shows every format in a tile of the same size', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		const tiles = screen.getByTestId('ratings').getByRole('listitem');
		expect(tiles.elements()).toHaveLength(2);
		// No tile is singled out: each has the same classes, name, number and reliability.
		const [first, second] = tiles.elements();
		expect(first.className).toBe(second.className);
		expect(first.textContent).toContain('Mixed doubles');
		expect(first.textContent).toContain('3.42');
		expect(second.textContent).toContain("Women's doubles");
		expect(second.textContent).toContain('3.31');
		// Reliability is the shared meter, named with its value and level.
		expect(second.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
			'Reliability 65 out of 100, reliable'
		);
		expect(second.textContent).not.toContain('Reliability: 65 out of 100');
	});

	it('links to the Ratings page with Details, as Home asks', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS, details: true });
		await expect
			.element(screen.getByRole('link', { name: 'Details' }))
			.toHaveAttribute('href', '/ratings');
	});

	it('has no Details link on the Ratings page itself', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		await expect.element(screen.getByRole('link')).not.toBeInTheDocument();
	});

	it('takes another section title', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS, title: 'Current ratings' });
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Current ratings' }))
			.toBeVisible();
	});

	it('puts the demonstration sentence in a boxed notice when asked to', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS, prominent: true });
		const notice = screen.getByTestId('demonstration-notice');
		await expect.element(notice).toHaveAttribute('role', 'status');
		await expect.element(notice.getByText('Demonstration numbers')).toBeVisible();
		await expect
			.element(
				notice.getByText('These are demonstration numbers while the rating method is being built.')
			)
			.toBeVisible();
		// The badges stay on every tile too.
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(2);
	});

	it('shows no notice without ratings, even when asked to', async () => {
		const screen = await render(RatingsCard, {
			ratings: { demonstration: true, ratings: [] },
			prominent: true
		});
		await expect.element(screen.getByTestId('demonstration-notice')).not.toBeInTheDocument();
	});

	it('shows every rating with its reliability and a demonstration label', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		await expect.element(screen.getByText('Mixed doubles')).toBeVisible();
		await expect.element(screen.getByText('3.42')).toBeVisible();
		await expect
			.element(screen.getByRole('img', { name: 'Reliability 40 out of 100, not yet reliable' }))
			.toBeVisible();
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(2);
		await expect
			.element(
				screen.getByText('These are demonstration numbers while the rating method is being built.')
			)
			.toBeVisible();
	});

	it('shows matches played and last played beside the reliability', async () => {
		const screen = await render(RatingsCard, {
			ratings: {
				demonstration: true,
				ratings: [
					rating({ format: 'singles', matchesPlayed: 212, lastPlayed: '2026-11-02' }),
					rating({ format: 'doubles', matchesPlayed: 1, lastPlayed: '2026-11-03' })
				]
			}
		});
		const [singles, doubles] = screen.getByRole('listitem').elements();
		expect(singles.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
			'Reliability 72 out of 100, reliable'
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
		await expect
			.element(screen.getByRole('img', { name: 'Reliability 72 out of 100, reliable' }))
			.toBeVisible();
		await expect.element(screen.getByText(/match/)).not.toBeInTheDocument();
		await expect.element(screen.getByText(/Last played/)).not.toBeInTheDocument();
	});

	it('shows neither in the compact tiles', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS, compact: true });
		await expect.element(screen.getByText(/Last played/)).not.toBeInTheDocument();
		await expect.element(screen.getByText(/\d matches/)).not.toBeInTheDocument();
	});

	it('names an early estimate, a rating that can still change and imported reliability', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS });
		await expect.element(screen.getByText('Early estimate.')).toBeVisible();
		await expect.element(screen.getByText('May still change.')).toBeVisible();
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

	it('shows only the format, the number and the badge in compact tiles, with no popover', async () => {
		const screen = await render(RatingsCard, { ratings: RATINGS, compact: true, details: true });
		const tiles = screen.getByTestId('ratings').getByRole('listitem');
		expect(tiles.elements()).toHaveLength(2);
		expect(tiles.first().element().textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'Mixed doubles 3.42 Demonstration'
		);
		await expect.element(screen.getByText(/Reliability/)).not.toBeInTheDocument();
		await expect.element(screen.getByRole('img', { name: /^Reliability/ })).not.toBeInTheDocument();
		await expect.element(screen.getByText('Early estimate.')).not.toBeInTheDocument();
		await expect
			.element(screen.getByRole('button', { name: 'What does reliability mean?' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByText(/demonstration numbers while/)).toBeVisible();
		await expect.element(screen.getByRole('link', { name: 'Details' })).toBeVisible();
	});

	it('explains only the lines the tiles show', async () => {
		const screen = await render(RatingsCard, {
			ratings: { demonstration: true, ratings: [rating({})] }
		});
		await screen.getByRole('button', { name: 'What does reliability mean?' }).click();
		const popover = page.getByRole('dialog', { name: 'What does reliability mean?' });
		await expect.element(popover.getByText(RATING_TERMS.reliability.text)).toBeVisible();
		for (const item of [RATING_TERMS.imported, RATING_TERMS.early, RATING_TERMS.provisional]) {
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
			expect(screen.getByTestId('ratings').getByRole('listitem').elements()).toHaveLength(2);
		});
	});

	describe('with one picked format (frontend#408)', () => {
		it("shows that format's tile alone, with its Demonstration badge", async () => {
			const screen = await render(RatingsCard, { ratings: RATINGS, format: 'doubles_women' });
			const tiles = screen.getByTestId('ratings').getByRole('listitem');
			expect(tiles.elements()).toHaveLength(1);
			expect(tiles.element().textContent).toContain("Women's doubles");
			expect(tiles.element().textContent).toContain('3.31');
			expect(tiles.element().textContent).toContain('Demonstration');
			await expect.element(screen.getByText('Doubles breakdown')).not.toBeInTheDocument();
		});

		it('says so when there is no rating in it yet', async () => {
			const screen = await render(RatingsCard, { ratings: RATINGS, format: 'singles' });
			await expect.element(screen.getByText("You don't have a Singles rating yet.")).toBeVisible();
			screen.unmount();
			const theirs = await render(RatingsCard, {
				ratings: RATINGS,
				format: 'doubles',
				name: 'Oren Quill'
			});
			await expect
				.element(theirs.getByText("Oren Quill doesn't have a Doubles rating yet."))
				.toBeVisible();
		});

		it('says where ratings come from when there is none in any format', async () => {
			const screen = await render(RatingsCard, {
				ratings: { demonstration: true, ratings: [] },
				format: 'doubles',
				name: 'Oren Quill'
			});
			await expect
				.element(
					screen.getByText(
						"Oren Quill doesn't have a rating yet. Ratings come from confirmed matches."
					)
				)
				.toBeVisible();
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
