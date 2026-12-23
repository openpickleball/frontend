import type { Locator, Page } from '@playwright/test';
import {
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { mainNav, signIn } from './helpers';
import { buttonSizes, expectWhole, largeText, toastWith } from './toast-helpers';

// Long toasts (frontend#927): the whole message, its icon and its button stay inside the toast's
// rounded shape, on the screen and above the tab bar. A toast's button is at least 44px tall, grows
// with the text and has a focus ring that shows on the toast (frontend#930). Runs against
// PUBLIC_API_MOCK=all. The two-button install toast is in e2e-pwa/toasts.spec.ts.

/** Waits for the toast, and keeps it: it does not go away while the pointer is on it. */
async function hold(toast: Locator) {
	await expect(toast).toBeVisible();
	await toast.hover();
}

async function expectWholeAboveNav(page: Page, toast: Locator) {
	await expectWhole(toast, (await mainNav(page).boundingBox())!.y);
}

/** Where the button is: beside the text, or under it. */
const place = (toast: Locator) =>
	toast.evaluate((el) => {
		const text = el.querySelector('[data-content]')!.getBoundingClientRect();
		const button = el.querySelector('[data-button]')!.getBoundingClientRect();
		if (button.top >= text.bottom) return 'under';
		return button.left >= text.right ? 'beside' : 'over the text';
	});

const codeOf = (key: string) => PLAYERS.find((player) => player.key === key)!.code;

/** Record a match with no connection, then go back online: "Your match was sent", with View. */
async function sendQueuedMatch(page: Page) {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await page.context().setOffline(true);
	for (const [label, key] of [
		['Your partner', 'oren'],
		['First opponent', 'kit'],
		['Second opponent', 'bea']
	]) {
		const field = page.getByLabel(`${label}: name or OPEN Code`);
		await field.fill(codeOf(key));
		await field.blur();
		await expect(page.getByTestId('chip').filter({ hasText: codeOf(key) })).toBeVisible();
	}
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('4');
	await page.getByRole('button', { name: 'Record and confirm score' }).click();
	await expect(page.getByText(/Match saved on this device/)).toBeVisible();
	await page.context().setOffline(false);
}

for (const scheme of ['light', 'dark'] as const) {
	for (const [width, height] of [
		[320, 568],
		[390, 844]
	]) {
		const where = `${scheme}, ${width}px, 200% text`;

		test(`a title with a description stays inside its toast: ${where}`, async ({
			page,
			context
		}) => {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			// Share profile's dialog fails to load, so its error toast shows.
			await context.route('**/_app/immutable/**/*.js', async (route) => {
				const response = await route.fetch();
				const body = await response.text();
				if (body.includes('Share your profile')) return route.abort();
				return route.fulfill({ response, body });
			});
			await largeText(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.getByRole('button', { name: 'Share profile', exact: true }).click();
			await expectWholeAboveNav(page, toastWith(page, "Share profile didn't load."));
		});

		test(`a toast with a button stays inside its shape: ${where}`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			await largeText(page);
			await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
			await expectWholeAboveNav(page, toastWith(page, 'This needs two-factor authentication.'));
		});
	}
}

test('a one-line toast at the default text size is a pill', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.getByRole('button', { name: /copy/i }).first().click();
	const toast = toastWith(page, 'Code copied');
	await expectWholeAboveNav(page, toast);
	const { radius, height } = await toast.evaluate((el) => ({
		radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
		height: el.getBoundingClientRect().height
	}));
	expect(radius).toBeGreaterThanOrEqual(height / 2);
});

for (const scheme of ['light', 'dark'] as const) {
	// 320px too: a narrow toast is not only a large-text one.
	for (const [width, height] of [
		[320, 568],
		[390, 844]
	]) {
		test(`a toast's button is 44px tall and its text grows: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
			const toast = toastWith(page, 'This needs two-factor authentication.');
			await hold(toast);
			const [small] = await buttonSizes(toast);
			expect(small.height).toBeGreaterThanOrEqual(44);
			expect(small.font).toBe(16);

			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expect.poll(async () => (await buttonSizes(toast))[0].font).toBeGreaterThan(small.font);
			expect((await buttonSizes(toast))[0].height).toBeGreaterThanOrEqual(44);

			// Smaller text than the default: the button's text follows it, but not below 44px tall.
			await page.evaluate(() => (document.documentElement.style.fontSize = '12px'));
			await expect.poll(async () => (await buttonSizes(toast))[0].font).toBeLessThan(small.font);
			expect((await buttonSizes(toast))[0].height).toBeGreaterThanOrEqual(44);
		});
	}

	test(`a toast's button shows its focus ring on the toast: ${scheme}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
		const toast = toastWith(page, 'This needs two-factor authentication.');
		await hold(toast);
		const ring = await toast.locator('[data-button]').evaluate((button: HTMLElement) => {
			button.focus({ focusVisible: true } as FocusOptions);
			const luminance = (color: string) => {
				const [r, g, b] = color
					.match(/[\d.]+/g)!
					.map((part) => Number(part) / 255)
					.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const style = getComputedStyle(button);
			const [low, high] = [
				luminance(style.outlineColor),
				luminance(getComputedStyle(button.closest('[data-sonner-toast]')!).backgroundColor)
			].sort((a, b) => a - b);
			return {
				style: style.outlineStyle,
				width: parseFloat(style.outlineWidth),
				contrast: (high + 0.05) / (low + 0.05)
			};
		});
		expect(ring.style).toBe('solid');
		expect(ring.width).toBeGreaterThanOrEqual(2);
		expect(ring.contrast).toBeGreaterThanOrEqual(3);
	});
}

test('a long button label goes under the text of its toast', async ({ page }) => {
	await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
	const toast = toastWith(page, 'This needs two-factor authentication.');
	await hold(toast);
	await expect.poll(() => place(toast)).toBe('under');
});

test('a short button label stays beside the text of its toast', async ({ page }) => {
	await sendQueuedMatch(page);
	const toast = toastWith(page, 'Your match was sent');
	await hold(toast);
	await expect.poll(() => place(toast)).toBe('beside');
	expect((await buttonSizes(toast))[0].height).toBeGreaterThanOrEqual(44);
});
