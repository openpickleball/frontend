import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { signInWithCode } from './helpers';

// The review's list gets shorter, as with "Only rows with a warning". The keyboard's next move to
// it went by the height it had before, so the list could stay below the window. Runs against
// PUBLIC_API_MOCK=all.

const player = (key: string) => PLAYERS.find((p) => p.key === key)!;
const [kit, bea] = [player('kit'), player('bea')];
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
/** 18 matches that can be recorded. Only the first has a name warning. */
const rows = Array.from(
	{ length: 18 },
	(_, n) =>
		`S,RALLY,Wexcombe Round,2026-10-1${n % 2},${n === 0 ? 'Pat Example' : kit.displayName},${kit.code},,,${bea.displayName},${bea.code},,,11,${n >> 1},,,,,,,,`
);

const panel = (page: Page) => page.getByRole('tabpanel');
const inlineStyle = (page: Page) => panel(page).evaluate((element) => element.style.cssText);

/** Opens the review on a phone on its side in Simple view, and moves to its list with Tab. */
async function openAtList(page: Page) {
	await page.setViewportSize({ width: 740, height: 360 });
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer/events/E-SEED-0002');
	const buffer = Buffer.from([HEADER, ...rows].join('\n'));
	await page
		.getByLabel('CSV file')
		.setInputFiles({ name: 'results.csv', mimeType: 'text/csv', buffer });
	await page.getByRole('button', { name: 'Check the file' }).click();
	await expect(page.getByRole('region', { name: 'Check your matches' })).toBeFocused();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(panel(page)).toBeFocused();
}

test('Tab shows a list that got shorter', async ({ page }) => {
	await openAtList(page);
	await page.keyboard.press('Tab');
	await expect(page.getByRole('switch')).toBeFocused();
	await page.keyboard.press('Space');
	await expect(page.getByRole('switch')).toBeChecked();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Shift+Tab');
	await expect(page.getByRole('tab', { selected: true })).toBeFocused();
	await page.evaluate(() => scrollTo(0, 0));

	await page.keyboard.press('Tab');
	await expect(panel(page)).toBeFocused();
	const { top, bottom, height } = await panel(page).evaluate((element) => ({
		...element.getBoundingClientRect().toJSON(),
		height: innerHeight
	}));
	expect(top).toBeGreaterThanOrEqual(-1);
	expect(bottom).toBeLessThanOrEqual(height + 1);
});

test('the list keeps no style of its own once focus has left it', async ({ page }) => {
	await openAtList(page);
	await page.keyboard.press('Tab');
	await expect(page.getByRole('switch')).toBeFocused();
	expect(await inlineStyle(page)).toBe('');
	// The same after a second visit, backwards.
	await page.keyboard.press('Shift+Tab');
	await expect(panel(page)).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(page.getByRole('tab', { selected: true })).toBeFocused();
	expect(await inlineStyle(page)).toBe('');
});
