import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { mainNav, signIn } from './helpers';

// Review round 3, E3: Account tab then Settings mid-session at a phone size. The hold started while the
// Account sheet was open, so the notice left focus alone, and when the sheet closed for Settings
// focus fell to the page body: the player was never told. Runs against PUBLIC_API_MOCK=all,
// with made-up accounts only. A match recorded offline is sent while the sheet is open, so the
// hold starts then, every time.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const notice = (page: Page) => page.getByTestId('agreements-notice');

async function addPlayer(page: Page, label: string, code: string) {
	const field = page.getByLabel(label);
	await field.fill(code);
	await field.blur();
	await expect(page.getByRole('button', { name: `Remove ${code}` })).toBeVisible();
}

test('a hold that starts while the Account sheet is open moves focus to the notice once it closes', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await page.context().setOffline(true);
	await addPlayer(page, 'Your partner: name or OPEN code', codeOf('oren'));
	await addPlayer(page, 'First opponent: name or OPEN code', codeOf('kit'));
	await addPlayer(page, 'Second opponent: name or OPEN code', codeOf('bea'));
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('4');
	await page.getByRole('button', { name: 'Record and confirm score' }).click();
	await expect(page.getByText(/Match saved on this device/)).toBeVisible();
	await page.evaluate(() =>
		(
			window as unknown as {
				__openMock: { moveAgreementVersion: (agreement: 'privacy_policy') => void };
			}
		).__openMock.moveAgreementVersion('privacy_policy')
	);

	await mainNav(page).getByRole('button', { name: 'Account' }).focus();
	await page.keyboard.press('Enter');
	const rankings = page
		.getByRole('dialog', { name: 'Tamsin Vale' })
		.getByRole('link', { name: 'Settings', exact: true });
	await rankings.focus();
	// Back online, the waiting match is sent and refused: the hold starts with the sheet open,
	// and the sheet keeps focus.
	await page.context().setOffline(false);
	await expect(notice(page)).toBeVisible();
	await expect(rankings).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/settings/);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const heading = notice(page).getByRole('heading', { name: 'We updated our Privacy Policy' });
	await expect(heading).toBeFocused();
	// The navigation that follows does not leave focus on the body.
	await page.waitForTimeout(500);
	await expect(heading).toBeFocused();
});
