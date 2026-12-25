import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signInWithCode, tabTo } from './helpers';

// Win by and a score cap for a results file (frontend#956), against PUBLIC_API_MOCK=all, on a phone.
// The names are made up, and every player ID is a mock's.

const EVENT = '/organizer/events/E-SEED-0002';
const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
/** A file with one singles match of one game. */
const file = (a: number, b: number) => ({
	name: 'results.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from(
		`${HEADER}\nS,RALLY,,2026-10-10,,${code('kit')},,,,${code('bea')},,,${a},${b},,,,,,,,`
	)
});
const BAD_CAP = 'Enter a score cap above the game target, or none.';

const row = (page: Page) => page.getByText('Win by and score cap', { exact: true });
const cap = (page: Page) => page.getByLabel('Score cap (optional)');
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const check = (page: Page) => page.getByRole('button', { name: 'Check the file' });
const review = (page: Page) => page.getByRole('region', { name: 'Check your matches' });
const summary = (page: Page) => page.getByRole('region', { name: 'Summary' });
/** The file's rules as a region shows them, each as its label and value. */
const rules = (page: Page, region: 'review' | 'summary') =>
	(region === 'review' ? review(page) : summary(page))
		.locator('dl > div')
		.filter({ hasText: /^(Game target|Win by|Score cap)/ });
/** A Details row on the match's page, by its term. */
const detail = (page: Page, term: string) =>
	page
		.getByRole('region', { name: 'Details' })
		.locator('dl > div')
		.filter({ has: page.getByText(term, { exact: true }) });

async function openEvent(page: Page) {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT);
	await expect(page.getByLabel('CSV file')).toBeVisible();
}

/** Records the reviewed file, then opens its one match from the upload's page. */
async function recordAndOpenMatch(page: Page, shown: RegExp[]) {
	await page.getByRole('button', { name: 'Record 1 match' }).click();
	await expect(summary(page).getByTestId('count-recorded')).toHaveText('1');
	await expect(rules(page, 'summary')).toHaveText(shown);
	await page.getByRole('link', { name: "See this upload's matches" }).click();
	await page.getByRole('table').getByRole('link').first().click();
	await expect(page).toHaveURL(/\/matches\/M-/);
}

test('an 11-10 game won by 1 is ready, recorded and stored with win by 1', async ({ page }) => {
	await openEvent(page);
	await page.getByLabel('CSV file').setInputFiles(file(11, 10));
	await row(page).click();
	await radio(page, '1').click();
	await check(page).click();
	const shown = [/Game target\s*11 points/, /Win by\s*1 point$/, /Score cap\s*None/];
	await expect(rules(page, 'review')).toHaveText(shown);
	await recordAndOpenMatch(page, shown);
	await expect(detail(page, 'Win by')).toContainText('1');
	await expect(detail(page, 'Score cap')).toHaveCount(0);
});

test('a 15-14 game to 11 is ready, recorded and stored with a cap of 15', async ({ page }) => {
	await openEvent(page);
	await page.getByLabel('CSV file').setInputFiles(file(15, 14));
	await row(page).click();
	await cap(page).fill('15');
	await check(page).click();
	const shown = [/Game target\s*11 points/, /Win by\s*2 points/, /Score cap\s*15 points/];
	await expect(rules(page, 'review')).toHaveText(shown);
	await recordAndOpenMatch(page, shown);
	await expect(detail(page, 'Score cap')).toContainText('15');
	await expect(detail(page, 'Win by')).toHaveCount(0);
});

for (const [a, b] of [
	[11, 10],
	[15, 14]
]) {
	test(`a game of ${a}-${b} can't be recorded with neither setting changed`, async ({ page }) => {
		await openEvent(page);
		await page.getByLabel('CSV file').setInputFiles(file(a, b));
		await check(page).click();
		await expect(page.getByRole('tab', { name: "Can't record (1)" })).toBeVisible();
		await expect(rules(page, 'review')).toHaveText([/11 points/, /2 points/, /None/]);
	});
}

test('by keyboard, a cap at the target takes the focus until it is fixed', async ({ page }) => {
	await openEvent(page);
	await page.getByLabel('CSV file').setInputFiles(file(15, 14));
	await page.getByLabel('CSV file').focus();
	await tabTo(page, page.locator('summary').filter({ hasText: 'Win by and score cap' }));
	await page.keyboard.press('Enter');
	await tabTo(page, cap(page));
	await page.keyboard.type('11');
	await page.keyboard.press('Enter');
	await expect(page.getByText(BAD_CAP)).toBeVisible();
	await expect(cap(page)).toBeFocused();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('15');
	await expect(page.getByText(BAD_CAP)).toHaveCount(0);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('tab', { name: 'Ready (1)' })).toBeVisible();
});

for (const scheme of ['dark', 'light'] as const) {
	for (const text of ['100%', '200%']) {
		test(`the row, its error, the review and the report fit 320px with ${text} text (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width: 320, height: 720 });
			await page.emulateMedia({ colorScheme: scheme });
			await openEvent(page);
			await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
			const fits = async () => {
				await expectNoSidewaysScroll(page, { against: 'viewport' });
				await expectNoAxeViolations(page, { settle: 'finite' });
			};
			await page.getByLabel('CSV file').setInputFiles(file(15, 14));
			await row(page).click();
			await cap(page).fill('11');
			await row(page).click();
			await expect(page.getByText('Score cap 11', { exact: true })).toBeVisible();
			await fits();
			await check(page).click();
			await expect(cap(page)).toBeFocused();
			await expect(page.getByText(BAD_CAP)).toBeVisible();
			await fits();
			await cap(page).fill('15');
			await check(page).click();
			await expect(review(page)).toBeVisible();
			await fits();
			await page.getByRole('button', { name: 'Record 1 match' }).click();
			await expect(summary(page).getByTestId('count-recorded')).toHaveText('1');
			await fits();
		});
	}
}
