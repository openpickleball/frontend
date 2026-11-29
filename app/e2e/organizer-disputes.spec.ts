import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '../src/lib/mocks/fixtures';
import { submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, on a phone. The mock manager (two-factor on, a Larkspur
// member) plays in none of the made-up Event match's teams, so it may settle its dispute.

/** Sign in as an account with two-factor on, through the code step. */
async function signInWithCode(page: Page, email: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

/** The manager has no player yet, so the app asks for the details once (made-up ones). */
async function finishProfile(page: Page) {
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill('1990');
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Last name').fill('Mock');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
}

const disputes = (page: Page) => page.getByRole('region', { name: 'Disputes to settle' });

test('a manager opens a dispute from the organizer area and confirms it with the keyboard only', async ({
	page
}) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await finishProfile(page);
	await page.goto('/organizer');
	await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();

	const row = disputes(page).getByRole('list', { name: 'Disputes to settle' }).getByRole('link');
	await expect(row).toHaveCount(1);
	await row.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-/);

	const settle = page.getByRole('region', { name: 'Settle this dispute' });
	await expect(settle).toBeVisible();
	await expect(page.getByRole('region', { name: 'Event organizer' })).toHaveCount(0);
	await settle.getByRole('button', { name: 'Confirm or void' }).focus();
	await page.keyboard.press('Enter');

	const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
	await expect(dialog).toBeVisible();
	const confirm = dialog.getByRole('radio', { name: /Confirm the score/ });
	await expect(confirm).toBeFocused();
	// A blank reason is refused, and focus goes to the field.
	await page.keyboard.press('Space');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(dialog.getByRole('button', { name: 'Settle the dispute' })).toBeFocused();
	await page.keyboard.press('Enter');
	const reason = dialog.getByRole('textbox', { name: 'Reason' });
	await expect(dialog.getByText('Enter a reason.')).toBeVisible();
	await expect(reason).toBeFocused();

	await page.keyboard.type('Checked the score sheet with both teams.');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(dialog.getByRole('button', { name: 'Settle the dispute' })).toBeFocused();
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByText('Dispute settled. The match counts.')).toBeVisible();
	await expect(disputes(page).getByText('No disputes to settle')).toBeVisible();
	// The page fits a phone: no sideways scroll.
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
