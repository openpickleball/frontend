import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_TOTP_CODE, ORGANIZER_EMAIL, MANAGER_EMAIL } from '../src/lib/mocks/fixtures';
import {
	expectNavCurrent,
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	signInWithCode,
	tabTo
} from './helpers';
import { DURING, FILE, LEAGUE, UPLOAD, seedUpload, uploadedMatch } from './uploads';

// Runs against PUBLIC_API_MOCK=all, on a phone. An organizer's uploads (plan `uploaded-matches`),
// on a day the made-up league's matches can change. Every player is a made-up fixture player.

type MockControls = {
	__openMock: { turnOnTwoFactor: (email: string) => void; ageSteps: () => void };
};
const mock = (page: Page) => ({
	ageSteps: () => page.evaluate(() => (window as unknown as MockControls).__openMock.ageSteps())
});

async function signInAsAdmin(page: Page) {
	await page.clock.setFixedTime(DURING);
	await page.goto('/account/login');
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(email) => (window as unknown as MockControls).__openMock.turnOnTwoFactor(email),
		ORGANIZER_EMAIL
	);
	await signInWithCode(page, ORGANIZER_EMAIL, { open: false });
}

const three = [
	{ code: uploadedMatch(1), eventLabel: 'Round 1' },
	{ code: uploadedMatch(2), eventLabel: 'Round 1', status: 'pending' as const },
	{
		code: uploadedMatch(3),
		eventLabel: 'Final',
		games: [
			{ a: 6, b: 11 },
			{ a: 9, b: 11 }
		]
	}
];
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const table = (page: Page) => page.getByRole('table', { name: 'Matches of this upload' });
const failedRows = (page: Page) => page.getByRole('region', { name: 'Rows that failed' });
const control = (page: Page) => page.getByRole('button', { name: 'Void this upload' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Void this upload?' });
const progress = (page: Page) => page.getByTestId('void-progress');

test('opens an upload from the Event, corrects a match, and voids the rest with the keyboard', async ({
	page
}) => {
	await signInAsAdmin(page);
	await seedUpload(page, { matches: three, failed: 1, duplicates: 1 });
	await page.goto(LEAGUE);
	const row = page.getByRole('region', { name: 'Uploads' }).getByRole('link');
	await expect(row).toContainText('3 recorded, 1 duplicate, 1 failed');
	await row.click();
	await expect(page).toHaveURL(UPLOAD);
	await expect(h1(page)).toHaveText('Upload');
	await expectNavCurrent(page, 'Organize');

	await expect(table(page).getByRole('rowheader')).toHaveText(['Round 1', 'Final']);
	await expect(page.getByTestId('now-pending')).toHaveText('1');
	await expect(failedRows(page).getByText('Row 6')).toBeVisible();
	await expect(failedRows(page)).toContainText('date: Enter the date as YYYY-MM-DD.');

	// The winners of the final are the file's second team.
	await table(page)
		.getByRole('link', { name: /^Kit Ashdown and Nell \S+ beat Bea Marlowe and Oren Quill/ })
		.click();
	await expect(page).toHaveURL(`${LEAGUE}/matches/${uploadedMatch(3)}`);
	await page.getByRole('link', { name: 'Correct this match' }).click();
	await page.getByRole('textbox', { name: "Game 1, first team's points" }).fill('7');
	await page.getByRole('textbox', { name: 'Reason' }).fill('The sheet says 7.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect(page.getByText('Correction saved.')).toBeVisible();

	await page.goto(UPLOAD);
	await expect(page.getByTestId('now-voided')).toHaveText('1');
	await mock(page).ageSteps();
	await tabTo(page, control(page), { max: 60 });
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toContainText('This voids up to 2 matches');
	await expect(dialog(page).getByRole('textbox', { name: 'Reason' })).toBeFocused();
	await page.keyboard.type('The wrong file.');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');

	// The two-factor step: Cancel keeps the reason, and confirming sends once more.
	const code = page.getByLabel('Code from your app');
	await expect(code).toBeVisible();
	await page.getByRole('button', { name: 'Cancel' }).last().click();
	await expect(code).toHaveCount(0);
	await expect(dialog(page).getByRole('textbox', { name: 'Reason' })).toHaveValue(
		'The wrong file.'
	);
	await expect(dialog(page).getByRole('alert')).toHaveCount(0);
	await dialog(page).getByRole('button', { name: 'Void the upload' }).click();
	await code.fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Confirm' }).click();

	await expect(dialog(page)).toHaveCount(0);
	await expect(progress(page)).toBeFocused();
	await expect(progress(page)).toContainText('2 matches voided.');
	await expect(progress(page)).toContainText('1 was voided before.');
	await expect(progress(page).getByRole('link', { name: /^M-/ })).toHaveCount(1);
	await expect(page.getByTestId('now-voided')).toHaveText('3');
	await expect(control(page)).toHaveCount(0);
	await progress(page).getByRole('link', { name: 'upload the right file' }).click();
	await expect(page).toHaveURL(LEAGUE);
});

test('another member sees how many rows failed, and asks for no report', async ({ page }) => {
	await page.clock.setFixedTime(DURING);
	await signInWithCode(page, MANAGER_EMAIL);
	await seedUpload(page, { matches: three, failed: 2 });
	const reports: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path === `/api/v1/organizer/results-files/${FILE}`) reports.push(path);
	});
	await page.goto(UPLOAD);
	await expect(failedRows(page)).toContainText(
		'2 rows failed. Only the member who uploaded the file can see why.'
	);
	await expect(page.getByRole('link', { name: 'Report' })).toHaveCount(0);
	expect(reports).toEqual([]);
});

test('an upload page walks up its breadcrumb trail', async ({ page }) => {
	await signInAsAdmin(page);
	await seedUpload(page, { matches: three });
	await page.goto(UPLOAD);
	const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
	await expect(trail.getByRole('listitem')).toHaveText([/Organize/, /Event/, /Upload/]);
	for (const parent of [LEAGUE, '/organizer']) {
		await trail.getByRole('link').last().click();
		await expect(page).toHaveURL(parent);
	}
});

test('shows 1000 matches, all in one table', async ({ page }) => {
	await signInAsAdmin(page);
	const matches = Array.from({ length: 1000 }, (_, n) => ({ code: uploadedMatch(n) }));
	await seedUpload(page, { matches });
	await page.goto(UPLOAD);
	await expect(page.getByTestId('now-confirmed')).toHaveText('1000');
	await expect(table(page).getByRole('link')).toHaveCount(1000);
	await expectNoSidewaysScroll(page);
});

for (const scheme of ['dark', 'light'] as const) {
	for (const width of [320, 1280]) {
		test(`fits ${width}px with no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height: 800 });
			await signInAsAdmin(page);
			await seedUpload(page, { matches: three, failed: 2, duplicates: 1 });
			await page.goto(LEAGUE);
			await expect(page.getByRole('region', { name: 'Uploads' }).getByRole('link')).toBeVisible();
			await expectNoAxeViolations(page, { settle: 'finite' });

			await page.goto(UPLOAD);
			await expect(failedRows(page).getByText('Row 6')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await control(page).click();
			await dialog(page).getByRole('button', { name: 'Void the upload' }).click();
			await expect(page.getByText('Enter a reason.')).toBeVisible();
			await expectNoAxeViolations(page, { settle: 'finite' });
			await dialog(page).getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
			await dialog(page).getByRole('button', { name: 'Void the upload' }).click();
			await expect(progress(page)).toContainText('3 matches voided.');
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
