import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { mainNav, signIn } from './helpers';

// Review round 2, B1: the accept mounted the page again whenever any read was refused, the
// layout's own background reads too, so what the player had typed was gone. What the player
// typed survives the accept, and the screens that failed on the hold still load. Runs against
// PUBLIC_API_MOCK=all, with made-up accounts only.

const notice = (page: Page) => page.getByTestId('agreements-notice');

async function movePrivacyPolicy(page: Page) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(
			window as unknown as {
				__openMock: { moveAgreementVersion: (agreement: 'privacy_policy') => void };
			}
		).__openMock.moveAgreementVersion('privacy_policy')
	);
}

async function accept(page: Page) {
	await notice(page)
		.getByRole('checkbox', { name: /Privacy Policy/ })
		.check();
	await notice(page).getByRole('button', { name: 'Accept' }).click();
	await expect(notice(page)).toBeHidden();
}

test('the Create organizer form keeps what the player typed', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await movePrivacyPolicy(page);
	await page.goto('/organizer/new');
	await expect(notice(page)).toBeVisible();
	await page.getByLabel('Organizer name').fill('Saltmarsh Open Play');
	await accept(page);
	await expect(page.getByLabel('Organizer name')).toHaveValue('Saltmarsh Open Play');
});

test('the change password form keeps what the player typed', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await movePrivacyPolicy(page);
	await page.goto('/profile/security');
	await expect(notice(page)).toBeVisible();
	await page.getByLabel('Current password', { exact: true }).fill(MOCK_PASSWORD);
	await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
	await accept(page);
	await expect(page.getByLabel('Current password', { exact: true })).toHaveValue(MOCK_PASSWORD);
	await expect(page.getByLabel('New password', { exact: true })).toHaveValue('a-brand-new-pass-77');
});

test('Matches rows load after a mid-session accept', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await movePrivacyPolicy(page);
	await mainNav(page).getByRole('link', { name: 'Matches', exact: true }).click();
	await expect(notice(page)).toBeVisible();
	await accept(page);
	await expect(page.locator('#main').getByTestId('match-row').first()).toBeVisible();
});

test('a player profile loads after a mid-session accept', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/players');
	await page.getByRole('searchbox').fill('Oren');
	const result = page.getByRole('link', { name: /Oren Quill/ });
	await expect(result).toBeVisible();
	await movePrivacyPolicy(page);
	await result.click();
	await expect(notice(page)).toBeVisible();
	await accept(page);
	await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
});
