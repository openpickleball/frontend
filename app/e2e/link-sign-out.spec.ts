import type { Page } from '@playwright/test';
import {
	LINK_HANDLES,
	MINOR_PLAYER,
	MOCK_PASSWORD,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// Signing out on the link pages (frontend#520), and who may link. Made-up players and platforms only.

const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D';
const LOGIN = `/account/login?next=${encodeURIComponent(AUTHORIZE)}`;
const CONSENT = `/link/consent?request=${LINK_HANDLES.platform}`;
const UNSURE = "We couldn't confirm that you're signed out.";

const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
const again = (page: Page) => page.getByRole('button', { name: 'Try signing out again' });

/** Lose the sign-out call, until `back` is called. The mock's service worker answers the rest. */
async function loseSignOut(page: Page) {
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const method = input instanceof Request ? input.method : init?.method;
			if (method === 'DELETE') throw new TypeError('made-up lost connection');
			return real(input, init);
		};
		addEventListener('made-up-online', () => (window.fetch = real), { once: true });
	});
	return () => page.evaluate(() => dispatchEvent(new Event('made-up-online')));
}

test('a lost sign-out on the consent page does not say it worked', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await expect(signOut(page)).toBeVisible();
	const back = await loseSignOut(page);
	await signOut(page).click();
	await expect(page.getByRole('alert').filter({ hasText: UNSURE })).toBeFocused();
	await expect(page).toHaveURL('/link/consent');
	await expect(page.getByText("You're signed out.", { exact: true })).toHaveCount(0);
	await back();
	await again(page).click();
	await expect(page.getByText("You're signed out.", { exact: true })).toBeVisible();
	// The backend agrees: the next visit asks for a sign in.
	await page.goto('/matches');
	await expect(page).toHaveURL(/\/account\/login/);
});

test('signing out on the Continue page signs the next player in to the same request', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(LOGIN);
	await expect(page.getByRole('main').getByText('Tamsin Vale')).toBeVisible();
	const back = await loseSignOut(page);
	await signOut(page).click();
	await expect(page.getByText(UNSURE)).toBeVisible();
	await expect(page).toHaveURL(/\/link\/continue\?next=/);
	await back();
	await again(page).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	expect(new URL(page.url()).searchParams.get('next')).toBe(AUTHORIZE);
});

test('a player aged 13 to 17 can link their account', async ({ page }) => {
	await page
		.context()
		.route(/^https:\/\/[a-z-]+\.example\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>Platform</title><h1>Platform</h1>' })
		);
	await signIn(page, MINOR_PLAYER.accountEmail, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await page.getByRole('button', { name: 'Allow', exact: true }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Platform', exact: true })
	).toBeVisible();
});
