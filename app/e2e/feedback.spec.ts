import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { accountButton, accountRow, openAccountMenu, signIn } from './helpers';

// The feedback form lives on tally.so. These tests never reach it: a small stand-in page answers
// every tally.so request and posts the message Tally's embed posts once the form is there. The
// real form is never submitted.
const STAND_IN = `<!doctype html>
<html lang="en">
	<head><title>Feedback form</title></head>
	<body>
		<main>
			<label for="feedback">Feedback</label>
			<textarea id="feedback"></textarea>
			<button type="submit">Submit</button>
		</main>
		<script>
			parent.postMessage(JSON.stringify({ event: 'Tally.FormLoaded', payload: { formId: 'EqWB5B' } }), '*');
		</script>
	</body>
</html>`;

/** Stand in for Tally, and record every address asked for there. */
async function standInForTally(page: Page) {
	const asked: string[] = [];
	await page.route('https://tally.so/**', (route) => {
		asked.push(route.request().url());
		return route.fulfill({ contentType: 'text/html', body: STAND_IN });
	});
	return asked;
}

async function expectNoAxeViolations(page: Page) {
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

async function openAndClose(page: Page, asked: string[], fromAccountMenu = false) {
	// Nothing goes to Tally until the player opens the form.
	expect(asked).toEqual([]);

	const button = page.getByRole('button', { name: 'Send feedback' });
	// From the account menu, the row opens the dialog and the menu is gone, so focus goes back to
	// the account button (or the Account tab on a phone).
	const open = async () => {
		if (fromAccountMenu) {
			await openAccountMenu(page);
			await accountRow(page, 'Send feedback').click();
		} else {
			await expect(button).toBeVisible();
			await button.click();
		}
	};
	await open();
	const dialog = page.getByRole('dialog', { name: 'Send feedback' });
	await expect(dialog).toBeVisible();
	const form = page.frameLocator('iframe[title="Feedback form"]');
	await expect(form.getByLabel('Feedback')).toBeVisible();
	await expect(dialog.getByText('Loading the form')).toHaveCount(0);
	// The embed address carries no personal data: the form id and the display option only.
	expect(asked).toEqual(['https://tally.so/embed/EqWB5B?hideTitle=1']);

	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(fromAccountMenu ? accountButton(page) : button).toBeFocused();

	await open();
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(fromAccountMenu ? accountButton(page) : button).toBeFocused();
}

test.describe('Send feedback', () => {
	test('opens and closes from Settings on a phone', async ({ page }) => {
		const asked = await standInForTally(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/settings');
		await expect(page.getByRole('heading', { level: 2, name: 'Help and about' })).toBeVisible();
		await openAndClose(page, asked);
	});

	test('opens and closes from the account menu on a desktop', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		const asked = await standInForTally(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await openAndClose(page, asked, true);
	});

	test('the dialog is centered on a phone, with room either side', async ({ page }) => {
		await standInForTally(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/settings');
		await page.getByRole('button', { name: 'Send feedback' }).click();
		const box = await page.getByRole('dialog').boundingBox();
		const viewport = page.viewportSize();
		expect(box && viewport).toBeTruthy();
		if (!box || !viewport) return;
		expect(box.x).toBeCloseTo(16, 0);
		expect(viewport.width - box.x - box.width).toBeCloseTo(16, 0);
		expect(Math.abs(box.y - (viewport.height - box.y - box.height))).toBeLessThanOrEqual(2);
	});

	test('offers the form in a new tab when the device is offline', async ({ page, context }) => {
		const asked = await standInForTally(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/settings');
		await expect(page.getByRole('heading', { level: 2, name: 'Help and about' })).toBeVisible();
		await context.setOffline(true);
		// The page learns it is offline a moment after this call returns. Opening the form before
		// then would load the stand-in form instead of the fallback.
		await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
		await page.getByRole('button', { name: 'Send feedback' }).click();
		const link = page.getByRole('link', { name: /open the form in a new tab/ });
		await expect(link).toHaveAttribute('href', 'https://tally.so/r/EqWB5B');
		await expect(link).toHaveAttribute('target', '_blank');
		expect(asked).toEqual([]);
		await context.setOffline(false);
	});

	test('the open dialog is a white panel with the form and a close button', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await standInForTally(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/settings');
		await page.getByRole('button', { name: 'Send feedback' }).click();
		const dialog = page.getByRole('dialog', { name: 'Send feedback' });
		await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
		// The title only names the dialog: nothing of ours shows above the form.
		await expect(dialog.getByText('Send feedback')).toHaveClass(/sr-only/);
		const panel = await dialog.boundingBox();
		const close = await dialog.getByRole('button', { name: 'Close' }).boundingBox();
		const frame = await page.locator('iframe[title="Feedback form"]').boundingBox();
		expect(panel && close && frame).toBeTruthy();
		if (!panel || !close || !frame) return;
		// The form fills the panel from edge to edge.
		expect(frame.x).toBeCloseTo(panel.x, 0);
		expect(frame.width).toBeCloseTo(panel.width, 0);
		// The close button sits in the top right corner, above the form's own top padding
		// (about 29px in Tally's embed), so it never covers the heading.
		expect(panel.x + panel.width - (close.x + close.width)).toBeLessThanOrEqual(8);
		expect(close.y - panel.y).toBeLessThanOrEqual(8);
		expect(close.y + close.height - frame.y).toBeLessThanOrEqual(29);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the new-tab fallback has no WCAG 2.1 AA violations (${scheme})`, async ({
			page,
			context
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await standInForTally(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto('/settings');
			await expect(page.getByRole('heading', { level: 2, name: 'Help and about' })).toBeVisible();
			await context.setOffline(true);
			await page.getByRole('button', { name: 'Send feedback' }).click();
			await expect(page.getByRole('link', { name: /open the form in a new tab/ })).toBeVisible();
			await expectNoAxeViolations(page);
			await context.setOffline(false);
		});

		test(`the open dialog has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await standInForTally(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto('/settings');
			await page.getByRole('button', { name: 'Send feedback' }).click();
			await expect(
				page.frameLocator('iframe[title="Feedback form"]').getByLabel('Feedback')
			).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});
