import type { Locator } from '@playwright/test';
import { expect, test } from '../e2e/fixtures';
import { buttonSizes, expectWhole, largeText, toastWith } from '../e2e/toast-helpers';

// The install offer is the one toast with two buttons, and only a build with the mocks off makes it
// (frontend#930). Chromium's own `beforeinstallprompt` is faked.

const sameRow = (toast: Locator) =>
	toast
		.locator('[data-button]')
		.evaluateAll(
			(buttons) =>
				buttons.length === 2 &&
				buttons[0].getBoundingClientRect().top === buttons[1].getBoundingClientRect().top
		);

for (const scheme of ['light', 'dark'] as const) {
	for (const [width, height] of [
		[320, 568],
		[390, 844]
	]) {
		for (const large of [false, true]) {
			const where = `${scheme}, ${width}px, ${large ? 200 : 100}% text`;

			test(`both buttons of the install offer are in one row in its toast: ${where}`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height });
				await page.emulateMedia({ colorScheme: scheme });
				if (large) await largeText(page);
				await page.goto('/');
				const toast = toastWith(page, 'Install the OPEN app');
				// The app may not be listening yet, so offer until the toast shows.
				await expect(async () => {
					await page.evaluate(() => {
						const event = new Event('beforeinstallprompt', { cancelable: true });
						window.dispatchEvent(Object.assign(event, { prompt: async () => {} }));
					});
					await expect(toast).toBeVisible({ timeout: 500 });
				}).toPass();

				// Signed out, so there is no tab bar. The toast still sits where it would be.
				await expectWhole(toast, height - 64);
				expect(await sameRow(toast)).toBe(true);
				for (const button of await buttonSizes(toast)) {
					expect(button.height).toBeGreaterThanOrEqual(44);
					if (large) expect(button.font).toBeGreaterThan(16);
					else expect(button.font).toBe(16);
				}
			});
		}
	}
}
