import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { signInWithCode } from './helpers';

// Tab from the tabs of a results file's review goes to the list under them. The browser centers a
// tall list that starts below the fold, so it showed the middle and an organizer could miss the
// first half. Runs against PUBLIC_API_MOCK=all.

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
/** A row that can't be recorded, because of its date. */
const row = `S,RALLY,Wexcombe Round,10/10/2026,Pat Example,${code('kit')},,,Mo Example,${code('bea')},,,11,7,,,,,,,,`;
/** Two rows that can be, one with a name warning, so the list has its switch. */
const ready = ['Pat Example', PLAYERS.find((p) => p.key === 'kit')!.displayName].map(
	(name, n) =>
		`S,RALLY,Wexcombe Round,2026-10-1${n},${name},${code('kit')},,,${PLAYERS.find((p) => p.key === 'bea')!.displayName},${code('bea')},,,11,7,,,,,,,,`
);

type Look = { width: number; height: number; text?: string; simple?: boolean };

async function review(page: Page, lines: string[], { width, height, text, simple }: Look) {
	await page.setViewportSize({ width, height });
	if (simple) await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer/events/E-SEED-0002');
	await expect(page.getByLabel('CSV file')).toBeVisible();
	if (text) await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
	const buffer = Buffer.from([HEADER, ...lines].join('\n'));
	await page
		.getByLabel('CSV file')
		.setInputFiles({ name: 'results.csv', mimeType: 'text/csv', buffer });
	await page.getByRole('button', { name: 'Check the file' }).click();
	await expect(page.getByRole('region', { name: 'Check your matches' })).toBeFocused();
}

const panel = (page: Page) => page.getByRole('tabpanel');
const scrolled = (page: Page) => page.evaluate(() => scrollY);
/** The first match, against the room between the bars that stay on screen. */
const firstRow = (page: Page) =>
	page.evaluate(() => {
		const box = (selector: string) =>
			[...document.querySelectorAll(selector)]
				.map((one) => one.getBoundingClientRect())
				.find((one) => one.height > 0);
		const cell = [...document.querySelectorAll('[role="tabpanel"] [role="cell"]')][0];
		const { top, bottom } = cell.getBoundingClientRect();
		const from = box('header:has(~ main)')?.bottom ?? 0;
		const tabs = box('nav[aria-label="Main"]')?.top ?? 0;
		const to = Math.min(
			tabs > innerHeight / 2 ? tabs : innerHeight,
			box('[data-review-bar]')?.top ?? innerHeight
		);
		return top >= from && bottom <= to ? 'on screen' : `${top} to ${bottom} in ${from} to ${to}`;
	});

const LOOKS: (Look & { name: string; rows: number })[] = [
	{ name: 'a phone on its side', width: 740, height: 360, rows: 200 },
	{ name: 'large text', width: 320, height: 800, text: '200%', rows: 18 },
	{ name: 'a phone on its side, Simple', width: 740, height: 360, simple: true, rows: 200 },
	{ name: 'large text, Simple', width: 320, height: 800, text: '200%', simple: true, rows: 18 }
];
for (const { name, rows, ...look } of LOOKS) {
	test(`Tab onto a long list shows its first rows: ${name}`, async ({ page }) => {
		await review(page, Array<string>(rows).fill(row), look);
		await page.keyboard.press('Tab');
		await expect(page.getByRole('tab', { selected: true })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(panel(page)).toBeFocused();
		expect(await firstRow(page)).toBe('on screen');

		// Back from the end of the list, too: the tabs are the next stop from there.
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
		await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
		await page.keyboard.press('Shift+Tab');
		await expect(panel(page)).toBeFocused();
		expect(await firstRow(page)).toBe('on screen');
	});
}

for (const simple of [false, true]) {
	test(`Tab onto a list that starts on screen moves nothing${simple ? ', Simple' : ''}`, async ({
		page
	}) => {
		// Tall enough that the list starts in the upper half of the room between the bars.
		await review(page, Array<string>(60).fill(row), { width: 390, height: 932, simple });
		await page.keyboard.press('Tab');
		const before = await scrolled(page);
		await page.keyboard.press('Tab');
		await expect(panel(page)).toBeFocused();
		expect(await scrolled(page)).toBe(before);
	});
}

test('a click in the list, or on its switch, moves nothing', async ({ page }) => {
	await review(page, [...ready, ...Array<string>(60).fill(row)], { width: 740, height: 360 });
	const toggle = page.getByRole('switch');
	await toggle.scrollIntoViewIfNeeded();
	const atSwitch = await scrolled(page);
	await toggle.click();
	await expect(toggle).toBeFocused();
	expect(await scrolled(page)).toBe(atSwitch);

	await page.getByRole('tab', { name: "Can't record (60)" }).click();
	await page.evaluate(() => scrollTo(0, 2000));
	const inList = await scrolled(page);
	await page.mouse.click(300, 180);
	await expect(panel(page)).toBeFocused();
	expect(await scrolled(page)).toBe(inList);
});

test('coming back to the window keeps the place in the list', async ({ page }) => {
	await review(page, Array<string>(200).fill(row), { width: 740, height: 360 });
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(panel(page)).toBeFocused();
	await page.evaluate(() => scrollTo(0, 3000));
	// What the browser sends when the window loses focus and gets it back: the panel stays the
	// active element throughout.
	await panel(page).evaluate((element) => {
		element.dispatchEvent(new FocusEvent('blur'));
		element.dispatchEvent(new FocusEvent('focus'));
	});
	expect(await scrolled(page)).toBe(3000);
});
