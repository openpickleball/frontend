/**
 * A Simple player page for an unknown code (frontend#764): the not-found h1 takes focus when it
 * shows, as every Simple page's h1 does, so a screen reader starts at the title. Made-up codes.
 */
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { openPlayer } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

describe('a Simple player page for a player who is not there', () => {
	it('moves focus to the not-found title', async () => {
		(document.activeElement as HTMLElement | null)?.blur();
		await openPlayer({ profile: null });
		const title = page.getByRole('heading', { level: 1, name: "We couldn't find this page" });
		await expect.element(title).toBeVisible();
		await expect.element(title).toHaveFocus();
	});

	it('leaves focus where it is when something already has it', async () => {
		const outside = document.createElement('button');
		outside.textContent = 'Somewhere else';
		document.body.append(outside);
		outside.focus();
		try {
			await openPlayer({ profile: null });
			const title = page.getByRole('heading', { level: 1, name: "We couldn't find this page" });
			await expect.element(title).toBeVisible();
			expect(document.activeElement).toBe(outside);
		} finally {
			outside.remove();
		}
	});
});
