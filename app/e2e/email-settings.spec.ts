import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MINOR_PLAYER,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, openFromNav, savePlayer, signIn } from './helpers';

// The Emails section on Settings (frontend#784): the recorded match email and the rating change
// email, where both emails link. Runs against PUBLIC_API_MOCK=all. Made-up players.

const recorded = (page: Page) =>
	page.getByRole('switch', { name: 'Email me when a match is recorded for me' });
const rating = (page: Page) =>
	page.getByRole('switch', { name: 'Email me when my rating changes' });

for (const [who, email] of [
	['a player', VERIFIED_EMAIL],
	['a player aged 13 to 17', MINOR_PLAYER.accountEmail as string]
] as const) {
	test(`${who} turns both emails off, and one on again, and the choice stays`, async ({ page }) => {
		await signIn(page, email, MOCK_PASSWORD);
		await page.goto('/settings');
		await expect(recorded(page)).toBeChecked();
		await expect(rating(page)).toBeChecked();

		await savePlayer(page, () => recorded(page).click());
		await savePlayer(page, () => rating(page).click());
		await page.reload();
		await expect(recorded(page)).not.toBeChecked();
		await expect(rating(page)).not.toBeChecked();

		await savePlayer(page, () => rating(page).click());
		await page.reload();
		await expect(rating(page)).toBeChecked();
		await expect(recorded(page)).not.toBeChecked();
	});
}

test('the keyboard reaches both switches and moves them', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	await expect(recorded(page)).toBeChecked();
	await recorded(page).focus();
	await savePlayer(page, () => page.keyboard.press('Space'));
	await expect(recorded(page)).not.toBeChecked();
	await page.keyboard.press('Tab');
	await expect(rating(page)).toBeFocused();
	await savePlayer(page, () => page.keyboard.press('Enter'));
	await expect(rating(page)).not.toBeChecked();
	await expectNoAxeViolations(page);
});

test('a failed save says so and puts the switch back', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	await expect(recorded(page)).toBeChecked();
	await page.evaluate(() => window.__openMock!.failNext('PATCH', '/api/v1/me/player', 500));
	await recorded(page).click();
	const section = page.getByRole('region', { name: 'Emails' });
	await expect(section.getByRole('alert')).toBeVisible();
	await expect(recorded(page)).toBeChecked();
	await expectNoAxeViolations(page);

	await savePlayer(page, () => recorded(page).click());
	await expect(recorded(page)).not.toBeChecked();
	await expect(section.getByRole('alert')).toHaveCount(0);
});

test('a failed read says so, and Try again reads the settings', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	// Home has read the player, so the failure is left for Settings.
	await expect(page.getByTestId('my-code')).toBeVisible();
	await page.evaluate(() => window.__openMock!.failNext('GET', '/api/v1/me/player', 500));
	await openFromNav(page, 'Settings');
	const section = page.getByRole('region', { name: 'Emails' });
	await expect(section.getByText(/^We can't load your settings right now\./)).toBeVisible();
	await section.getByRole('button', { name: 'Try again' }).click();
	await expect(recorded(page)).toBeChecked();
	await expect(rating(page)).toBeChecked();
});

test('an account with no player has no Emails section', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	// Home has read the player, so the read below is made on Settings.
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
	const read = page.waitForResponse((response) => response.url().endsWith('/api/v1/me/player'));
	await openFromNav(page, 'Settings');
	expect((await read).status()).toBe(404);
	await expect(page.getByRole('heading', { level: 2, name: 'Privacy' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Emails' })).toHaveCount(0);
});
