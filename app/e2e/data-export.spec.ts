import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_KEYS, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. The mock asks for a reauthentication before an export
// request, because a sign-in does not count as one, and gives every request the fixed key
// MOCK_KEYS.dataExport, which downloads once (src/lib/mocks/store.ts). Each test has its own
// mock state.

const LINK = `/account/export/${MOCK_KEYS.dataExport}`;

/** Press Tab until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 20; i++) {
		await page.keyboard.press('Tab');
		if (await target.evaluate((el) => el === document.activeElement)) break;
	}
	await expect(target).toBeFocused();
}

test('asks for a copy with the password, downloads it once, then the link is used', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/data');
	await expect(page.getByRole('heading', { level: 1, name: 'Copy of your data' })).toBeVisible();

	// Keyboard only: Tab reaches the button, Enter presses it.
	const ask = page.getByRole('button', { name: 'Email me a download link' });
	await tabTo(page, ask);
	await page.keyboard.press('Enter');

	// The backend wants a recent password: the one prompt asks for it, then the request goes again.
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt).toBeVisible();
	await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(prompt).toBeHidden();

	await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toContainText(
		`Check your email at ${VERIFIED_EMAIL} for the download link.`
	);

	// The link from the email. Opening it sends nothing; the button downloads the file.
	await page.goto(LINK);
	await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
	await expect(page.getByRole('heading', { level: 1, name: 'Download your data' })).toBeVisible();
	await expect(page).toHaveTitle('Download your data · OPEN Pickleball');
	// Keyboard only here too: Tab to Download, Enter.
	await tabTo(page, page.getByRole('button', { name: 'Download your data' }));
	const downloading = page.waitForEvent('download');
	await page.keyboard.press('Enter');
	const download = await downloading;
	expect(download.suggestedFilename()).toBe('open-data-export.json');
	const text = await readFile(await download.path(), 'utf8');
	const body = JSON.parse(text) as Record<string, unknown>;
	expect(body).toMatchObject({ format_version: '4', account: { email: VERIFIED_EMAIL } });

	const saved = page.getByRole('heading', { level: 1, name: 'Your data is saved' });
	await expect(saved).toBeVisible();
	await expect(saved).toBeFocused();
	await expect(page.getByRole('button', { name: 'Download your data' })).toHaveCount(0);

	// Save again saves the same file once more, with the key already spent.
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Save again' })).toBeFocused();
	const again = page.waitForEvent('download');
	await page.keyboard.press('Enter');
	const second = await again;
	expect(second.suggestedFilename()).toBe('open-data-export.json');
	expect(await readFile(await second.path(), 'utf8')).toBe(text);

	await page.keyboard.press('Tab');
	const copy = page.getByRole('link', { name: 'Copy of your data' });
	await expect(copy).toBeFocused();
	await expect(copy).toHaveAttribute('href', '/profile/data');

	// The key worked once: opening the same link again says it is used.
	await page.goto(LINK);
	await page.getByRole('button', { name: 'Download your data' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: "This link doesn't work anymore" })
	).toBeVisible();
	await page.getByRole('link', { name: 'Copy of your data' }).click();
	await expect(page).toHaveURL(/\/profile\/data$/);
});

test('a signed-out visit to the link signs in, then comes back to the same link', async ({
	page
}) => {
	await page.goto(LINK);
	await expect(page).toHaveURL(new RegExp(`/account/login\\?next=${encodeURIComponent(LINK)}$`));
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(new RegExp(`${LINK}$`));
	await expect(page.getByRole('heading', { level: 1, name: 'Download your data' })).toBeVisible();
});

for (const scheme of ['dark', 'light'] as const) {
	test(`both pages have no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		for (const path of ['/profile/data', LINK]) {
			await page.goto(path);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations, path).toEqual([]);
		}
	});
}
