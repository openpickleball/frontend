import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MINOR_PLAYER, MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { readQr } from '../src/lib/ui/qr-code/qr-code-testing';
import { clientNav, expectNoAxeViolations, signIn } from './helpers';

// Share profile (frontend#898): the player's link from Home, by the share menu, a copy or a QR
// code. Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale unless a test says otherwise.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const LINK = `https://app.openpb.org/players/${tamsin.code}`;

const opener = (page: Page) => page.getByRole('button', { name: 'Share profile', exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Share your profile' });

/** A share menu that records what it was given, or none at all, as in some desktop browsers. */
async function shareMenu(page: Page, there: boolean) {
	await page.addInitScript((there) => {
		const w = window as unknown as { __shared: ShareData[] };
		w.__shared = [];
		const set = (name: string, value: unknown) =>
			Object.defineProperty(navigator, name, { configurable: true, value });
		set('canShare', there ? () => true : undefined);
		set('share', there ? async (data: ShareData) => void w.__shared.push(data) : undefined);
	}, there);
}
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared);

test('shares the link from Home in two taps, and sends nothing itself', async ({ page }) => {
	await shareMenu(page, true);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
	await page.waitForLoadState('networkidle');
	const requests: string[] = [];
	page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));

	await opener(page).click();
	await dialog(page).getByRole('button', { name: 'Share link' }).click();
	await expect
		.poll(() => shared(page))
		.toEqual([{ text: 'My OPEN Pickleball profile', url: LINK }]);

	// The QR code is drawn here too: nothing on the network, so no outside service gets the code.
	await expect(
		dialog(page).getByRole('img', { name: 'QR code for your profile link' })
	).toBeVisible();
	expect(requests).toEqual([]);

	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	await expect(opener(page)).toBeFocused();
});

test('copies the link where the device cannot share', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await shareMenu(page, false);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await opener(page).click();
	await expect(dialog(page).getByRole('button', { name: 'Share link' })).toHaveCount(0);
	await dialog(page).getByRole('button', { name: 'Copy link' }).click();
	await expect(dialog(page).getByRole('status')).toHaveText('Link copied.');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
});

for (const scheme of ['light', 'dark'] as const) {
	test(`the QR code holds the link, and the dialog is accessible (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await shareMenu(page, true);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await opener(page).click();
		const qr = dialog(page).getByRole('img', { name: 'QR code for your profile link' });
		await expect(qr).toBeVisible();
		const path = (await qr.locator('path').getAttribute('d'))!;
		expect(readQr(path, (await qr.getAttribute('viewBox'))!).text).toBe(LINK);
		await expectNoAxeViolations(page);
	});
}

test('a player aged 13 to 17 has it too, though not the share card', async ({ page }) => {
	await signIn(page, MINOR_PLAYER.accountEmail as string, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
	await opener(page).click();
	await expect(dialog(page).getByTestId('profile-link')).toHaveText(
		`https://app.openpb.org/players/${MINOR_PLAYER.code}`
	);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: /^Share your/ })).toHaveCount(0);
});

test("is not on another player's page or on your own preview", async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(opener(page)).toBeVisible();
	await clientNav(page, `/players/${oren.code}`);
	await expect(page.getByRole('heading', { level: 1, name: oren.displayName })).toBeVisible();
	await expect(opener(page)).toHaveCount(0);
	await clientNav(page, `/players/${tamsin.code}`);
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: tamsin.displayName })).toBeVisible();
	await expect(opener(page)).toHaveCount(0);
});
