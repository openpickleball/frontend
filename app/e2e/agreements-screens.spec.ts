import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { openFromNav, signIn, submitSignIn } from './helpers';

// Review round 1, F5 and F7. Runs against PUBLIC_API_MOCK=all, with made-up accounts only. While
// the agreements hold refuses the API, a screen that failed points to the notice. It never blames
// the server or the connection. A held organizer keeps the organizer area, and its screens load
// once the player accepts.

const MESSAGE = 'Accept the updated terms at the top of the page, then try again.';
const BLAME = /on our side|Wait a moment|connection|couldn't search just now/;
const NOT_FOUND = "We couldn't find this page";
const oren = PLAYERS.find((p) => p.key === 'oren')!;

const notice = (page: Page) => page.getByTestId('agreements-notice');
const main = (page: Page) => page.locator('#main');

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

async function signInManager(page: Page) {
	await page.goto('/account/login');
	await submitSignIn(page, MANAGER_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

async function expectPointsToNotice(page: Page) {
	await expect(notice(page)).toBeVisible();
	await expect(main(page).getByText(MESSAGE).first()).toBeVisible();
	await expect(main(page).getByText(BLAME)).toHaveCount(0);
}

test('held player screens point to the notice, not to the server', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/matches');
	const matchHref = await main(page).getByTestId('match-row').first().getAttribute('href');
	await movePrivacyPolicy(page);

	for (const path of ['/notifications', `/players/${oren.code}`, matchHref!, '/profile/privacy']) {
		await page.goto(path);
		await expectPointsToNotice(page);
	}

	await page.goto('/players');
	await page.getByRole('searchbox').fill('Oren');
	await expectPointsToNotice(page);
});

test('a held organizer keeps Organize, and the list loads after the accept', async ({ page }) => {
	await signInManager(page);
	await movePrivacyPolicy(page);
	await openFromNav(page, 'Organize');
	await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toHaveCount(0);
	await expectPointsToNotice(page);
	await accept(page);
	await expect(
		page.getByRole('link', { name: 'Upload results for Larkspur Fall Classic' })
	).toBeVisible();
});

test('an organizer held on load sees the notice, not a missing page', async ({ page }) => {
	await signInManager(page);
	await movePrivacyPolicy(page);
	await page.goto('/organizer');
	await expect(notice(page)).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toHaveCount(0);
	await expect(page.getByText(MESSAGE).first()).toBeVisible();
	await accept(page);
	await expect(
		page.getByRole('link', { name: 'Upload results for Larkspur Fall Classic' })
	).toBeVisible();
});

test('a results file report stopped by the hold checks again after the accept', async ({
	page
}) => {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	const kit = PLAYERS.find((p) => p.key === 'kit')!;
	const bea = PLAYERS.find((p) => p.key === 'bea')!;
	const csv = [
		'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5',
		`S,RALLY,Made-up Round,2026-10-12,${bea.displayName},${bea.code},,,${kit.displayName},${kit.code},,,11,6,,,,,,,,`
	].join('\n');
	await signInManager(page);
	await page.goto('/organizer/events/E-SEED-0002');
	await page
		.getByLabel('CSV file')
		.setInputFiles({ name: 'results.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
	await page.getByRole('button', { name: 'Check the file' }).click();
	await page.getByRole('button', { name: 'Record 1 match' }).click();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	const recorded = page.getByRole('region', { name: 'Summary' }).getByTestId('count-recorded');
	await expect(recorded).toHaveText('1');

	await page.getByRole('link', { name: 'Upload a fixed file' }).click();
	await movePrivacyPolicy(page);
	await page.goBack();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	await expectPointsToNotice(page);
	await accept(page);
	await expect(recorded).toHaveText('1');
});
