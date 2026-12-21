import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import ShareRatingDialog from './share-rating-dialog.svelte';
import { CARD_HEIGHT, CARD_WIDTH, cardSpec, drawCard, readCardColors } from './share-card.js';
import type { Rating } from './types.js';

const rating: Rating = {
	format: 'doubles',
	value: 3.62,
	reliability: 40,
	reliabilityLevel: 'building',
	importedReliability: null,
	established: false,
	demonstration: true,
	updatedAt: '2026-11-15T09:00:00Z',
	matchesPlayed: 12,
	lastPlayed: '2026-11-02'
};

function stubShare(canShare: boolean) {
	const share = vi.fn(async () => {});
	Object.defineProperty(navigator, 'canShare', {
		configurable: true,
		value: canShare ? () => true : undefined
	});
	Object.defineProperty(navigator, 'share', {
		configurable: true,
		value: canShare ? share : undefined
	});
	return share;
}

afterEach(() => {
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
	Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});

describe('ShareRatingDialog', () => {
	it('names the entry with the format and opens a dialog with the picture', async () => {
		stubShare(false);
		const screen = await render(ShareRatingDialog, { rating, name: 'Riley Marsh' });
		await screen.getByRole('button', { name: 'Share your Doubles rating' }).click();
		await expect
			.element(page.getByRole('dialog', { name: 'Share your Doubles rating' }))
			.toBeVisible();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName(
				'Doubles rating 3.62. Reliability: Building. Demonstration rating. openpb.org'
			);
		await expect.element(page.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
	});

	it('shows only Save picture, as the filled button, without a share sheet', async () => {
		stubShare(false);
		const screen = await render(ShareRatingDialog, { rating, name: 'Riley Marsh' });
		await screen.getByRole('button', { name: 'Share your Doubles rating' }).click();
		await expect.element(page.getByRole('button', { name: 'Save picture' })).toBeVisible();
		expect(page.getByRole('button', { name: 'Share', exact: true }).elements()).toHaveLength(0);
	});

	it('offers Share beside Save picture when the browser can share a file', async () => {
		stubShare(true);
		const screen = await render(ShareRatingDialog, { rating, name: null });
		await screen.getByRole('button', { name: 'Share your Doubles rating' }).click();
		await expect.element(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Save picture' })).toBeVisible();
	});

	it('has no name switch when the player has no name to show', async () => {
		stubShare(false);
		const screen = await render(ShareRatingDialog, { rating, name: null });
		await screen.getByRole('button', { name: 'Share your Doubles rating' }).click();
		expect(page.getByRole('switch').elements()).toHaveLength(0);
	});
});

describe('drawCard', () => {
	it('paints a 1080 x 1350 picture that is not blank', () => {
		const canvas = document.createElement('canvas');
		canvas.width = CARD_WIDTH;
		canvas.height = CARD_HEIGHT;
		const ctx = canvas.getContext('2d')!;
		// The test page has no theme CSS, so the colors are given.
		const colors = {
			primary: 'rgb(247, 243, 232)',
			secondary: 'rgb(23, 21, 15)',
			muted: 'rgb(77, 73, 63)',
			line: 'rgb(216, 209, 191)',
			confirmed: 'rgb(59, 92, 18)',
			warning: 'rgb(180, 83, 9)'
		};
		drawCard(
			ctx,
			cardSpec({ format: 'doubles', value: 3.62, level: 'reliable', name: null }),
			colors
		);
		const { data } = ctx.getImageData(0, 0, CARD_WIDTH, CARD_HEIGHT);
		const first = [data[0], data[1], data[2]];
		let different = 0;
		for (let i = 0; i < data.length; i += 4 * 97) {
			if (data[i] !== first[0] || data[i + 1] !== first[1] || data[i + 2] !== first[2]) different++;
		}
		expect(different).toBeGreaterThan(200);
		expect(canvas.toDataURL('image/png').startsWith('data:image/png')).toBe(true);
	});

	it('reads the colors of the theme on screen', () => {
		const colors = readCardColors();
		for (const value of Object.values(colors)) expect(value).toMatch(/^(rgb|color)\(/);
	});
});
