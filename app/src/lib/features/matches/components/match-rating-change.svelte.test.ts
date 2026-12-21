import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { sampleMatch } from '../testing.js';
import MatchRatingChange from './match-rating-change.svelte';

function show(ratingChange: Match['ratingChange'] | undefined) {
	const overrides: Partial<Match> = ratingChange === undefined ? {} : { ratingChange };
	return render(MatchRatingChange, { match: sampleMatch(overrides) });
}

const change = (delta: number, demonstration = true) => ({
	delta,
	provisional: false,
	demonstration
});

describe('MatchRatingChange', () => {
	it('shows a gain as sent, in the success color, with the Demonstration label', async () => {
		await show(change(0.04));
		await expect.element(page.getByRole('region', { name: 'Your rating' })).toBeVisible();
		const line = page.getByTestId('match-rating');
		await expect.element(line).toHaveTextContent('Rating +0.04');
		expect(line.element().className).toContain('text-success');
		await expect
			.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
	});

	it('shows a loss with a minus sign in the danger color', async () => {
		await show(change(-0.03));
		const line = page.getByTestId('match-rating');
		await expect.element(line).toHaveTextContent('Rating −0.03');
		expect(line.element().className).toContain('text-danger');
	});

	it('shows 0.00 uncolored, with no sign', async () => {
		await show(change(0));
		const line = page.getByTestId('match-rating');
		await expect.element(line).toHaveTextContent('Rating 0.00');
		expect(line.element().className).not.toMatch(/text-(success|danger)/);
	});

	it('leaves out the Demonstration label when the backend does not say demonstration', async () => {
		await show(change(0.04, false));
		await expect.element(page.getByTestId('match-rating')).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
			.not.toBeInTheDocument();
	});

	it('draws nothing when the change is null', async () => {
		const screen = await show(null);
		expect(screen.container.textContent?.trim()).toBe('');
		await expect.element(page.getByText('Demonstration')).not.toBeInTheDocument();
	});

	it('draws nothing when the response did not carry a change', async () => {
		const screen = await show(undefined);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('fits a 320px page', async () => {
		await page.viewport(320, 740);
		await show(change(-0.03));
		await expect.element(page.getByTestId('match-rating')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});
