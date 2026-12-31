/** The welcome at a player's link (frontend#897) and a club's (frontend#993). */
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ProfileWelcome from './profile-welcome.svelte';

it.each([
	['player', 'Player profiles are only for signed-in players.'],
	['club', 'Club pages are only for signed-in players.']
] as const)(
	'at the link of a %s, says what OPEN is, what is true today, and gives both ways on',
	async (kind, line) => {
		const screen = await render(ProfileWelcome, {
			page: kind,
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
			`${line} Create an account or sign in to go on.`,
			'Today every rating in the app is a pilot rating, and it can change as we refine the system. Matches are permanent, even if you delete your account.'
		]);
		const link = (name: string) => screen.getByRole('link', { name, exact: true });
		await expect.element(link('Create account')).toHaveAttribute('href', '/account/signup?next=b');
		await expect.element(link('Sign in')).toHaveAttribute('href', '/account/login?next=a');
		expect(document.title).toBe('Welcome · OPEN Pickleball');
	}
);
