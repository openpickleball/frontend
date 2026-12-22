import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import {
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	openFromNav,
	signIn,
	signInWithCode
} from './helpers';

// Runs against PUBLIC_API_MOCK=all, on a phone. The CSV holds made-up names and the mock's
// made-up player IDs only. `window.__openMock.ageSteps()` makes the last two-factor step too old.

const NOT_FOUND = "We couldn't find this page";
const EVENT_PATH = '/organizer/events/E-SEED-0002';

const player = (key: string) => {
	const found = PLAYERS.find((p) => p.key === key);
	if (!found) throw new Error(`no mock player ${key}`);
	return found;
};
const tamsin = player('tamsin');
const oren = player('oren');
const bea = player('bea');
const kit = player('kit');

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const ROWS = [
	// Recorded.
	`S,RALLY,Made-up Round,2026-10-10,${tamsin.displayName},${tamsin.code},,,${oren.displayName},${oren.code},,,11,7,,,,,,,,`,
	// Failed: the date is not YYYY-MM-DD.
	`S,RALLY,Made-up Round,10/10/2026,${bea.displayName},${bea.code},,,${kit.displayName},${kit.code},,,11,5,,,,,,,,`,
	// Recorded, with a name warning: the name is not the player's.
	`S,RALLY,Made-up Round,2026-10-11,Pat Example,${kit.code},,,${bea.displayName},${bea.code},,,11,9,,,,,,,,`
];
const CSV = {
	name: 'results.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from([HEADER, ...ROWS].join('\n'))
};

async function ageSteps(page: Page) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(window as unknown as { __openMock: { ageSteps: () => void } }).__openMock.ageSteps()
	);
}

async function fillUpload(page: Page) {
	await page.getByLabel('CSV file').setInputFiles(CSV);
}

const summary = (page: Page) => page.getByRole('region', { name: 'Summary' });
const rows = (page: Page) => page.getByRole('table').getByRole('row');

test('a player who is not a member gets not found at both addresses, with no request', async ({
	page
}) => {
	const calls: string[] = [];
	page.on('request', (request) => {
		const url = request.url();
		if (
			url.includes('/api/v1/organizer/events') ||
			url.includes('/api/v1/organizer/results-files')
		) {
			calls.push(url);
		}
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	for (const path of [EVENT_PATH, '/organizer/results-files/F-MOCK-0001']) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
		await expect(page.getByText(/organizer/i)).toHaveCount(0);
	}
	expect(calls).toEqual([]);
});

test('a match manager uploads a file, reads the report, and uploads it again', async ({ page }) => {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await page.setViewportSize({ width: 360, height: 800 });
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer');
	await page.getByRole('link', { name: 'Upload results for Larkspur Fall Classic' }).click();
	await expect(page).toHaveURL(new RegExp(`${EVENT_PATH}$`));
	await expect(
		page.getByRole('heading', { level: 1, name: 'Larkspur Fall Classic' })
	).toBeVisible();
	await expect(page.getByText('Only rows without problems are recorded.')).toBeVisible();
	await expect(page.getByRole('link', { name: /The CSV format/ })).toHaveAttribute(
		'target',
		'_blank'
	);
	await expect(page.getByRole('link', { name: /A template to start from/ })).toHaveAttribute(
		'target',
		'_blank'
	);
	await expectNoSidewaysScroll(page, { against: 'viewport' });

	// A fresh sign-in is a recent two-factor step: the upload goes straight through.
	await fillUpload(page);
	await page.getByRole('button', { name: 'Upload results' }).click();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	await expect(page.getByText('Checking your file…')).toBeVisible();
	await expect(summary(page).getByTestId('count-recorded')).toHaveText('2');
	await expect(summary(page).getByTestId('count-duplicates')).toHaveText('0');
	await expect(summary(page).getByTestId('count-failed')).toHaveText('1');
	await expect(rows(page)).toHaveCount(4);
	await expect(rows(page).nth(2)).toContainText('date: Enter the date as YYYY-MM-DD.');
	await expect(rows(page).nth(3)).toContainText('Warning playerA1:');
	// The report never repeats a name or a player ID from the file.
	await expect(page.getByText('Pat Example')).toHaveCount(0);
	await expect(page.getByText(tamsin.code)).toHaveCount(0);
	await expectNoSidewaysScroll(page, { against: 'viewport' });

	await page.getByRole('switch', { name: 'Failed rows only' }).click();
	await expect(rows(page)).toHaveCount(2);
	await expect(rows(page).nth(1)).toContainText('Failed');

	// The same file again: the recorded rows are duplicates now.
	await page.getByRole('link', { name: 'Upload a fixed file' }).click();
	await expect(page).toHaveURL(new RegExp(`${EVENT_PATH}$`));
	await fillUpload(page);
	await page.getByRole('button', { name: 'Upload results' }).click();
	await expect(summary(page).getByTestId('count-duplicates')).toHaveText('2');
	await expect(summary(page).getByTestId('count-recorded')).toHaveText('0');
	await expect(rows(page).nth(1)).toContainText('Duplicate');
});

test('two matches of the same teams with the same scores need a matchNumber', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await page.setViewportSize({ width: 320, height: 800 });
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT_PATH);
	await page.getByText('Two matches of the same teams on one day').click();
	await expect(page.getByText(/Give each its own matchNumber/)).toBeVisible();
	await expectNoSidewaysScroll(page, { against: 'viewport' });
	await expectNoAxeViolations(page);

	const send = async (header: string, rowsOfFile: string[]) => {
		const buffer = Buffer.from([header, ...rowsOfFile].join('\n'));
		await page.getByLabel('CSV file').setInputFiles({ ...CSV, buffer });
		await page.getByRole('button', { name: 'Upload results' }).click();
	};
	await send(HEADER, [ROWS[0], ROWS[0]]);
	await expect(summary(page).getByTestId('count-duplicates')).toHaveText('1');
	await expect(rows(page).nth(2)).toContainText('give each its own matchNumber');

	await page.getByRole('link', { name: 'Upload a fixed file' }).click();
	await send(`${HEADER},matchNumber`, [`${ROWS[0]},1`, `${ROWS[0]},2`, `${ROWS[0]},x`]);
	await expect(summary(page).getByTestId('count-recorded')).toHaveText('1');
	await expect(summary(page).getByTestId('count-duplicates')).toHaveText('1');
	await expect(rows(page).nth(3)).toContainText('matchNumber: Enter a whole number from 1');
	await expectNoSidewaysScroll(page, { against: 'viewport' });
});

test('an old two-factor step asks for a code: Cancel keeps the form, Confirm uploads', async ({
	page
}) => {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT_PATH);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Larkspur Fall Classic' })
	).toBeVisible();
	await ageSteps(page);
	await fillUpload(page);
	await page.getByLabel('Location (optional)').fill('Made-up Courts');
	await page.getByRole('button', { name: 'Upload results' }).click();

	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt.getByLabel('Code from your app')).toBeVisible();
	await expect(prompt.getByLabel('Password', { exact: true })).toHaveCount(0);
	await prompt.getByRole('button', { name: 'Cancel' }).click();
	await expect(prompt).toBeHidden();
	await expect(page).toHaveURL(new RegExp(`${EVENT_PATH}$`));
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(page.getByLabel('Location (optional)')).toHaveValue('Made-up Courts');

	await page.getByRole('button', { name: 'Upload results' }).click();
	await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	await expect(summary(page).getByText('Made-up Courts')).toBeVisible();
});

test('the upload form works by keyboard alone', async ({ page }) => {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await page.setViewportSize({ width: 360, height: 800 });
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT_PATH);
	const button = page.getByRole('button', { name: 'Upload results' });
	await button.focus();
	await page.keyboard.press('Enter');
	// Focus goes to the first error.
	const file = page.getByLabel('CSV file');
	await expect(page.getByText('Choose a CSV file.')).toBeVisible();
	await expect(file).toBeFocused();
	// A file is chosen through the system dialog, which a test can't drive by keys.
	await file.setInputFiles(CSV);
	await file.focus();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('radio', { name: '11' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('radio', { name: '15' })).toBeChecked();
	await page.keyboard.press('Tab');
	await expect(page.getByLabel('Location (optional)')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(button).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	await expect(summary(page).getByText('15 points')).toBeVisible();
});

test('leaving the report to sign out stops the reads', async ({ page }) => {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT_PATH);
	await fillUpload(page);
	await page.getByRole('button', { name: 'Upload results' }).click();
	await expect(page.getByText('Checking your file…')).toBeVisible();
	const reads: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/api/v1/organizer/results-files')) reads.push(request.url());
	});
	await openFromNav(page, 'Settings');
	await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).first().click();
	await expect(page).toHaveURL(/\/account\/login$/);
	const after = reads.length;
	await page.waitForTimeout(2500);
	expect(reads.length).toBe(after);
});
