import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingsCard from './ratings-card.svelte';
import type { Rating } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// In two columns on a phone, "New" fit beside its rating and "Building" wrapped under it, so two
// tiles side by side did not line up (frontend#562). Made-up numbers.

function rating(format: Rating['format'], reliabilityLevel: Rating['reliabilityLevel']): Rating {
	return {
		format,
		value: 3.79,
		reliability: 50,
		reliabilityLevel,
		importedReliability: null,
		established: true,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-03'
	};
}

it('keeps every mark beside its rating in the room a phone has', async () => {
	// The room a 412px phone has between the page gutters.
	await page.viewport(372, 800);
	await render(RatingsCard, {
		engineVersion: noVersion,
		ratings: {
			demonstration: true,
			ratings: [rating('doubles', 'building'), rating('singles', 'new')]
		}
	});
	const tiles = page.getByTestId('ratings').getByRole('listitem');
	await expect.element(tiles.first()).toBeVisible();
	expect(tiles.elements()).toHaveLength(2);
	for (const tile of tiles.elements()) {
		const mark = tile.querySelector('[role="img"]')!.getBoundingClientRect();
		const number = [...tile.querySelectorAll('span')]
			.find((span) => span.textContent?.trim() === '3.79')!
			.getBoundingClientRect();
		expect(mark.left).toBeGreaterThanOrEqual(number.right);
		expect(mark.top).toBeLessThan(number.bottom);
	}
});
