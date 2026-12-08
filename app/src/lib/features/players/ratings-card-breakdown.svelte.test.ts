import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingsCard from './ratings-card.svelte';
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

// Made up: Singles, Doubles and Mixed doubles, sent in another order.
const ALL: PlayerRatings = {
	demonstration: true,
	ratings: [
		rating({ format: 'mixed_doubles', value: 3.42, reliability: 65 }),
		rating({ format: 'doubles', value: 3.51, reliability: 80 }),
		rating({ format: 'singles', value: 3.05, reliability: 72 })
	]
};

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const tilesIn = (testId: string) => page.getByTestId(testId).getByRole('listitem').elements();
const figure = (tile: Element) =>
	[...tile.querySelectorAll('span')].find((span) =>
		/^\d\.\d\d$/.test(span.textContent?.trim() ?? '')
	);

describe('RatingsCard: Singles and Doubles first, then the doubles breakdown', () => {
	it('shows Singles and Doubles as the main tiles, then the breakdown under its group label', async () => {
		await render(RatingsCard, { ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		expect(tilesIn('ratings-main').map((tile) => text(tile).split(' ')[0])).toEqual([
			'Singles',
			'Doubles'
		]);
		const label = page.getByRole('heading', { level: 3, name: 'Doubles breakdown' });
		await expect.element(label).toBeVisible();
		expect(label.element().className).toContain('text-base');
		const group = page.getByRole('group', { name: 'Doubles breakdown' });
		const [mixed] = group.getByRole('listitem').elements();
		expect(text(mixed)).toContain('Mixed doubles');
		// Every rating keeps its reliability, the breakdown too. The section has one label.
		for (const tile of tilesIn('ratings')) {
			expect(tile.querySelector('[role="img"]')?.getAttribute('aria-label')).toMatch(
				/^Reliability \d+ out of 100, (reliable|not yet reliable)$/
			);
			expect(text(tile)).not.toContain('Demonstration');
		}
	});

	it('draws the breakdown quieter than the main tiles', async () => {
		await render(RatingsCard, { ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		const [singles] = tilesIn('ratings-main');
		const [mixed] = page
			.getByRole('group', { name: 'Doubles breakdown' })
			.getByRole('listitem')
			.elements();
		const size = (tile: Element) => parseFloat(getComputedStyle(figure(tile)!).fontSize);
		expect(size(mixed)).toBeLessThan(size(singles));
	});

	it("draws each tile with the Card component's content part, not a section of its own", async () => {
		await render(RatingsCard, { ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		for (const tile of tilesIn('ratings')) {
			expect(tile.querySelector('[data-slot="card-content"]')).not.toBeNull();
			expect(tile.querySelector('section')).toBeNull();
		}
	});

	it('has no breakdown label when there is no breakdown rating', async () => {
		const main = { ...ALL, ratings: ALL.ratings.filter((r) => r.format !== 'mixed_doubles') };
		await render(RatingsCard, { ratings: main });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		await expect.element(page.getByText('Doubles breakdown')).not.toBeInTheDocument();
	});

	it("leaves the breakdown out with breakdown off, as on another player's profile", async () => {
		await render(RatingsCard, { ratings: ALL, breakdown: false });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		expect(tilesIn('ratings').map((tile) => text(tile).split(' ')[0])).toEqual([
			'Singles',
			'Doubles'
		]);
		await expect.element(page.getByText('Doubles breakdown')).not.toBeInTheDocument();
	});

	it('fits a 320px phone with no sideways scroll', async () => {
		await page.viewport(320, 700);
		const screen = await render(RatingsCard, { ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		const root = screen.container as HTMLElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});
});
