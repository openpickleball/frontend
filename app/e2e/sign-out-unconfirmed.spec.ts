import type { Page } from '@playwright/test';
import { AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { accountRow, loseSignOut, openAccountMenu, openFromNav, signIn } from './helpers';

// A sign out the backend did not confirm never looks signed out (frontend#652), from each place a
// player signs out. Made-up accounts only.

async function expectUnconfirmed(page: Page) {
	await expect(
		page.getByRole('alert').filter({ hasText: "We couldn't confirm that you're signed out." })
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Try signing out again' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
}

for (const width of [412, 1280]) {
	test(`the account menu says when a sign out was lost (${width}px)`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await loseSignOut(page);
		await openAccountMenu(page);
		await accountRow(page, 'Sign out').click();
		await expectUnconfirmed(page);
	});
}

test('Settings says when a sign out was lost', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openFromNav(page, 'Settings');
	await loseSignOut(page);
	await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).click();
	await expectUnconfirmed(page);
});

test('the updated terms notice says when a sign out was lost', async ({ page }) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	await loseSignOut(page);
	await page.getByTestId('agreements-notice').getByRole('button', { name: 'Sign out' }).click();
	await expectUnconfirmed(page);
});
