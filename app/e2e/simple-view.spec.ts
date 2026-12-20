import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { mainNav, signIn, tabTo } from './helpers';

// Simple view (frontend#758): on with the keyboard, kept after a reload, off by touch. The e2e
// build has the API mocks on, so it is offered before the release.

const simpleSwitch = (page: Page) => page.getByRole('switch', { name: 'Simple view' });
const backToHome = (page: Page) => page.getByRole('link', { name: 'Back to Home', exact: true });
const bell = (page: Page) => page.getByRole('link', { name: /^Notifications/ });

test('Simple view turns on with the keyboard, stays after a reload, and turns off by touch', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	await expect(page.getByRole('heading', { level: 2, name: 'Display' })).toBeVisible();
	await expect(simpleSwitch(page)).not.toBeChecked();

	// On: Tab to the switch, then Space.
	await tabTo(page, simpleSwitch(page), { max: 60 });
	await page.keyboard.press('Space');
	await expect(page).toHaveURL(/\/simple-view$/);
	const title = page.getByRole('heading', { level: 1, name: 'Simple view is on' });
	await expect(title).toBeFocused();
	await expect(mainNav(page)).toHaveCount(0);
	await expect(bell(page)).toHaveCount(0);
	await expect(backToHome(page)).toBeVisible();
	const box = await backToHome(page).boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(64);
	// The source code link stays.
	await expect(page.getByRole('link', { name: /View the source code/ })).toBeVisible();

	// The choice is kept on the device.
	await page.reload();
	await expect(title).toBeVisible();
	await expect(backToHome(page)).toBeVisible();
	await expect(mainNav(page)).toHaveCount(0);

	// Off: tap the switch in Settings.
	await page.goto('/settings');
	await expect(backToHome(page)).toBeVisible();
	await expect(simpleSwitch(page)).toBeChecked();
	await simpleSwitch(page).tap();
	await expect(page.getByRole('status').filter({ hasText: 'Simple view is off.' })).toHaveText(
		'Simple view is off. You can turn it on again here.'
	);
	await expect(simpleSwitch(page)).not.toBeChecked();
	await expect(simpleSwitch(page)).toBeFocused();
	await expect(mainNav(page)).toBeVisible();
	await expect(backToHome(page)).toHaveCount(0);

	// Off stays off, and the note was for that visit only.
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(mainNav(page)).toBeVisible();
	await expect(page.getByText('Simple view is off.')).toHaveCount(0);
	await page.goto('/simple-view');
	await expect(page).toHaveURL(/\/settings$/);
});
