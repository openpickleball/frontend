import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNavCurrent, navLinks, openFromNav, signIn } from './helpers';

// "Become an organizer" (#424): a player who is not a member starts from Settings, creates an
// organizer by keyboard, and has Organize as its admin. Made-up names only.
test('a player creates an organizer from Settings, by keyboard', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	// Not a member yet: no Organize in the nav.
	await expect((await navLinks(page)).getByRole('link', { name: 'Organize' })).toHaveCount(0);

	await openFromNav(page, 'Settings');
	const row = page.getByRole('link', { name: /Become an organizer/ });
	await row.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/organizer\/new$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Become an organizer' })).toBeVisible();
	// The page belongs to Settings: the account button looks current, and Organize does not.
	await expectNavCurrent(page, 'Settings');

	// An empty name is caught before anything is sent.
	await page.getByLabel('Organizer name').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByText('Enter a name for the organizer.')).toBeVisible();

	await page.keyboard.type('Saltmarsh Open Play');
	await page.keyboard.press('Enter');
	// The new organizer is unverified, so the next step is its application. A player without
	// two-factor is asked to turn it on first.
	await expect(page).toHaveURL(/\/organizer\/verification\/G-MOCK-0001$/);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Apply for verification' })
	).toBeVisible();
	await expect((await navLinks(page)).getByRole('link', { name: 'Organize' })).toBeVisible();
});
