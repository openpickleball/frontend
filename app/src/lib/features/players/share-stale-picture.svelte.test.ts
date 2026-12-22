import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import ShareRatingDialog from './share-rating-dialog.svelte';
import type { Rating } from './types.js';

// The name switch redraws the picture, and encoding it takes time. Until the new picture is
// ready, neither button may use the one from before: it can hold a name just turned off.

const rating: Rating = {
	format: 'doubles',
	value: 3.62,
	reliability: 40,
	reliabilityLevel: 'building',
	established: false,
	demonstration: true,
	updatedAt: '2026-11-15T09:00:00Z',
	matchesPlayed: 12,
	lastPlayed: '2026-11-02',
	percentile: null
};

// The browser can take seconds to encode a picture on a busy machine.
const WAIT = { timeout: 10_000 };
const encode = HTMLCanvasElement.prototype.toBlob;
let encoded = 0;
/** While set, a picture is not encoded until it is called. */
let held: (() => void)[] | null = null;
const share = vi.fn(async () => {});
const saved = vi.fn();

beforeEach(() => {
	encoded = 0;
	held = null;
	share.mockClear();
	saved.mockClear();
	vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
		this: HTMLCanvasElement,
		done,
		type
	) {
		const start = () =>
			encode.call(
				this,
				(blob) => {
					done(blob);
					encoded += 1;
				},
				type
			);
		if (held) held.push(start);
		else start();
	});
	// Save picture presses a link, which would start a real download.
	vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
		this: HTMLAnchorElement
	) {
		saved(this.download);
	});
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
	Object.defineProperty(navigator, 'share', { configurable: true, value: share });
});

afterEach(async () => {
	await cleanup();
	vi.restoreAllMocks();
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
	Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});

const card = () => page.getByTestId('share-card');
const button = (id: 'share-button' | 'save-button') => page.getByTestId(id);
/** Pressed in the page, because a click waits for a button with `aria-disabled`. */
const press = (id: 'share-button' | 'save-button') =>
	(button(id).element() as HTMLButtonElement).click();

/** Open the dialog and turn the name on, with its picture ready to share. */
async function openWithName() {
	const screen = await render(ShareRatingDialog, { rating, name: 'Riley Marsh' });
	await screen.getByRole('button', { name: 'Share your Doubles rating' }).click();
	await expect.poll(() => encoded, WAIT).toBe(1);
	await page.getByRole('switch', { name: 'Show my name' }).click();
	await expect.poll(() => encoded, WAIT).toBe(2);
	await expect.element(button('save-button')).toHaveAttribute('aria-disabled', 'false');
}

describe('the picture from before the name switch moved', () => {
	it.each([
		['share-button', share],
		['save-button', saved]
	] as const)('is not used by the %s, which waits for the new one', async (id, used) => {
		await openWithName();
		held = [];
		await page.getByRole('switch', { name: 'Show my name' }).click();
		await expect.element(card()).not.toHaveAccessibleName(/Riley Marsh/);
		await expect.poll(() => held?.length, WAIT).toBe(1);

		press(id);
		expect(used).not.toHaveBeenCalled();
		await expect.element(button(id)).toHaveAttribute('aria-disabled', 'true');

		held![0]();
		await expect.element(button(id)).toHaveAttribute('aria-disabled', 'false');
		press(id);
		await expect.poll(() => used.mock.calls.length, WAIT).toBe(1);
	});
});
