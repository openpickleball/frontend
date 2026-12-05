import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNavCurrent, mainNav, signIn } from './helpers';

// Below 1024px the tab bar has Home, Record, Matches, Ratings and Menu. Menu opens a sheet from
// the bottom with the pages that have no tab (Rankings, Players, Events, Profile, Settings) and the help links
// (frontend#386).

const menu = (page: Page) => mainNav(page).getByRole('button', { name: 'Menu' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Menu' });

/** The names of the tab bar's five items, in order. */
function tabNames(page: Page) {
	return mainNav(page)
		.locator(':scope > a, :scope > button')
		.evaluateAll((items) =>
			items.map(
				(item) =>
					item.querySelector(':scope > span[aria-hidden="true"]')?.textContent?.trim() ??
					item.textContent?.trim()
			)
		);
}

for (const [who, email] of [
	['a player', VERIFIED_EMAIL],
	['an organizer member', ORGANIZER_EMAIL]
] as const) {
	test(`${who} gets the same five items in the tab bar`, async ({ page }) => {
		await signIn(page, email, MOCK_PASSWORD);
		expect(await tabNames(page)).toEqual(['Home', 'Record', 'Matches', 'Ratings', 'Menu']);
		await expect(mainNav(page).getByRole('link', { name: 'Players' })).toHaveCount(0);
		await expect(mainNav(page).getByRole('link', { name: 'Rankings' })).toHaveCount(0);
		await expect(mainNav(page).getByRole('link', { name: 'Profile' })).toHaveCount(0);
		await expect(mainNav(page).getByRole('link', { name: 'Events' })).toHaveCount(0);
	});
}

test('the menu lists Rankings, Players, Profile, Settings and the help links for a player', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	const more = sheet(page).getByRole('navigation', { name: 'More' });
	await expect(more.getByRole('link')).toHaveText(['Rankings', 'Players', 'Profile', 'Settings']);
	await expect(sheet(page).getByRole('heading', { level: 3, name: 'Help' })).toBeVisible();
	await expect(sheet(page).getByRole('button', { name: 'Send feedback' })).toBeVisible();
	await expect(sheet(page).getByRole('link', { name: /^Help for/ })).toHaveText([
		'Help for players',
		'Help for partners'
	]);
});

test('the menu lists Events between Players and Profile, and organizer help, for a member', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	const more = sheet(page).getByRole('navigation', { name: 'More' });
	await expect(more.getByRole('link')).toHaveText([
		'Rankings',
		'Players',
		'Events',
		'Profile',
		'Settings'
	]);
	await expect(sheet(page).getByRole('link', { name: /^Help for/ })).toHaveText([
		'Help for players',
		'Help for organizers',
		'Help for partners'
	]);
});

test('focus moves into the sheet, and Escape closes it and gives focus back to Menu', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await menu(page).focus();
	await page.keyboard.press('Enter');
	await expect(sheet(page)).toBeVisible();
	await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
	await expect(sheet(page).getByRole('link', { name: 'Rankings', exact: true })).toBeFocused();
	// Tab stays inside the sheet.
	for (let i = 0; i < 8; i++) {
		await page.keyboard.press('Tab');
		expect(await sheet(page).evaluate((dialog) => dialog.contains(document.activeElement))).toBe(
			true
		);
	}
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toHaveCount(0);
	await expect(menu(page)).toBeFocused();
	await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

test('the close button and the overlay close the sheet, and focus goes back to Menu', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	await sheet(page).getByRole('button', { name: 'Close' }).click();
	await expect(sheet(page)).toHaveCount(0);
	await expect(menu(page)).toBeFocused();

	await menu(page).click();
	await expect(sheet(page)).toBeVisible();
	// The overlay covers the page above the sheet.
	await page.mouse.click(10, 10);
	await expect(sheet(page)).toHaveCount(0);
	await expect(menu(page)).toBeFocused();
});

test('choosing a page in the menu goes there and closes the sheet', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	await sheet(page).getByRole('link', { name: 'Profile' }).click();
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
	await expect(sheet(page)).toHaveCount(0);
});

test('Menu looks current on Rankings, Players, Profile, Settings and its pages, and not on a tab page', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(menu(page)).not.toHaveAttribute('data-current');
	await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(1);
	await page.goto('/profile');
	await expectNavCurrent(page, 'Profile');
	// The tab bar marks no tab as the current page.
	await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(0);
	await page.goto('/profile/details');
	await expectNavCurrent(page, 'Profile');
	await page.goto('/settings');
	await expectNavCurrent(page, 'Settings');
	await page.goto('/profile/security');
	await expectNavCurrent(page, 'Settings');
	await page.goto('/account/sessions');
	await expectNavCurrent(page, 'Settings');
	await page.goto('/players');
	await expectNavCurrent(page, 'Players');
	await page.goto('/rankings');
	await expectNavCurrent(page, 'Rankings');
});

test('the player reaches Settings from the menu at 320px, with no sideways scroll', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	await sheet(page).getByRole('link', { name: 'Settings' }).click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(sheet(page)).toHaveCount(0);
	await expectNavCurrent(page, 'Settings');
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
	).toBeLessThanOrEqual(0);
});

test('the player reaches Profile at 320px with no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile');
	await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
	).toBeLessThanOrEqual(0);
});

test('from 1024px the side nav reaches Settings, next to Profile', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await mainNav(page).getByRole('link', { name: 'Settings', exact: true }).click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expectNavCurrent(page, 'Settings');
});

test('Menu looks current on Events for an organizer member', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto('/organizer');
	await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
	await expectNavCurrent(page, 'Events');
});

test('at 320px the open sheet has 44px targets and no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await menu(page).click();
	await expect(sheet(page)).toBeVisible();
	const targets = await sheet(page)
		.locator('a, button')
		.evaluateAll((items) =>
			items.map((item) => {
				const box = item.getBoundingClientRect();
				return { name: item.textContent?.trim(), width: box.width, height: box.height };
			})
		);
	expect(targets.length).toBe(10);
	for (const target of targets) {
		expect(target.height, target.name).toBeGreaterThanOrEqual(44);
		expect(target.width, target.name).toBeGreaterThanOrEqual(44);
	}
	const sideways = await sheet(page).evaluate((dialog) => ({
		page: document.documentElement.scrollWidth,
		sheet: dialog.scrollWidth - dialog.clientWidth,
		right: dialog.getBoundingClientRect().right
	}));
	expect(sideways.page).toBeLessThanOrEqual(320);
	expect(sideways.sheet).toBe(0);
	expect(sideways.right).toBeLessThanOrEqual(320);
});

test('the sheet fades in, and reduced motion gets no motion', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const animations = () =>
		page.evaluate(() =>
			['[data-slot="sheet-content"]', '[data-slot="sheet-overlay"]'].map(
				(selector) => getComputedStyle(document.querySelector(selector)!).animationName
			)
		);
	await menu(page).click();
	await expect(sheet(page)).toBeVisible();
	expect(await animations()).toEqual(['fade-in', 'fade-in']);
	await page.keyboard.press('Escape');

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await menu(page).click();
	await expect(sheet(page)).toBeVisible();
	expect(await animations()).toEqual(['none', 'none']);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the open menu has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
		await page.goto('/organizer');
		await menu(page).click();
		await expect(sheet(page)).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}

test('from 1024px there is no Menu, and the side nav lists every page', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await expect(menu(page)).toHaveCount(0);
	await expect(mainNav(page).getByRole('link')).toHaveText([
		/^\s*Home/,
		/^\s*Notifications/,
		'Record a match',
		'Matches',
		'Ratings',
		'Rankings',
		'Players',
		'Events',
		'Profile',
		'Settings'
	]);
});
