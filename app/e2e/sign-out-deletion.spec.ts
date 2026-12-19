import type { Page } from '@playwright/test';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { accountRow, openAccountMenu, openFromNav, signIn } from './helpers';

// Deleting the account and signing out hold each other (frontend#652), whichever page the button is
// on, and say so. Made-up players only.

/** From now on a call that ends with `path` gets its answer only after `release`. */
async function slow(page: Page, path: string) {
	await page.evaluate((end) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			if (request.method === 'DELETE' && request.url.endsWith(end)) {
				document.documentElement.dataset.waiting = 'yes';
				await new Promise<void>((resolve) => {
					addEventListener('made-up-release', () => resolve(), { once: true });
				});
			}
			return real(request);
		};
	}, path);
	return {
		sent: () => expect(page.locator('html')).toHaveAttribute('data-waiting', 'yes'),
		release: () => page.evaluate(() => dispatchEvent(new Event('made-up-release')))
	};
}

async function openDialog(page: Page) {
	await page.getByRole('button', { name: /Delete your account/ }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
	await dialog.getByLabel('Type delete to confirm').fill('delete');
	return dialog.getByRole('button', { name: 'Delete account' });
}

test('Delete account is held while a sign out is out', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openFromNav(page, 'Settings');
	const confirm = await openDialog(page);
	const call = await slow(page, '/auth/session');
	await expect(confirm).toBeEnabled();
	// Signing out from behind the dialog, as a press just before it opened would.
	await page
		.getByRole('main')
		.getByRole('button', { name: 'Sign out', exact: true, includeHidden: true })
		.evaluate((button: HTMLElement) => button.click());
	await call.sent();
	await expect(confirm).toHaveAttribute('aria-disabled', 'true');
	await call.release();
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(page.getByText('Your account was deleted.')).toHaveCount(0);
});

test('Sign out is held everywhere while a deletion is out, after the back button too', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openFromNav(page, 'Settings');
	await (await openDialog(page)).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
	const call = await slow(page, '/accounts/me');
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await call.sent();
	await page.goBack();
	await expect(page).toHaveURL('/');
	await openAccountMenu(page);
	await expect(accountRow(page, 'Sign out')).toBeDisabled();
	await call.release();
	await expect(page.getByText('Your account was deleted.')).toBeVisible();
	await expect(page).toHaveURL('/account/login');
});
