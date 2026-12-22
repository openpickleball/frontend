import type { Page } from '@playwright/test';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { expectNoAxeViolations, signIn, tabTo } from './helpers';

// How community stats work (frontend#795). Runs against PUBLIC_API_MOCK=all, signed in as the
// made-up player Tamsin Vale.

const WAYS_OUT = [
	['Appear in rankings', 'privacy-ranking'],
	['Age', 'privacy-age_group'],
	['Gender', 'privacy-gender_division'],
	['City and region', 'privacy-city_region'],
	['Appear in rankings for my area', 'privacy-area_ranking']
] as const;

const row = (page: Page, name: string) =>
	page
		.getByRole('region', { name: 'How to opt out' })
		.getByRole('link')
		.filter({ has: page.getByText(name, { exact: true }) });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('is one tap from Profile visibility, and each setting is one tap back', async ({ page }) => {
	await page.goto('/profile/privacy');
	await page.getByRole('link', { name: 'How community stats work' }).click();
	await expect(page).toHaveURL('/community-stats');
	await expect(page).toHaveTitle('How community stats work · OPEN Pickleball');
	for (const [name, id] of WAYS_OUT) {
		await row(page, name).click();
		await expect(page).toHaveURL(`/profile/privacy#${id}`);
		const control = page.getByRole('switch', { name, exact: true });
		await expect(control).toBeFocused();
		await expect(control).toBeInViewport();
		await page.goBack();
		await expect(page).toHaveURL('/community-stats');
	}
});

test('works by keyboard, from the row to turning the setting off', async ({ page }) => {
	await page.goto('/community-stats');
	await expect(row(page, 'Age')).toBeVisible();
	await tabTo(page, row(page, 'Age'));
	await page.keyboard.press('Enter');
	const age = page.getByRole('switch', { name: 'Age', exact: true });
	await expect(age).toBeFocused();
	await page.keyboard.press('Space');
	await expect(age).not.toBeChecked();
});

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`fits ${width}px with no sideways scroll or AA violation (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			for (const [path, ready] of [
				['/community-stats', "What you can't opt out of"],
				['/profile/privacy', 'Appear in rankings for my area']
			]) {
				await page.goto(path);
				await expect(page.getByText(ready, { exact: true })).toBeVisible();
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(over, path).toBe(0);
				await expectNoAxeViolations(page);
			}
		});
	}
}
