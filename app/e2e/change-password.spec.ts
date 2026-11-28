import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { BREACHED_PASSWORD_MESSAGE } from '../src/lib/features/auth/password-rules';
import { BREACHED_PASSWORDS } from '../src/lib/mocks/store';
import { signIn, signOut, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. The mock gives player@example.com two made-up sessions on
// other devices (OTHER_SESSIONS in src/lib/mocks/fixtures.ts). Each test has its own mock state.

const NEW_PASSWORD = 'a-fresh-mock-pass-42';

/** Press Tab until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 30; i++) {
		await page.keyboard.press('Tab');
		if (await target.evaluate((el) => el === document.activeElement)) break;
	}
	await expect(target).toBeFocused();
}

/** Tab to a field, clear it and type into it, with the keyboard only. */
async function typeInto(page: Page, field: Locator, text: string) {
	await tabTo(page, field);
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.press('Backspace');
	await page.keyboard.type(text);
}

function fields(page: Page) {
	return {
		current: page.getByLabel('Current password', { exact: true }),
		next: page.getByLabel('New password', { exact: true }),
		confirm: page.getByLabel('Confirm new password', { exact: true })
	};
}

/** Fill the three fields from the top of the page and press Enter in the last one. */
async function submitChange(page: Page, current: string, next: string, confirm: string) {
	const { current: a, next: b, confirm: c } = fields(page);
	await page.getByRole('heading', { level: 1 }).focus();
	await typeInto(page, a, current);
	await typeInto(page, b, next);
	await typeInto(page, c, confirm);
	await page.keyboard.press('Enter');
}

test('changes the password from Profile with the keyboard, then signs in with the new one', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile');
	const row = page.getByRole('main').getByRole('link', { name: /^Password and security/ });
	await tabTo(page, row);
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(/\/profile\/security$/);
	await expect(page).toHaveTitle('Password and security · OPEN Pickleball');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Password and security' })
	).toBeVisible();
	await expect(page.getByRole('main').getByRole('link', { name: 'Profile' })).toHaveAttribute(
		'href',
		'/profile'
	);
	await expect(
		page
			.getByRole('navigation', { name: 'Main' })
			.filter({ visible: true })
			.getByRole('link', { name: 'Profile' })
	).toHaveAttribute('aria-current', 'page');
	const main = page.getByRole('main');
	await expect(main.getByRole('link', { name: /^Two-factor authentication/ })).toHaveAttribute(
		'href',
		'/profile/two-factor'
	);

	const { current, next, confirm } = fields(page);

	// The new passwords don't match: nothing is sent.
	await submitChange(page, MOCK_PASSWORD, NEW_PASSWORD, 'not-the-same-one-1');
	await expect(page.getByText("The new passwords don't match.")).toBeVisible();
	await expect(confirm).toBeFocused();

	// A wrong current password.
	await submitChange(page, 'not-the-password', NEW_PASSWORD, NEW_PASSWORD);
	await expect(page.getByText('Please type your current password.')).toBeVisible();
	await expect(current).toBeFocused();

	// A breached new password.
	await submitChange(page, MOCK_PASSWORD, BREACHED_PASSWORDS[0], BREACHED_PASSWORDS[0]);
	await expect(page.getByText(BREACHED_PASSWORD_MESSAGE)).toBeVisible();
	await expect(next).toBeFocused();

	// A good change: the fields clear, and the status takes focus.
	await submitChange(page, MOCK_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);
	const status = page
		.getByRole('status')
		.filter({ hasText: 'Password changed. Your other signed-in devices were signed out.' });
	await expect(status).toBeVisible();
	await expect(page.locator(':focus')).toContainText('Password changed.');
	for (const field of [current, next, confirm]) await expect(field).toHaveValue('');

	// Follow the link: this device is the only one left.
	await tabTo(page, status.getByRole('link', { name: 'Signed-in devices' }));
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/account\/sessions$/);
	await expect(page.getByTestId('session-row')).toHaveCount(1);
	await expect(page.getByTestId('session-row').first()).toContainText('This device');

	// Sign out: the old password no longer works, the new one does.
	await page.goto('/');
	await signOut(page);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByText("That email and password don't match.")).toBeVisible();
	await submitSignIn(page, VERIFIED_EMAIL, NEW_PASSWORD);
	await expect(page).toHaveURL(/\/$/);
});

test('fits a phone screen with no sideways scroll', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/security');
	await expect(page.getByLabel('Confirm new password', { exact: true })).toBeVisible();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('sends a signed-out visitor to sign in and back', async ({ page }) => {
	await page.goto('/profile/security');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fprofile%2Fsecurity$/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/profile\/security$/);
});
