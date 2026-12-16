import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingsCard from './ratings-card.svelte';
import type { PlayerRatings, Rating } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

function rating(more: Partial<Rating>): Rating {
	return {
		format: 'singles',
		value: 3.05,
		reliability: 72,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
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
describe('RatingsCard: Doubles and Singles only', () => {
	it('shows only Doubles and Singles, each with its reliability, and no breakdown', async () => {
		await render(RatingsCard, { engineVersion: noVersion, ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		expect(tilesIn('ratings-main').map((tile) => text(tile).split(' ')[0])).toEqual([
			'Doubles',
			'Singles'
		]);
		expect(tilesIn('ratings').map((tile) => text(tile).split(' ')[0])).toEqual([
			'Doubles',
			'Singles'
		]);
		await expect.element(page.getByText('Doubles breakdown')).not.toBeInTheDocument();
		await expect.element(page.getByText('Mixed doubles')).not.toBeInTheDocument();
		// The section has one Demonstration label, none in a tile.
		for (const tile of tilesIn('ratings')) {
			expect(tile.querySelector('[role="img"]')?.getAttribute('aria-label')).toMatch(
				/^Reliability: (New|Building|Reliable)$/
			);
			expect(text(tile)).not.toContain('Demonstration');
		}
	});

	it("draws each tile with the Card component's content part, not a section of its own", async () => {
		await render(RatingsCard, { engineVersion: noVersion, ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		for (const tile of tilesIn('ratings')) {
			expect(tile.querySelector('[data-slot="card-content"]')).not.toBeNull();
			expect(tile.querySelector('section')).toBeNull();
		}
	});

	it('fits a 320px phone with no sideways scroll', async () => {
		await page.viewport(320, 700);
		const screen = await render(RatingsCard, { engineVersion: noVersion, ratings: ALL });
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		const root = screen.container as HTMLElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});
});
