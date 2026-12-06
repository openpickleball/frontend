import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Rankings (PR #458) and the agreements hold. Runs against PUBLIC_API_MOCK=all, with made-up
// accounts only. While held, Rankings points to the notice, and it loads after the accept.

const MESSAGE = 'Accept the updated terms at the top of the page, then try again.';
const notice = (page: Page) => page.getByTestId('agreements-notice');

test('Rankings points to the notice while held, and loads after the accept', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(
			window as unknown as {
				__openMock: { moveAgreementVersion: (agreement: 'privacy_policy') => void };
			}
		).__openMock.moveAgreementVersion('privacy_policy')
	);
	await page.goto('/players?view=rankings');
	await expect(notice(page)).toBeVisible();
	await expect(page.locator('#main').getByText(MESSAGE).first()).toBeVisible();
	await expect(page.locator('#main').getByText(/on our side/)).toHaveCount(0);

	await notice(page)
		.getByRole('checkbox', { name: /Privacy Policy/ })
		.check();
	await notice(page).getByRole('button', { name: 'Accept' }).click();
	await expect(notice(page)).toBeHidden();
	await expect(
		page
			.getByRole('list', { name: /rankings/ })
			.getByRole('listitem')
			.first()
	).toBeVisible();
});
