import { AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { accountRow, openAccountMenu, signIn } from './helpers';

// With no connection at all, the code of the sign-out page can't be loaded either (frontend#652).
// This build has no app shell worker, as a browser on its first visit. Made-up accounts only.

const UNSURE = "We couldn't confirm that you're signed out.";

test('the account menu says that a sign out is not confirmed with no connection', async ({
	page,
	context
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.waitForLoadState('networkidle');
	await context.setOffline(true);
	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
	await expect(page.getByRole('alert').filter({ hasText: UNSURE })).toBeVisible();
	await context.setOffline(false);
	await page.getByRole('button', { name: 'Try signing out again' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
});

test('the terms notice says so too, right after a page load', async ({ page, context }) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	await page.goto('/players');
	const notice = page.getByTestId('agreements-notice');
	await expect(notice).toBeVisible();
	await page.waitForLoadState('networkidle');
	await context.setOffline(true);
	await notice.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('alert').filter({ hasText: UNSURE })).toBeVisible();
});
