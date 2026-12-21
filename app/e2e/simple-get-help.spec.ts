import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { HELP_EMAIL } from '../src/lib/ui/help';
import { expectNoAxeViolations, signIn } from './helpers';

// Get help in Simple view (frontend#763) on the mock build, where Simple view is offered before
// the release. The copy uses the real clipboard, with permission granted.

test('Get help opens from Simple Home, writes an email and copies the address', async ({
	page,
	context
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: /^Hello/ })).toBeFocused();

	await page.getByRole('link', { name: 'Get help', exact: true }).click();
	await expect(page).toHaveURL('/help');
	await expect(page).toHaveTitle('Get help · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Get help' })).toBeFocused();
	await expect(
		page.getByRole('link', { name: 'Write an email to OPEN', exact: true })
	).toHaveAttribute('href', `mailto:${HELP_EMAIL}?subject=Player%20help`);

	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const copy = page.getByRole('button', { name: 'Copy the email address', exact: true });
	await copy.click();
	const copied = page.getByRole('button', { name: 'Email address copied', exact: true });
	await expect(copied).toBeVisible();
	await expect(copied).toBeFocused();
	await expect(page.getByRole('status').filter({ hasText: 'Email address copied.' })).toHaveCount(
		1
	);
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(HELP_EMAIL);

	await expectNoAxeViolations(page);

	await page.getByRole('link', { name: 'Back to Home', exact: true }).click();
	await expect(page).toHaveURL('/');
});

test('Get help with Simple view off lands on Settings', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/help');
	await expect(page).toHaveURL('/settings');
});
