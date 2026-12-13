import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
	LINK_HANDLES,
	LINK_REQUESTS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// Connected apps (frontend#277), against PUBLIC_API_MOCK=all. The mock has no platform, so
// Playwright stands in for it. Made-up players and apps only.

const PATH = '/profile/connected-apps';
const EMPTY = 'No apps are linked to your OPEN account.';

const rows = (page: Page) => page.getByTestId('linked-app');
const removeButton = (page: Page, name: string) =>
	page.getByRole('button', { name: `Remove access for ${name}`, exact: true });
const dialog = (page: Page) => page.getByRole('alertdialog');
const confirm = (page: Page) =>
	dialog(page).getByRole('button', { name: 'Remove access', exact: true });
const removedText = (name: string) => `${name} is no longer linked to your OPEN account.`;

/** Allow a request on the consent page, which then opens the made-up platform. */
async function allowLink(page: Page, handle: string) {
	await page
		.context()
		.route(/^https:\/\/[a-z-]+\.example\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>Platform</title><h1>Platform</h1>' })
		);
	await page.goto(`/link/consent?request=${handle}`);
	await page.getByRole('button', { name: 'Allow', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Platform' })).toBeVisible();
}

async function scan(page: Page) {
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((a) => a.effect?.getTiming().iterations !== Infinity)
				.map((a) => a.finished.catch(() => undefined))
		)
	);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

const sidewaysScroll = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('an allowed app shows, is removed by keyboard, and stays gone after a reload', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(PATH);
	await expect(page.getByText(EMPTY)).toBeVisible();
	await expect(rows(page)).toHaveCount(0);

	await allowLink(page, LINK_HANDLES.platform);
	await page.goto('/settings');
	await page.getByRole('link', { name: /^Connected apps/ }).click();
	await expect(page).toHaveURL(PATH);
	await expect(page).toHaveTitle('Connected apps · OPEN Pickleball');
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page)).toContainText("It's a partner platform. OPEN doesn't run it.");
	await expect(rows(page)).toContainText(
		'See your OPEN player ID and the link to your OPEN profile.'
	);
	await expect(rows(page)).toContainText('Not used yet');

	// Escape first: nothing changes, and focus is back on the button.
	await removeButton(page, 'Paddle Planner').focus();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toHaveAccessibleName('Remove access for Paddle Planner?');
	await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	await expect(removeButton(page, 'Paddle Planner')).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(confirm(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toHaveCount(0);
	const message = page.getByText(removedText('Paddle Planner'));
	await expect(message).toBeVisible();
	await expect(page.locator(':focus')).toContainText(removedText('Paddle Planner'));
	await expect(page.getByText(EMPTY)).toBeVisible();

	await page.reload();
	await expect(page.getByText(EMPTY)).toBeVisible();
	await expect(message).toHaveCount(0);
});

test('a removal that loses the connection keeps the app, and works on a retry', async ({
	page,
	context
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(PATH);
	await expect(rows(page)).toHaveCount(2);
	await removeButton(page, 'Larkspur Sign-ups').click();
	await context.setOffline(true);
	await confirm(page).click();
	await expect(dialog(page).getByRole('alert')).toBeVisible();
	await expect(rows(page)).toHaveCount(2);

	await context.setOffline(false);
	await confirm(page).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(page.getByText(removedText('Larkspur Sign-ups'))).toBeVisible();
	await expect(rows(page)).toHaveCount(1);
	await expect(removeButton(page, 'Paddle Planner')).toBeVisible();
});

test('a list that does not load can be tried again', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	// The row shows once the app and its mocks have started, so the failure is set in time.
	const row = page.getByRole('link', { name: /^Connected apps/ });
	await expect(row).toBeVisible();
	await page.evaluate(() => window.__openMock!.failNext('GET', '/api/v1/me/linked-apps', 500));
	await row.click();
	await expect(page.getByRole('alert')).toContainText("We can't load your connected apps");
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(rows(page)).toHaveCount(2);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the longest names fit at 320px, page and confirm, with no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 568 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await allowLink(page, LINK_HANDLES.longNames);
		await page.goto(PATH);
		const name = LINK_REQUESTS.find((r) => r.handle === LINK_HANDLES.longNames)!.application;
		await expect(removeButton(page, name)).toBeVisible();
		expect(await sidewaysScroll(page)).toBe(0);
		await scan(page);

		await removeButton(page, name).click();
		await expect(dialog(page)).toBeVisible();
		expect(await sidewaysScroll(page)).toBe(0);
		expect(await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
		// Nothing of it is above the screen, where no scroll reaches.
		expect((await dialog(page).boundingBox())!.y).toBeGreaterThanOrEqual(0);
		await scan(page);
		await confirm(page).click();
		await expect(page.getByText(removedText(name))).toBeVisible();
		expect(await sidewaysScroll(page)).toBe(0);
	});
}
