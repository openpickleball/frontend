import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale). The rankings
// are made-up players from the mock fixtures: Doubles runs past the depth of 100, Singles has a
// few. Rankings are everywhere only, with no area to pick (owner decision).

const list = (page: Page, format: 'Singles' | 'Doubles') =>
	page.getByRole('list', { name: `${format} rankings` });
const rows = (page: Page, format: 'Singles' | 'Doubles') =>
	list(page, format).getByRole('listitem');
const title = (page: Page, format: 'Singles' | 'Doubles') =>
	page.getByRole('heading', { level: 2, name: `${format} rankings` });

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('opens from the Menu on Doubles, as demonstration figures', async ({ page }) => {
		await openFromNav(page, 'Rankings');
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(page).toHaveTitle('Rankings · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await expect(rows(page, 'Doubles').first()).toContainText(/^\s*1\b/);
		// Everywhere only: no area to pick.
		await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
		await expect(page.getByText('Updated 2 Dec 2026')).toBeVisible();
		await expect(page.getByTestId('demonstration-notice')).toContainText('Demonstration figures');
		await expect(page.locator('main')).not.toContainText(/OPEN (ranking|rating)/i);
		await expect(page.getByRole('link', { name: 'Privacy settings' })).toHaveAttribute(
			'href',
			'/profile/privacy'
		);
	});

	test('switches to Singles and back, keeping the format in the address', async ({ page }) => {
		await page.goto('/rankings');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(rows(page, 'Singles').first()).toBeVisible();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeFocused();
		await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('pages with Show more to the end of the ranking', async ({ page }) => {
		await page.goto('/rankings');
		const more = page.getByRole('button', { name: 'Show more' });
		for (const count of [50, 75, 100]) {
			await more.click();
			await expect(rows(page, 'Doubles')).toHaveCount(count);
			await expect(
				rows(page, 'Doubles')
					.nth(count - 25)
					.getByRole('link')
			).toBeFocused();
		}
		await expect(more).toHaveCount(0);
		await expect(page.getByText('Rankings list at most the top 100 players.')).toBeVisible();
	});

	test('Back from a profile keeps a pick made on the page', async ({ page }) => {
		await page.goto('/rankings');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await rows(page, 'Singles').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		await page.goBack();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test("the profile's back link returns to the format picked", async ({ page }) => {
		await page.goto('/rankings');
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await rows(page, 'Singles').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		const back = page.locator('main').getByRole('link', { name: 'Rankings', exact: true });
		await expect(back).toHaveAttribute('href', '/rankings?format=singles');
		await back.click();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test('opens a profile from Doubles, and Back keeps the list', async ({ page }) => {
		await page.goto('/rankings');
		await rows(page, 'Doubles').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		await page.goBack();
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('follows the address when the nav opens Rankings again', async ({ page }) => {
		await page.goto('/rankings');
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);

		await openFromNav(page, 'Rankings');
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
		await expect(rows(page, 'Doubles')).toHaveCount(25);

		// Back and Forward move the page with the address.
		await page.goBack();
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
		await page.goForward();
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
	});

	test('an old link with an area shows the format everywhere', async ({ page }) => {
		await page.goto('/rankings?format=singles&region=Quenmarch&city=Zorvale');
		await expect(page).toHaveURL(/\/rankings\?format=singles$/);
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(rows(page, 'Singles').first()).toBeVisible();
	});

	test('reloads on the pick in the address', async ({ page }) => {
		await page.goto('/rankings');
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/format=singles$/);
		await page.reload();
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(rows(page, 'Singles').first()).toBeVisible();
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the Doubles and Singles lists have no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/rankings');
			await expect(rows(page, 'Doubles')).toHaveCount(25);
			const axe = () =>
				new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
			expect((await axe()).violations).toEqual([]);
			await page.goto('/rankings?format=singles');
			await expect(rows(page, 'Singles').first()).toBeVisible();
			expect((await axe()).violations).toEqual([]);
		});
	}
});

test.describe('at 320px', () => {
	test.use({ viewport: { width: 320, height: 720 } });
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('keeps each reliability meter on one line inside its row', async ({ page }) => {
		await page.goto('/rankings');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		const meters = list(page, 'Doubles').getByRole('img', { name: /^Reliability / });
		await expect(meters.filter({ hasText: 'Not yet reliable' }).first()).toBeVisible();
		const boxes = await meters.evaluateAll((all) =>
			all.map((meter) => {
				const box = meter.getBoundingClientRect();
				const row = meter.closest('li')!.getBoundingClientRect();
				return { height: box.height, right: box.right, rowRight: row.right };
			})
		);
		for (const box of boxes) {
			// One line of text-sm: "Not yet reliable" never wraps under the bar.
			expect(box.height).toBeLessThanOrEqual(24);
			expect(box.right).toBeLessThanOrEqual(box.rowRight);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});
});

test.describe('at 1280px', () => {
	test.use({ viewport: { width: 1280, height: 800 } });
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('the side nav link opens Doubles from a pick', async ({ page }) => {
		await page.goto('/rankings?format=singles');
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await openFromNav(page, 'Rankings');
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
	});
});

test('a signed-out visit goes to sign in', async ({ page }) => {
	await page.goto('/rankings?format=singles');
	await expect(page).toHaveURL(/\/account\/login\?next=/);
});
