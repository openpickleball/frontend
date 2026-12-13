import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { addVirtualAuthenticator, signIn, signOut, submitSignIn } from './helpers';

// Changing the login email with two-factor on (issue 522). Runs against PUBLIC_API_MOCK=all. The
// mock lists the password in its 401, as the backend does, and then refuses it. Made-up addresses.
const NEW = 'new.address@example.net';

type Mail = { kind: string; to: string; key: string | null };

/** The links the mock backend has sent to the new address. */
const linksSent = (page: Page) =>
	page.evaluate(
		(to) =>
			(window as unknown as { __openMock: { mail: () => Mail[] } }).__openMock
				.mail()
				.filter((m) => m.kind === 'verify_email' && m.to === to),
		NEW
	);

/** Turn two-factor on for the player, as if they had set it up earlier, and sign in with a code. */
async function signInWithCode(page: Page) {
	await page.goto('/account/login');
	// The mocks start after the page loads.
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(email) =>
			(
				window as unknown as { __openMock: { turnOnTwoFactor: (email: string) => void } }
			).__openMock.turnOnTwoFactor(email),
		VERIFIED_EMAIL
	);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

/** One of the recovery codes the mock made for the player, from the state it keeps in the tab. */
const recoveryCode = (page: Page) =>
	page.evaluate((email) => {
		const state = JSON.parse(sessionStorage.getItem('open-mock-state-v5') ?? '{}') as {
			accounts: { email: string; recoveryCodes?: { codes: string[] } }[];
		};
		return state.accounts.find((a) => a.email === email)?.recoveryCodes?.codes[0] ?? '';
	}, VERIFIED_EMAIL);

async function openForm(page: Page) {
	await page.goto('/profile/details');
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByLabel('New email')).toBeFocused();
}

async function sendNew(page: Page) {
	await page.getByLabel('New email').fill(NEW);
	await page.getByRole('button', { name: 'Send link' }).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt).toBeVisible();
	return prompt;
}

const pending = (page: Page) => page.getByTestId('email-change-pending');

/** The password is not a way to confirm here: no field for it, and no way to switch to it. */
async function expectNoPassword(page: Page) {
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt.getByLabel('Password', { exact: true })).toHaveCount(0);
	await expect(prompt.getByRole('button', { name: 'Use your password instead' })).toHaveCount(0);
}

test.describe('Change email with an authenticator app', () => {
	test('changes it with the keyboard only, after a wrong code', async ({ page }) => {
		await signInWithCode(page);
		await page.goto('/profile/details');
		await page.getByRole('button', { name: 'Change email' }).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByLabel('New email')).toBeFocused();
		await page.keyboard.type(NEW);
		await page.keyboard.press('Enter');

		const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
		const code = prompt.getByLabel('Code from your app');
		await expect(code).toBeFocused();
		await expectNoPassword(page);
		await page.keyboard.type('000000');
		await page.keyboard.press('Enter');
		await expect(prompt.getByText('Incorrect code.')).toBeVisible();
		expect(await linksSent(page)).toHaveLength(0);

		await code.fill(MOCK_TOTP_CODE);
		await page.keyboard.press('Enter');
		await expect(prompt).toBeHidden();
		await expect(pending(page)).toContainText(`Waiting for you to confirm ${NEW}`);
		await expect(pending(page)).toContainText(`you still sign in with ${VERIFIED_EMAIL}`);
		expect(await linksSent(page)).toHaveLength(1);

		await page.getByRole('button', { name: 'Cancel the change' }).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByText(/Change cancelled/)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Change email' })).toBeFocused();
	});

	test('takes a recovery code, and the link changes the login', async ({ page }) => {
		await signInWithCode(page);
		await openForm(page);
		const prompt = await sendNew(page);
		await prompt.getByRole('button', { name: 'Use a recovery code' }).click();
		await prompt.getByLabel('Recovery code').fill(await recoveryCode(page));
		await prompt.getByRole('button', { name: 'Confirm' }).click();
		await expect(pending(page)).toBeVisible();

		const [link] = await linksSent(page);
		await page.goto(`/account/verify-email/${link.key}`);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(/changed/i);
		await page.goto('/');
		await signOut(page);
		await submitSignIn(page, NEW, MOCK_PASSWORD);
		await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page).toHaveURL(/\/$/);
	});

	test('sends nothing on Cancel, and keeps the form and the address', async ({ page }) => {
		await signInWithCode(page);
		await openForm(page);
		const prompt = await sendNew(page);
		await prompt.getByRole('button', { name: 'Cancel' }).click();
		await expect(prompt).toBeHidden();
		await expect(page.getByLabel('New email')).toHaveValue(NEW);
		await expect(pending(page)).toHaveCount(0);
		expect(await linksSent(page)).toHaveLength(0);
	});

	test('still asks for a code when the password was confirmed just before', async ({ page }) => {
		await signInWithCode(page);
		await openForm(page);
		const status = await page.evaluate(async (password) => {
			const token = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? '';
			const response = await fetch('/_allauth/browser/v1/auth/reauthenticate', {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'Content-Type': 'application/json', 'X-CSRFToken': decodeURIComponent(token) },
				body: JSON.stringify({ password })
			});
			return response.status;
		}, MOCK_PASSWORD);
		expect(status).toBe(200);
		const prompt = await sendNew(page);
		await expectNoPassword(page);
		await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await prompt.getByRole('button', { name: 'Confirm' }).click();
		await expect(pending(page)).toBeVisible();
	});

	for (const scheme of ['dark', 'light'] as const) {
		for (const width of [320, null]) {
			const size = width === null ? 'the phone' : `${width}px`;
			test(`has no WCAG 2.1 AA violations (${scheme}, ${size})`, async ({ page }) => {
				await page.emulateMedia({ colorScheme: scheme });
				if (width !== null) await page.setViewportSize({ width, height: 720 });
				const axe = async () => {
					await page.waitForFunction(() =>
						document
							.getAnimations()
							.every(
								(animation) =>
									animation.playState !== 'running' ||
									animation.effect?.getTiming().iterations === Infinity
							)
					);
					const results = await new AxeBuilder({ page })
						.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
						.analyze();
					expect(results.violations).toEqual([]);
					const overflow = await page.evaluate(
						() => document.documentElement.scrollWidth - document.documentElement.clientWidth
					);
					expect(overflow).toBe(0);
				};
				await signInWithCode(page);
				await openForm(page);
				await axe();
				const prompt = await sendNew(page);
				await axe();
				await prompt.getByLabel('Code from your app').fill('000000');
				await prompt.getByRole('button', { name: 'Confirm' }).click();
				await expect(prompt.getByText('Incorrect code.')).toBeVisible();
				await axe();
				await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
				await prompt.getByRole('button', { name: 'Confirm' }).click();
				await expect(pending(page)).toBeVisible();
				await axe();
			});
		}
	}
});

test.describe('Change email with a passkey', () => {
	test.use({ passkeys: true });

	test('takes the passkey, with a recovery code as the other way', async ({ page }) => {
		await addVirtualAuthenticator(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/profile/two-factor');
		const section = page.getByRole('region', { name: 'Passkeys' });
		await section.getByLabel('Name (optional)').fill('Made-up phone');
		await section.getByRole('button', { name: 'Add a passkey' }).click();
		const first = page.getByRole('dialog', { name: "Confirm it's you" });
		await first.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
		await first.getByRole('button', { name: 'Confirm' }).click();
		await expect(section.getByText('Made-up phone', { exact: true }).first()).toBeVisible();

		// The password was the latest confirmation, so the passkey is asked for.
		await openForm(page);
		const prompt = await sendNew(page);
		await expect(prompt.getByRole('button', { name: 'Use a passkey' })).toBeFocused();
		await expectNoPassword(page);
		await prompt.getByRole('button', { name: 'Use a code instead' }).click();
		await expect(prompt.getByLabel('Recovery code')).toBeFocused();
		await expectNoPassword(page);
		await prompt.getByRole('button', { name: 'Use a passkey instead' }).click();
		await prompt.getByRole('button', { name: 'Use a passkey' }).click();
		await expect(prompt).toBeHidden();
		await expect(pending(page)).toContainText(`Waiting for you to confirm ${NEW}`);
		expect(await linksSent(page)).toHaveLength(1);
	});
});
