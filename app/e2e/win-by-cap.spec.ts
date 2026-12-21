import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Win by 1 or 2 and a score cap (frontend#571), against PUBLIC_API_MOCK=all. Made-up players.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const MATCH_URL = /\/matches\/M-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const BAD_CAP = 'Enter a score cap above the game target, or none.';

const row = (page: Page) => page.getByText('Win by and score cap', { exact: true });
const cap = (page: Page) => page.getByLabel('Score cap (optional)');
const winBy = (page: Page, value: '1' | '2') =>
	page.getByRole('radio', { name: value, exact: true });
const record = (page: Page) => page.getByRole('button', { name: 'Record and confirm score' });
/** A Details row on the match page, by its term. */
const detail = (page: Page, term: string) =>
	page
		.getByRole('region', { name: 'Details' })
		.locator('dl > div')
		.filter({ has: page.getByText(term, { exact: true }) });

/** Open Record and fill a singles match against Kit with one game. */
async function fillSingles(page: Page, ours: string, theirs: string) {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await page.getByRole('radio', { name: 'Singles' }).click();
	const opponent = page.getByLabel('Your opponent: name or OPEN code');
	await opponent.fill(codeOf('kit'));
	await opponent.blur();
	await expect(page.getByTestId('chip').filter({ hasText: codeOf('kit') })).toBeVisible();
	await page.getByLabel("Game 1, your team's points").fill(ours);
	await page.getByLabel("Game 1, opponents' points").fill(theirs);
}

test('the settings stay closed for an ordinary match, and its page does not show them', async ({
	page
}) => {
	await fillSingles(page, '11', '6');
	await expect(row(page)).toBeVisible();
	await expect(cap(page)).toBeHidden();
	expect((await page.locator('summary').boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await record(page).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(detail(page, 'Games to')).toContainText('11');
	await expect(detail(page, 'Win by')).toHaveCount(0);
	await expect(detail(page, 'Score cap')).toHaveCount(0);
});

test('records a 15-14 game to 11 with a cap of 15, kept through a reload', async ({ page }) => {
	await fillSingles(page, '15', '14');
	await row(page).click();
	await cap(page).fill('15');
	await page.reload();
	await expect(cap(page)).toBeVisible();
	await expect(cap(page)).toHaveValue('15');
	await record(page).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(detail(page, 'Score cap')).toContainText('15');
	await expect(detail(page, 'Win by')).toHaveCount(0);
});

test('records a 12-11 game with win by 1', async ({ page }) => {
	await fillSingles(page, '12', '11');
	await row(page).click();
	await winBy(page, '1').click();
	await record(page).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(detail(page, 'Win by')).toContainText('1');
	await expect(detail(page, 'Score cap')).toHaveCount(0);
});

test('a capped match recorded offline is sent with its cap', async ({ page }) => {
	await fillSingles(page, '15', '14');
	await row(page).click();
	await cap(page).fill('15');
	await page.context().setOffline(true);
	await record(page).click();
	await expect(page.getByText(/Match saved on this device/)).toBeVisible();
	await page.context().setOffline(false);
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await page.getByRole('button', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(detail(page, 'Score cap')).toContainText('15');
});

test('a correction starts from the cap, and clearing it removes it', async ({ page }) => {
	await fillSingles(page, '15', '14');
	await row(page).click();
	await cap(page).fill('15');
	await record(page).click();
	await expect(page).toHaveURL(MATCH_URL);

	await page.goto(`${new URL(page.url()).pathname}/correct`);
	await expect(cap(page)).toBeVisible();
	await expect(cap(page)).toHaveValue('15');
	await cap(page).fill('');
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('4');
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect(page).toHaveURL(/\/matches\/M-FXD/);
	await expect(detail(page, 'Games to')).toContainText('11');
	await expect(detail(page, 'Score cap')).toHaveCount(0);
});

test('a refused cap opens the settings at 320px, with no overflow or WCAG 2.1 AA violations', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await fillSingles(page, '11', '6');
	await row(page).click();
	await cap(page).fill('11');
	await row(page).click();
	await expect(page.getByText('Score cap 11', { exact: true })).toBeVisible();
	await record(page).click();

	await expect(page.getByRole('alert').filter({ hasText: 'Fix 1 thing' })).toBeFocused();
	await page.getByRole('link', { name: BAD_CAP }).click();
	await expect(cap(page)).toBeFocused();
	for (const scheme of ['dark', 'light'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		// Colors fade from one theme to the other, and axe would measure a half-blended color.
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
});
