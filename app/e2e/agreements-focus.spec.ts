import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL, type AgreementName } from '../src/lib/mocks/fixtures';
import { mainNav, signIn } from './helpers';

// Review round 1, F8: when the notice goes away after an accept, focus fell to the page body and
// nothing said the accept worked. Runs against PUBLIC_API_MOCK=all, with made-up accounts only.

const notice = (page: Page) => page.getByTestId('agreements-notice');

async function moveAgreementVersion(page: Page, agreement: AgreementName) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(agreement) =>
			(
				window as unknown as {
					__openMock: { moveAgreementVersion: (agreement: AgreementName) => void };
				}
			).__openMock.moveAgreementVersion(agreement),
		agreement
	);
}

/** Press Tab until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 30; i++) {
		if (await target.evaluate((el) => el === document.activeElement)) break;
		await page.keyboard.press('Tab');
	}
	await expect(target).toBeFocused();
}

test('after an accept by keyboard, focus moves to the page and the player hears it worked', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await moveAgreementVersion(page, 'privacy_policy');
	await mainNav(page).getByRole('link', { name: 'Matches', exact: true }).click();
	const heading = notice(page).getByRole('heading', { name: 'We updated our Privacy Policy' });
	await expect(heading).toBeFocused();

	await tabTo(page, notice(page).getByRole('checkbox', { name: /Privacy Policy/ }));
	await page.keyboard.press('Space');
	await tabTo(page, notice(page).getByRole('button', { name: 'Accept' }));
	await page.keyboard.press('Enter');
	await expect(notice(page)).toBeHidden();

	await expect(page.locator('#main h1')).toBeFocused();
	await expect(page.locator('#main h1')).toHaveText('Matches');
	await expect(page.getByText('Thanks. You can keep using OPEN.')).toBeVisible();
});
