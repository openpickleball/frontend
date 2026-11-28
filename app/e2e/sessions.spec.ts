import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. The mock gives player@example.com two made-up sessions on
// other devices (OTHER_SESSIONS in src/lib/mocks/fixtures.ts). Each test has its own mock state.

/** Press Tab until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 30; i++) {
		await page.keyboard.press('Tab');
		if (await target.evaluate((el) => el === document.activeElement)) break;
	}
	await expect(target).toBeFocused();
}

test('the link from the new sign-in email signs in, then ends one session and the rest', async ({
	page
}) => {
	// The link in the email, opened while signed out: sign in, then back to the page.
	await page.goto('/account/sessions');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Fsessions$/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/account\/sessions$/);
	await expect(page).toHaveTitle('Signed-in devices · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Signed-in devices' })).toBeVisible();

	// A settings page: the nav and the back link to Profile.
	await expect(
		page.getByRole('navigation', { name: 'Main' }).filter({ visible: true })
	).toBeVisible();
	const back = page.getByRole('main').getByRole('link', { name: 'Profile' });
	await expect(back).toHaveAttribute('href', '/profile');
	// The nav marks Profile as the current page, as on the other settings pages.
	await expect(
		page
			.getByRole('navigation', { name: 'Main' })
			.filter({ visible: true })
			.getByRole('link', { name: 'Profile' })
	).toHaveAttribute('aria-current', 'page');

	const rows = page.getByTestId('session-row');
	await expect(rows).toHaveCount(3);
	await expect(rows.first()).toContainText('This device');
	await expect(rows.filter({ hasText: 'Safari on iPhone' })).toContainText(
		'IP address 198.51.100.24'
	);
	await expect(rows.filter({ hasText: 'Firefox on Windows' })).toContainText(
		'Signed in 5 hours ago'
	);

	// Keyboard only: Tab to one sign out, press Enter.
	const iphone = page.getByRole('button', { name: /^Sign out Safari on iPhone/ });
	await tabTo(page, iphone);
	await page.keyboard.press('Enter');
	await expect(page.getByText('Signed out of Safari on iPhone.')).toBeVisible();
	await expect(rows).toHaveCount(2);

	// Then every other one.
	const all = page.getByRole('button', { name: 'Sign out of all other devices' });
	await tabTo(page, all);
	await page.keyboard.press('Enter');
	await expect(page.getByText('Signed out of 1 other device.')).toBeVisible();
	await expect(rows).toHaveCount(1);
	await expect(page.getByText('This is the only device signed in to your account.')).toBeVisible();

	// The backend's list says the same after a reload, and this device is still signed in.
	await page.reload();
	await expect(page).toHaveURL(/\/account\/sessions$/);
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText('This device');
});

test('fits a phone screen with no sideways scroll', async ({ page }) => {
	await page.goto('/account/sessions');
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('session-row')).toHaveCount(3);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
