/** The welcome at a player's link once the pilot is open (frontend#911): nothing is erased any more. */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ProfileWelcome from './profile-welcome.svelte';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

it('says that ratings are pilot ratings, and nothing about erasing accounts', async () => {
	await render(ProfileWelcome, { loginHref: '/account/login', signupHref: '/account/signup' });
	const text = [...document.querySelectorAll('[data-slot="card"] p')].map((p) =>
		p.textContent?.replace(/\s+/g, ' ').trim()
	);
	expect(text).toEqual([
		'OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no ads.',
		'Player profiles are only for signed-in players. Create an account or sign in to go on.',
		'Today every rating in the app is a pilot rating, and it can change as we refine the system.'
	]);
});
