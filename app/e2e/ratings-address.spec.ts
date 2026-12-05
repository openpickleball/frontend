import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The Ratings tab and Rating history keep the format picked in the address (frontend#408), so
// browser Back to either opens on it. Runs against PUBLIC_API_MOCK=all, signed in as
// player@example.com (Tamsin Vale, made up).

const picker = (page: Page) => page.getByTestId('format-picker');
const singles = (page: Page) => picker(page).getByRole('radio', { name: 'Singles' });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('Back to the Ratings tab keeps the format picked on it', async ({ page }) => {
	await page.goto('/ratings');
	await expect(picker(page)).toBeVisible();
	await singles(page).click();
	await expect(page).toHaveURL(/\/ratings\?format=singles$/);

	await page.getByRole('link', { name: 'See what changed each rating' }).click();
	await expect(page).toHaveURL(/\/ratings\/history\?format=singles$/);
	await expect(page.getByTestId('history-format')).toHaveText('Singles');

	await page.goBack();
	await expect(page).toHaveURL(/\/ratings\?format=singles$/);
	await expect(singles(page)).toBeChecked();
});

test('Back from another tab keeps the format picked on the Ratings tab', async ({ page }) => {
	await page.goto('/ratings');
	await expect(picker(page)).toBeVisible();
	await singles(page).click();
	await expect(page).toHaveURL(/\/ratings\?format=singles$/);

	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Matches' })
		.click();
	await expect(page).toHaveURL(/\/matches$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/ratings\?format=singles$/);
	await expect(singles(page)).toBeChecked();
});
