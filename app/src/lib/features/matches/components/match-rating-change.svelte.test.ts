import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match, MatchStatus } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { sampleMatch, viewerMatch } from '../testing.js';
import MatchRatingChange from './match-rating-change.svelte';

// A confirmed match the signed-in player played in, unless `status` says otherwise.
function show(ratingChange: Match['ratingChange'], status: MatchStatus = 'confirmed') {
	const overrides: Partial<Match> = ratingChange === undefined ? {} : { ratingChange };
	return render(MatchRatingChange, { match: viewerMatch({}, { status, ...overrides }) });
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

	for (const [sent, words] of [
		[0, 'No rating change'],
		[-0.004, 'Rating change under 0.01']
	] as const) {
		it(`says "${words}" for ${sent}, uncolored, with the Demonstration label`, async () => {
			await show(change(sent));
			const line = page.getByTestId('match-rating');
			await expect.element(line).toHaveTextContent(words);
			expect(line.element().className).not.toMatch(/text-(success|danger)/);
			await expect
				.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
				.toBeVisible();
		});
	}

	it('leaves out the Demonstration label when the backend does not say demonstration', async () => {
		await show(change(0.04, false));
		await expect.element(page.getByTestId('match-rating')).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
			.not.toBeInTheDocument();
	});

	for (const [status, words] of [
		['confirmed', 'Rating change not available'],
		['pending', 'Not rated'],
		['disputed', 'Not rated'],
		['voided', 'Not rated']
	] as const) {
		it(`says "${words}" on a ${status} match with no change, with no Demonstration label`, async () => {
			await show(null, status);
			await expect.element(page.getByRole('region', { name: 'Your rating' })).toBeVisible();
			const line = page.getByTestId('match-rating');
			await expect.element(line).toHaveTextContent(words);
			expect(line.element().className).not.toMatch(/text-(success|danger)/);
			await expect.element(page.getByText('Demonstration')).not.toBeInTheDocument();
		});
	}

	it('draws nothing for someone who did not play in the match', async () => {
		const screen = await render(MatchRatingChange, {
			match: sampleMatch({ status: 'disputed', ratingChange: null })
		});
		expect(screen.container.textContent?.trim()).toBe('');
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
