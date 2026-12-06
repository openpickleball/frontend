import AxeBuilder from '@axe-core/playwright';
import type { Page, Request } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MOCK_KEYS,
	MOCK_PASSWORD,
	UNVERIFIED_EMAIL,
	WAITING_EMAIL
} from '../src/lib/mocks/fixtures';
import { fillSignup, signIn, submitSignIn } from './helpers';

// Issue #448: the backend keeps the sign-up details with the account and makes the player when
// the email is verified (backend ADR 0094). When the password changed first, the details wait,
// and the app asks the player to check them. Every name and place here is made up.

type Mail = { kind: string; to: string; key: string | null };

const PASSWORD = 'a-long-enough-pass';
const NEW_PASSWORD = 'a-brand-new-pass-77';
const CHECK_INTRO =
	"You gave these details when you signed up. Check that they are yours before we create your player profile. We ask when, for example, your password changed before you confirmed your email. You can't change your name, birth month and year or gender division later.";

async function keyFor(page: Page, kind: string, to: string): Promise<string> {
	let key: string | null | undefined;
	await expect
		.poll(async () => {
			const mail = await page.evaluate(() =>
				(window as unknown as { __openMock: { mail: () => Mail[] } }).__openMock.mail()
			);
			key = mail.filter((m) => m.kind === kind && m.to === to).at(-1)?.key;
			return key;
		})
		.toBeTruthy();
	return key as string;
}

/**
 * The API calls the page makes for the player's own record, in order. The mock service worker
 * answers them, so Playwright sees no body: the unit tests check what is sent.
 */
function recordPlayerCalls(page: Page): string[] {
	const calls: string[] = [];
	page.on('request', (request: Request) => {
		const path = new URL(request.url()).pathname;
		if (path !== '/api/v1/me/player' && path !== '/api/v1/me/signup-details') return;
		calls.push(`${request.method()} ${path}`);
	});
	return calls;
}

async function signUp(page: Page, email: string) {
	await page.goto('/account/signup');
	await fillSignup(page, email, PASSWORD, { firstName: 'Avery', lastName: 'Nightjar' });
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
}

async function verify(page: Page, email: string) {
	const key = await keyFor(page, 'verify_email', email);
	await page.goto(`/account/verify-email/${key}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Email verified' })).toBeVisible();
}

async function resetPassword(page: Page, email: string) {
	await page.goto('/account/password/reset');
	await page.getByLabel('Email').fill(email);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	const key = await keyFor(page, 'reset_password', email);
	await page.goto(`/account/password/reset/key/${key}`);
	await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
	await page.getByRole('button', { name: 'Save new password' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Password changed' })).toBeVisible();
}

/** Sign up, reset the password, verify, then sign in: the details wait to be checked. */
async function signUpResetAndSignIn(page: Page, email: string) {
	await signUp(page, email);
	await resetPassword(page, email);
	await verify(page, email);
	await page.goto('/account/login');
	await submitSignIn(page, email, NEW_PASSWORD);
	await expect(page).toHaveURL(/\/$/);
}

const checkHeading = (page: Page) =>
	page.getByRole('heading', { level: 2, name: 'Check your details' });

test('verifying makes the player: after signing in, the code shows with no form and no create', async ({
	page
}) => {
	const email = 'made.on.verify@example.com';
	await signUp(page, email);
	await verify(page, email);
	const calls = recordPlayerCalls(page);
	await page.getByRole('link', { name: 'Sign in' }).click();
	await submitSignIn(page, email, PASSWORD);
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(/^P-/);
	await expect(checkHeading(page)).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
	expect(calls.length).toBeGreaterThan(0);
	expect(calls.every((c) => c === 'GET /api/v1/me/player')).toBe(true);
});

test('after a reset before verifying, the player checks the details and confirms them', async ({
	page
}) => {
	const email = 'reset.first@example.com';
	await signUpResetAndSignIn(page, email);
	const calls = recordPlayerCalls(page);
	await page.goto('/record');
	await expect(checkHeading(page)).toBeVisible();
	await expect(page.getByText(CHECK_INTRO)).toBeVisible();
	await expect(page.getByRole('definition')).toHaveText(['Avery Nightjar', 'June 1990', 'Woman']);
	await expect(page.getByTestId('chip')).toHaveCount(0);
	expect(calls).not.toContain('POST /api/v1/me/player');

	await page.getByRole('button', { name: 'These are my details' }).click();
	await expect(page.getByTestId('chip')).toHaveText(/^P-/);
	await expect(checkHeading(page)).toHaveCount(0);
	expect(calls.filter((c) => c === 'POST /api/v1/me/player')).toHaveLength(1);
	await page.goto('/settings');
	await page.getByRole('link', { name: /^Profile details/ }).click();
	await expect(page.getByTestId('profile-name')).toContainText('Avery Nightjar');
});

test('Change details opens the filled-in form, and the edited values are saved', async ({
	page
}) => {
	const email = 'reset.change@example.com';
	await signUpResetAndSignIn(page, email);
	const calls = recordPlayerCalls(page);
	await page.goto('/');
	await expect(checkHeading(page)).toBeVisible();
	await page.getByRole('button', { name: 'Change details' }).click();
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
	await expect(
		page.getByText("Correct anything that isn't yours. You can't change these details later.")
	).toBeVisible();
	await expect(page.getByLabel('Month')).toBeFocused();
	await expect(page.getByLabel('First name')).toHaveValue('Avery');
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Year').fill('1985');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
	await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
	expect(calls.filter((c) => c === 'POST /api/v1/me/player')).toHaveLength(1);
	// The edited values replaced the ones kept from sign-up.
	await page.goto('/settings');
	await page.getByRole('link', { name: /^Profile details/ }).click();
	await expect(page.getByTestId('profile-name')).toContainText('Wren Nightjar');
});

test.describe('the seeded account with details waiting', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, WAITING_EMAIL, MOCK_PASSWORD);
		await page.goto('/');
		await expect(checkHeading(page)).toBeVisible();
	});

	test('shows where they play, and works by keyboard alone at 320px', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await expect(page.getByRole('definition')).toHaveText([
			'Odile Varnum',
			'March 1988',
			'Woman',
			'Larchmere, Fennmoor'
		]);
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width).toBeLessThanOrEqual(320);
		const confirm = page.getByRole('button', { name: 'These are my details' });
		await confirm.focus();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Change details' })).toBeFocused();
		await page.keyboard.press('Shift+Tab');
		await expect(confirm).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test.describe('an account with no details kept', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto(`/account/verify-email/${MOCK_KEYS.verifyEmail}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Email verified' })).toBeVisible();
		await signIn(page, UNVERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/');
	});

	test('gets the empty form, which says why it needs them', async ({ page }) => {
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
		await expect(
			page.getByText(
				'We need your first and last name, birth month and year and gender to create your player profile.'
			)
		).toBeVisible();
		await expect(page.getByLabel('First name')).toHaveValue('');
		await expect(checkHeading(page)).toHaveCount(0);
	});

	test('an age the backend refuses shows its message and no form', async ({ page }) => {
		await page.getByLabel('Month').selectOption('6');
		await page.getByLabel('Year').fill(String(new Date().getFullYear() - 5));
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(
			page.getByText("We can't create a player profile with these details.")
		).toBeVisible();
		await expect(page.getByRole('textbox')).toHaveCount(0);
	});
});
