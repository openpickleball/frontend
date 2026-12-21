/**
 * A player page in Simple view (frontend#762) for an account with no player of its own: no way to
 * compare is offered, as the standard page offers Compare only to a player. Review round 1,
 * finding C. A made-up player.
 */
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { openPlayer, owner } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

describe('a Simple player page for an account with no player', () => {
	it('does not offer to compare records', async () => {
		await openPlayer({}, owner('ready', false, { viewer: null }));
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Use the standard view', exact: true }))
			.toBeVisible();
		expect(page.getByText(/To compare your record/).elements()).toHaveLength(0);
	});

	it('offers it to a player', async () => {
		await openPlayer();
		await expect
			.element(page.getByText('To compare your record with Tamsin Vale, use the standard view.'))
			.toBeVisible();
	});
});
