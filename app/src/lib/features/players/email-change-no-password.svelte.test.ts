/**
 * Changing the email of an account with no password (frontend#766): its player signs in with a
 * connected account, so no text says that they sign in with an address. Made-up data only.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';

const ME = 'fern@example.com';
const NEW = 'fern.new@example.net';

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

/** Every text of the page about the change: the form, the wait and the cancel. */
async function texts(passwordless: boolean) {
	session.apply({
		status: 'signed_in',
		email: ME,
		...(passwordless ? { passwordless: true as const } : {})
	});
	let pending: string | null = null;
	const open = () =>
		render(ProfileDetails, {
			deps: {
				fetchMyProfile: async () => ({
					displayName: 'Fern Mock',
					nameLocked: false,
					birthMonth: 3,
					birthYear: 1990,
					genderDivision: 'womens',
					city: 'Zorvale',
					region: 'Quenmarch',
					estimatedRating: null,
					picture: null,
					pictureUploadAllowed: false
				})
			},
			emailDeps: { fetchPending: async () => pending, cancel: async () => {} }
		});
	const first = await open();
	await page.getByRole('button', { name: 'Change email' }).click();
	const form = page.getByText(/^We'll send a link to the new address/);
	await expect.element(form).toBeVisible();
	const found = [form.element().textContent];
	await first.unmount();
	pending = NEW;
	await open();
	const wait = page.getByText(/^We sent a link to that address/);
	await expect.element(wait).toBeVisible();
	found.push(wait.element().textContent);
	await page.getByRole('button', { name: 'Cancel the change' }).click();
	const done = page.getByText(/^Change cancelled/);
	await expect.element(done).toBeVisible();
	found.push(done.element().textContent);
	return found.map((text) => text?.replace(/\s+/g, ' ').trim());
}

it('speaks of the address of the account to a player with no password', async () => {
	expect(await texts(true)).toEqual([
		"We'll send a link to the new address. Your account keeps its current address until you open it. When you do, we email your current address to say it changed, and your other devices stay signed in. We may ask you to confirm it's you first.",
		`We sent a link to that address. Open it to finish. Until then your account's address is still ${ME}.`,
		"Change cancelled. Your account's address is the same."
	]);
});

it('keeps its words for a player with a password', async () => {
	expect(await texts(false)).toEqual([
		"We'll send a link to the new address. You keep signing in with your current address until you open it. When you do, we email your current address to say your login changed, and your other devices stay signed in. We may ask you to confirm it's you first.",
		`We sent a link to that address. Open it to finish. Until then you still sign in with ${ME}.`,
		'Change cancelled. You still sign in with the same address.'
	]);
});
