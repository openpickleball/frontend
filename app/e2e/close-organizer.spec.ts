import type { Page } from '@playwright/test';
import { CAPTAIN_EMAIL, BRACKENMOOR, MALLOWFEN, MOCK_TOTP_CODE } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { mainNav, signInWithCode, tabTo } from './helpers';

// Closing an organizer for good (frontend#994), by keyboard, on a phone, against PUBLIC_API_MOCK=all.
// Made-up organizers only. captain@example.com (Marit Holloway) has two-factor on and is the admin of
// Mallowfen, which is not verified, and Brackenmoor, which is.

const ORG = 'Mallowfen Paddle Crew';

const row = (page: Page) =>
	page.getByRole('button', { name: `Close organizer, ${ORG}`, exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: `Close ${ORG}?` });
const action = (page: Page) =>
	dialog(page).getByRole('button', { name: 'Close organizer', exact: true });

/** Opens the dialog from `opener` with the keyboard, and checks where focus is. */
async function openDialog(page: Page, opener = row(page)) {
	await opener.focus();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toContainText('This is permanent.');
	await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
}

test('an admin withdraws the request, closes the organizer, and it is nowhere in Organize', async ({
	page
}) => {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await page.evaluate((code) => {
		window.__openMock!.edit((state) => {
			state.verificationRequests = {
				[code]: {
					createdAt: '2026-12-03T10:00:00Z',
					domainToken: 'madeUpTokenOfTheRequest',
					domainCheck: 'not_run',
					domainCheckedAt: null,
					listingCheck: 'passed',
					listingsCheckedAt: '2026-12-04T09:12:00Z',
					question: null,
					website: false,
					running: 0,
					runs: 0
				}
			};
			for (const account of state.accounts) {
				const own = account.organizers?.find((m) => m.organizer === code);
				if (own) own.verification_requested = true;
			}
		});
	}, MALLOWFEN);
	await page.goto('/organizer');
	await expect(page.getByRole('link', { name: `Platforms for ${ORG}` })).toBeVisible();
	await expect(row(page)).toHaveCount(0);

	await page.goto(`/organizer/verification/${MALLOWFEN}`);
	await page.getByRole('button', { name: 'Withdraw request' }).focus();
	await page.keyboard.press('Enter');
	const withdraw = page.getByRole('alertdialog');
	await tabTo(page, withdraw.getByRole('button', { name: 'Withdraw request' }), {
		checkFirst: true
	});
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { name: 'Apply for verification' })).toBeFocused();
	await expect(
		page.getByText(`Don't need ${ORG} any more? You can close it for good.`)
	).toBeVisible();

	const offer = page.getByRole('button', { name: 'Close organizer', exact: true });
	await tabTo(page, offer);
	await openDialog(page, offer);
	await page.keyboard.press('Tab');
	await expect(action(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByText(`${ORG} is closed.`, { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Platforms for Brackenmoor Ladder' })).toBeVisible();
	await expect(page.getByRole('main').getByText(ORG)).toHaveCount(0);

	// The page works after the dialog went with the page before it, and a reload changes nothing.
	await page.getByRole('link', { name: 'Platforms for Brackenmoor Ladder' }).click();
	await expect(page).toHaveURL(new RegExp(`/organizer/platforms/${BRACKENMOOR}$`));
	await page.goto('/organizer');
	await expect(page.getByRole('link', { name: 'Platforms for Brackenmoor Ladder' })).toBeVisible();
	await expect(page.getByRole('main').getByText(ORG)).toHaveCount(0);
});

test('closing the last one lands on Home, with Organize out of the nav', async ({ page }) => {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await page.evaluate(
		([email, code]) => window.__openMock!.removeMembership(email, code),
		[CAPTAIN_EMAIL, BRACKENMOOR]
	);
	await page.goto('/organizer');
	await expect(mainNav(page).getByRole('link', { name: 'Organize' })).toBeVisible();
	// No not found page on the way.
	const lost: string[] = [];
	await page.exposeFunction('sawNotFound', (text: string) => lost.push(text));
	await page.evaluate(() => {
		const look = () => {
			if (/not found/i.test(document.body.innerText)) {
				(window as unknown as { sawNotFound: (text: string) => void }).sawNotFound(document.title);
			}
		};
		new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
	});
	await openDialog(page);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByText(`${ORG} is closed.`, { exact: true })).toBeVisible();
	await expect(mainNav(page).getByRole('link', { name: 'Organize' })).toHaveCount(0);
	expect(lost).toEqual([]);
	// Home takes a press: nothing of the dialog is left over it.
	await mainNav(page).getByRole('link', { name: 'Players' }).click();
	await expect(page).toHaveURL(/\/players$/);
});

test('Cancel, Escape and a canceled code change nothing, and a code closes it', async ({
	page
}) => {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await page.evaluate(() => window.__openMock!.ageSteps());
	await page.goto('/organizer');
	await openDialog(page);
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toHaveCount(0);
	await expect(row(page)).toBeFocused();
	await openDialog(page);
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	await expect(row(page)).toBeFocused();

	await openDialog(page);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	const code = page.getByLabel('Code from your app');
	await expect(code).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(code).toHaveCount(0);
	await expect(dialog(page)).toBeVisible();
	await expect(dialog(page).getByRole('alert')).toHaveCount(0);
	await expect(action(page)).toHaveAttribute('aria-disabled', 'false');
	await page.reload();
	await expect(row(page)).toBeVisible();

	await openDialog(page);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await code.fill(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toHaveCount(0);
	await expect(page.getByText(`${ORG} is closed.`, { exact: true })).toBeVisible();
	await expect(row(page)).toHaveCount(0);
	await expect(page).toHaveURL(/\/organizer$/);
});
