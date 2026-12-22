import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import {
	accountButton,
	accountMenu,
	accountRow,
	expectNavCurrent,
	mainNav,
	openAccountMenu,
	signIn
} from './helpers';

// The account menu (frontend#527). From 1024px it is a dropdown above the account button in the
// side nav foot. Below 1024px it is the sheet the Account tab opens. Both hold Settings, Simple view
// (frontend#764), Send feedback and Sign out, in that order.

const ITEMS = ['Settings', 'Simple view', 'Send feedback', 'Sign out'];

for (const [who, email, tabs] of [
	['a player', VERIFIED_EMAIL, ['Home', 'Record', 'Players']],
	['an organizer member', ORGANIZER_EMAIL, ['Home', 'Record', 'Players', 'Organize']]
] as const) {
	test(`${who} has the right tabs, and the Account tab last, on a phone`, async ({ page }) => {
		await signIn(page, email, MOCK_PASSWORD);
		await expect(mainNav(page).getByRole('link')).toHaveText(tabs);
		await expect(mainNav(page).locator(':scope > *').last()).toHaveAccessibleName('Account');
		await expect(mainNav(page).getByRole('link', { name: 'Settings' })).toHaveCount(0);
	});

	test(`${who} gets the same account items in the sheet`, async ({ page }) => {
		await signIn(page, email, MOCK_PASSWORD);
		const sheet = await openAccountMenu(page);
		await expect(sheet.locator('a, button').filter({ hasNotText: /^$/ })).toContainText(ITEMS);
		// No pages and no help links: those are tabs, or in Settings. No Edit details either.
		await expect(sheet.getByRole('link', { name: 'Edit details' })).toHaveCount(0);
		await expect(sheet.getByRole('link', { name: /^Help for/ })).toHaveCount(0);
		await expect(sheet.getByRole('link', { name: 'Organize' })).toHaveCount(0);
		await expect(sheet.getByRole('link', { name: 'Public profile' })).toHaveCount(0);
	});
}

test('from 1024px the menu has the same items in the same order, and no Public profile', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const menu = await openAccountMenu(page);
	await expect(menu.getByRole('menuitem')).toHaveText(ITEMS);
	await expect(menu.getByRole('menuitem', { name: 'Public profile' })).toHaveCount(0);
});

test('keyboard: the sheet takes focus, Escape closes it and gives focus back to the tab', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await accountButton(page).focus();
	await page.keyboard.press('Enter');
	const sheet = accountMenu(page);
	await expect(sheet).toBeVisible();
	await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'true');
	for (let i = 0; i < 8; i++) {
		await page.keyboard.press('Tab');
		expect(await sheet.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
	}
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await expect(accountButton(page)).toBeFocused();
});

test('keyboard: the dropdown opens on Enter, moves with the arrows and closes on Escape', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await accountButton(page).focus();
	await page.keyboard.press('Enter');
	await expect(accountRow(page, 'Settings')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(accountRow(page, 'Simple view')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(accountRow(page, 'Send feedback')).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/settings$/);
	await expect(accountMenu(page)).toHaveCount(0);

	await accountButton(page).focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Escape');
	await expect(accountMenu(page)).toHaveCount(0);
	await expect(accountButton(page)).toBeFocused();
});

test('Settings goes to its page from the menu', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openAccountMenu(page);
	await accountRow(page, 'Settings').click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test('Send feedback opens the form, and Sign out signs out', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openAccountMenu(page);
	await accountRow(page, 'Send feedback').click();
	await expect(page.getByRole('dialog', { name: 'Send feedback' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog', { name: 'Send feedback' })).toHaveCount(0);

	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
	await expect(page).toHaveURL(/\/account\/login$/);
});

test('feedback and the sign out warning give focus back to the account button or tab', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openAccountMenu(page);
	await accountRow(page, 'Send feedback').click();
	const dialog = page.getByRole('dialog', { name: 'Send feedback' });
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(accountButton(page)).toBeFocused();

	// The sheet or menu opens again, and the dialog's own Close button returns focus the same way.
	await openAccountMenu(page);
	await accountRow(page, 'Send feedback').click();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(accountButton(page)).toBeFocused();
});

test('on a desktop, the dropdown path gives focus back to the account button too', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openAccountMenu(page);
	await accountRow(page, 'Send feedback').click();
	const dialog = page.getByRole('dialog', { name: 'Send feedback' });
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(accountButton(page)).toBeFocused();
});

test('the account button looks current on every Settings page, and the row says which', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(accountButton(page)).not.toHaveAttribute('data-current');
	for (const path of [
		'/settings',
		'/profile/details',
		'/profile/security',
		'/profile/two-factor',
		'/profile/passkeys',
		'/profile/privacy',
		'/profile/connected-apps',
		'/profile/data',
		'/community-stats',
		'/account/sessions'
	]) {
		await page.goto(path);
		await expectNavCurrent(page, 'Settings');
	}
	for (const path of ['/', '/players', '/notifications', '/matches']) {
		await page.goto(path);
		await expect(accountButton(page)).not.toHaveAttribute('data-current');
	}
});

test('Record a match and Organize are tabs, current on their own pages', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expectNavCurrent(page, 'Record a match');
	await page.goto('/organizer');
	await expectNavCurrent(page, 'Organize');
	await expect(accountButton(page)).not.toHaveAttribute('data-current');
});

test('Profile visibility links to how others see the profile', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/privacy');
	const link = page.locator('#main').getByRole('link', { name: 'See how others see your profile' });
	await expect(link).toHaveAttribute('href', /^\/players\/P-/);
	await link.click();
	await expect(page).toHaveURL(/\/players\/P-/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
});

test('at 320px the open sheet has 44px targets and no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	const sheet = await openAccountMenu(page);
	const targets = await sheet.locator('a, button').evaluateAll((items) =>
		items.map((item) => {
			const box = item.getBoundingClientRect();
			return { name: item.textContent?.trim(), width: box.width, height: box.height };
		})
	);
	// Settings, Simple view, Send feedback, Sign out, and the close button.
	expect(targets).toHaveLength(5);
	for (const target of targets) {
		expect(target.height, target.name).toBeGreaterThanOrEqual(44);
		expect(target.width, target.name).toBeGreaterThanOrEqual(44);
	}
	const sideways = await sheet.evaluate((dialog) => ({
		page: document.documentElement.scrollWidth,
		sheet: dialog.scrollWidth - dialog.clientWidth
	}));
	expect(sideways.page).toBeLessThanOrEqual(320);
	expect(sideways.sheet).toBe(0);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the open sheet has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
		await page.goto('/profile/privacy');
		await openAccountMenu(page);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	test(`the open dropdown has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/profile/details');
		await openAccountMenu(page);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
