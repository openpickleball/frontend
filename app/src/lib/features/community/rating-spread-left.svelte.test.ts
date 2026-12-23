/**
 * The rating spread asks for no ratings once the player is gone (frontend#792): their code can
 * arrive after a sign out, a deletion or an expiry is over, or after they left the page. A made-up
 * player.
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

it.each<[string, (unmount: () => Promise<void>) => void | Promise<void>]>([
	[
		'a sign out',
		() => {
			session.beginSignOut();
			session.apply({ status: 'signed_out' });
			session.endSignOut();
		}
	],
	[
		'an account deletion',
		() => {
			session.deleting = true;
			session.markDeleted();
			session.deleting = false;
		}
	],
	['an expiry', () => void session.expire(session.mark())],
	['leaving the page', (unmount) => unmount()]
])('sends no request for the ratings when the code arrives after %s', async (_, leave) => {
	const code = Promise.withResolvers<string | null>();
	const readCode = vi.fn(() => code.promise);
	const readRatings = vi.fn(async () => null);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(RatingSpreadSection, {
		format: 'doubles',
		fetch: async () => toRatingSpreads(COMMUNITY_INSIGHTS),
		readCode,
		readRatings
	});
	await expect.element(section()).toBeVisible();
	await expect.poll(() => readCode.mock.calls.length).toBe(1);

	await leave(async () => screen.unmount());
	code.resolve('P-4RWN-8TQ3');
	// Long enough for the answer to be taken.
	await new Promise((done) => setTimeout(done, 50));
	expect(readRatings).not.toHaveBeenCalled();
});
