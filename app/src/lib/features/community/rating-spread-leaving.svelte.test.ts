/**
 * While the player is leaving, the rating spread waits for their rating and says so (frontend#792).
 * It has not failed, and a Try again could not work. A made-up player.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import RatingSpreadSection from './rating-spread.svelte';
import { toRatingSpreads } from './rating-spread.js';

const section = () => page.getByRole('region', { name: 'How ratings are spread' });

afterEach(async () => {
	await cleanup();
	session.reset();
});

it.each([
	['a sign out', () => session.beginSignOut()],
	['an account deletion', () => (session.deleting = true)]
])('shows the chart and no failure when it opens during %s', async (_, begin) => {
	const readRatings = vi.fn(async () => null);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	begin();
	await render(RatingSpreadSection, {
		format: 'doubles',
		fetch: async () => toRatingSpreads(COMMUNITY_INSIGHTS),
		readCode: async () => 'P-4RWN-8TQ3',
		readRatings
	});
	await expect.element(section().getByTestId('rating-spread')).toBeVisible();
	expect(section().getByRole('button', { name: 'Try again' }).elements()).toHaveLength(0);
	expect(section().element().textContent).not.toContain("didn't load");
	await expect.element(section().getByRole('status')).toHaveTextContent('Loading your rating…');
	expect(readRatings).not.toHaveBeenCalled();
});
