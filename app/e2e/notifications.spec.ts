import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
import { mainNav, signIn } from './helpers';

// In-app notifications (frontend#340). The bell shows the Needs you count, or a dot when only
// notifications are unread: in the top bar below 1024px, and on the side nav's logo row from
// 1024px. The made-up player has three unread and three read, and matches waiting on her.

const bell = (page: Page) => page.getByTestId('notifications-bell').filter({ visible: true });
const rows = (page: Page) => page.getByTestId('notification-row');

test.describe('a player with unread notifications', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	});

	test('sees the Needs you count on the bell, never a second number, and opens the list', async ({
		page
	}) => {
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, \d+ needs? you, unread$/);
		// Home is the current page here, not the bell.
		await expect(bell(page)).not.toHaveAttribute('aria-current', 'page');
		await expect(bell(page).getByTestId('needs-you-badge')).toBeVisible();
		// The count replaces the dot, and it is the only number on screen.
		await expect(bell(page).getByTestId('unread-dot')).toHaveCount(0);
		await expect(page.getByTestId('needs-you-badge').filter({ visible: true })).toHaveCount(1);

		await bell(page).click();
		await expect(page).toHaveURL('/notifications');
		await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
		// The bell is the current item, and no nav item is (frontend#634).
		await expect(bell(page)).toHaveAttribute('aria-current', 'page');
		await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(0);
		await expect(page.getByTestId('unread-count')).toHaveText('3 unread');
		// The Needs you row comes first and links to the list.
		const needsYouRow = page.getByTestId('needs-you-row');
		await expect(needsYouRow).toHaveText(/^\s*3 matches need your attention\s*$/);
		await expect(needsYouRow).toHaveAttribute(
			'href',
			`/players/${tamsin.code}/matches?show=needs-you`
		);
		await expect(rows(page)).toHaveCount(6);
		await expect(rows(page).first()).toHaveAccessibleName(
			/^Unread\. A match needs your confirmation/
		);
		await expect(page.getByRole('link', { name: /^Your data export is ready/ })).toHaveAttribute(
			'href',
			'/profile/data'
		);
		const results = await new AxeBuilder({ page }).analyze();
		expect(results.violations).toEqual([]);
	});

	test('opening one marks it read and goes to its match', async ({ page }) => {
		await page.goto('/notifications');
		const first = rows(page).first();
		const href = await first.getAttribute('href');
		expect(href).toMatch(/^\/matches\/M-/);
		await first.click();
		await expect(page).toHaveURL(href!);

		await page.goBack();
		await expect(page.getByTestId('unread-count')).toHaveText('2 unread');
		await expect(rows(page).first()).toHaveAttribute('data-unread', 'false');
		// Read again from the backend, it stays read.
		await page.reload();
		await expect(page.getByTestId('unread-count')).toHaveText('2 unread');
	});

	test('Mark all as read clears the dot', async ({ page }) => {
		await page.goto('/notifications');
		await page.getByRole('button', { name: 'Mark all as read' }).click();
		await expect(page.getByTestId('unread-count')).toHaveText('All read');
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, \d+ needs? you$/);
		await expect(page.getByTestId('unread-dot')).toHaveCount(0);
		await page.reload();
		await expect(page.getByTestId('unread-count')).toHaveText('All read');
		await expect(page.getByTestId('unread-dot')).toHaveCount(0);
	});

	test('the bell follows when the app comes back to the front, with no reload', async ({
		page
	}) => {
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, 3 need you, unread$/);
		await page.evaluate(() => {
			// Read on another device meanwhile.
			window.__openMock!.edit((state) => {
				for (const notification of state.notifications ?? []) notification.readAt ??= 1;
			});
			const now = Date.now.bind(Date);
			Date.now = () => now() + 61_000;
			document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
		});
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, 3 need you$/);
	});

	test('from 1024px, the bell is alone on the side nav logo row, and Notifications has no nav item', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		const side = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
		await expect(side.getByRole('link', { name: /^Notifications/ })).toHaveCount(0);
		await expect(bell(page)).toBeVisible();
		await expect(page.getByRole('banner').getByTestId('notifications-bell')).toHaveCount(1);
		await expect(bell(page).getByTestId('needs-you-badge')).toBeVisible();
		await bell(page).click();
		await expect(page).toHaveURL('/notifications');
		await expect(bell(page)).toHaveAttribute('aria-current', 'page');
		// No nav item is current on the Notifications page.
		await expect(side.getByRole('link', { name: 'Home', exact: true })).not.toHaveAttribute(
			'aria-current',
			'page'
		);
	});
});

test('a fresh load of Players shows the bell count, with no page that loads the code first', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/players');
	await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
	await expect(bell(page)).toHaveAccessibleName(/^Notifications, 3 need you/);
	await expect(bell(page).getByTestId('needs-you-badge')).toHaveText('3');
});

test('a fresh load of Notifications shows the bell count too', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/notifications');
	await expect(bell(page).getByTestId('needs-you-badge')).toHaveText('3');
});

test('a player with no notifications sees the empty state and no dot', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await expect(bell(page)).toHaveAccessibleName('Notifications');
	await expect(page.getByTestId('unread-dot')).toHaveCount(0);
	await bell(page).click();
	await expect(page.getByRole('heading', { name: 'No notifications' })).toBeVisible();
});

test('the Notifications page needs a sign-in', async ({ page }) => {
	await page.goto('/notifications');
	await expect(page).toHaveURL(/\/account\/login/);
});
