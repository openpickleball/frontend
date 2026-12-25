/** The welcome at a player's link (frontend#897). */
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ProfileWelcome from './profile-welcome.svelte';

it('says what OPEN is, what is true today, and gives both ways on', async () => {
	const screen = await render(ProfileWelcome, {
		loginHref: '/account/login?next=a',
		signupHref: '/account/signup?next=b'
	});
	await expect
		.element(screen.getByRole('heading', { level: 1, name: 'Welcome to OPEN' }))
		.toBeVisible();
	const text = [...document.querySelectorAll('[data-slot="card"] p')].map((p) =>
		p.textContent?.replace(/\s+/g, ' ').trim()
	);
	expect(text).toEqual([
		'OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no ads.',
		'Player profiles are only for signed-in players. Create an account or sign in to go on.',
		"Today every rating in the app is a pilot rating, and it can change as we refine the system. We'll erase all accounts and matches before OPEN's pilot opens, so you'll need to sign up again then."
	]);
	const link = (name: string) => screen.getByRole('link', { name, exact: true });
	await expect.element(link('Create account')).toHaveAttribute('href', '/account/signup?next=b');
	await expect.element(link('Sign in')).toHaveAttribute('href', '/account/login?next=a');
	expect(document.title).toBe('Welcome · OPEN Pickleball');
});
