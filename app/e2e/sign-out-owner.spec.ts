import type { Page } from '@playwright/test';
import { LINK_HANDLES, MOCK_KEYS, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { loseSignOut, signIn } from './helpers';

// Leaving for another page while a sign out is still under way, and then it works (frontend#652).
// It ends where the press was going, not where the player is by then. Made-up players and keys only.

const SIGN_OUT = '/account/sign-out';
const INVITE = `/organizer/invites/${MOCK_KEYS.organizerInvite}`;
const nextOf = (next: string) => `?next=${encodeURIComponent(next)}`;

const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });
const unsure = (page: Page) => alert(page, "We couldn't confirm that you're signed out.");
const still = (page: Page) => alert(page, "You're still signed in.");
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
const wordmark = (page: Page) =>
	page.getByRole('banner').getByRole('link', { name: /OPEN/ }).first();

/** The backend gets the next sign out only after `release`, and then it works. */
async function slowSignOut(page: Page) {
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const method = input instanceof Request ? input.method : init?.method;
			if (method === 'DELETE') {
				await new Promise<void>((resolve) => {
					addEventListener('made-up-release', () => resolve(), { once: true });
				});
			}
			return real(input, init);
		};
	});
	return () => page.evaluate(() => dispatchEvent(new Event('made-up-release')));
}

test('a try that works after the player left the consent page says so there', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/link/consent?request=${LINK_HANDLES.platform}`);
	await expect(signOut(page)).toBeVisible();
	const back = await loseSignOut(page);
	await signOut(page).click();
	await expect(unsure(page)).toBeFocused();
	await back();
	const release = await slowSignOut(page);
	await page.getByRole('button', { name: 'Try signing out again' }).click();
	await wordmark(page).click();
	await expect(page).toHaveURL(SIGN_OUT);
	await release();
	await expect(page.getByText("You're signed out.", { exact: true })).toBeVisible();
	await expect(page).toHaveURL('/link/consent');
	await expect(page.getByText('Loading…')).toHaveCount(0);
	await page.goto('/matches');
	await expect(page).toHaveURL(/\/account\/login/);
});

for (const [name, leave] of [
	['the wordmark', wordmark],
	['Stay signed in', (page: Page) => page.getByRole('link', { name: 'Stay signed in' })]
] as const) {
	test(`a try that works after ${name} keeps the invite for the next sign in`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(`${SIGN_OUT}${nextOf(INVITE)}`);
		await expect(still(page)).toBeVisible();
		const release = await slowSignOut(page);
		await signOut(page).click();
		await leave(page).click();
		await expect(page).toHaveURL('/');
		await release();
		await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
		await expect(page).toHaveURL(`/account/login${nextOf(INVITE)}`);
	});
}
