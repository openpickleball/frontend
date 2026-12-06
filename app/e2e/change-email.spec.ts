import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. Each test has its own mock state. The addresses are made up.
const NEW = 'new.address@example.net';

async function openDetails(page: Page) {
	await page.goto('/settings');
	await page.getByRole('link', { name: /^Profile details/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile details' })).toBeVisible();
}

test.describe('Change email', () => {
	test('changes the login email with the keyboard only: confirm it is you, wait, resend, cancel', async ({
		page
	}) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await openDetails(page);

		// Reach the action by keyboard: it is a real button in the Email row.
		const change = page.getByRole('button', { name: 'Change email' });
		await change.focus();
		await page.keyboard.press('Enter');
		const field = page.getByLabel('New email');
		await expect(field).toBeFocused();
		await page.keyboard.type(NEW);
		await page.keyboard.press('Enter');

		// A fresh sign-in is not a recent reauthentication: the prompt asks first.
		const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
		await expect(prompt).toBeVisible();
		await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
		await page.keyboard.press('Enter');
		await expect(prompt).toBeHidden();

		const pending = page.getByTestId('email-change-pending');
		await expect(pending).toContainText(`Waiting for you to confirm ${NEW}`);
		await expect(pending).toContainText(`you still sign in with ${VERIFIED_EMAIL}`);
		await expect(change).toHaveCount(0);

		// The pending change is still there after a reload.
		await page.reload();
		await expect(page.getByTestId('email-change-pending')).toContainText(NEW);

		const resend = page.getByRole('button', { name: 'Send the link again' });
		await resend.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByText(`We sent the link again to ${NEW}.`)).toBeVisible();

		// Within five minutes of confirming it is them, cancelling asks nothing more.
		await page.getByRole('button', { name: 'Cancel the change' }).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByText(/Change cancelled/)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Change email' })).toBeFocused();
	});

	test('refuses the address the player signs in with, before anything is sent', async ({
		page
	}) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await openDetails(page);
		await page.getByRole('button', { name: 'Change email' }).click();
		await page.getByLabel('New email').fill(VERIFIED_EMAIL);
		await page.getByRole('button', { name: 'Send link' }).click();
		await expect(
			page.getByText("That's the address you sign in with now. Enter a different one.")
		).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByLabel('New email')).toBeFocused();
	});

	test('keeps the form open when the player closes the confirmation', async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await openDetails(page);
		await page.getByRole('button', { name: 'Change email' }).click();
		await page.getByLabel('New email').fill(NEW);
		await page.getByRole('button', { name: 'Send link' }).click();
		const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
		await prompt.getByRole('button', { name: 'Cancel' }).click();
		await expect(prompt).toBeHidden();
		await expect(page.getByLabel('New email')).toHaveValue(NEW);
		await expect(page.getByTestId('email-change-pending')).toHaveCount(0);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the form, the error and the pending change have no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await openDetails(page);
			const axe = async () => {
				const results = await new AxeBuilder({ page })
					.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
					.analyze();
				expect(results.violations).toEqual([]);
			};
			await page.getByRole('button', { name: 'Change email' }).click();
			await axe();
			await page.getByLabel('New email').fill(VERIFIED_EMAIL);
			await page.getByRole('button', { name: 'Send link' }).click();
			await expect(page.getByText(/the address you sign in with now/)).toBeVisible();
			await axe();
			await page.getByLabel('New email').fill(NEW);
			await page.getByRole('button', { name: 'Send link' }).click();
			const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
			await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
			await prompt.getByRole('button', { name: 'Confirm' }).click();
			await expect(page.getByTestId('email-change-pending')).toBeVisible();
			await axe();
		});
	}
});
