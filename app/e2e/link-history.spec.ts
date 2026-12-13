import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	LINK_HANDLES,
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PASSKEY_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { addVirtualAuthenticator, signIn, skipPasskeyStep, submitSignIn } from './helpers';

// No earlier history entry may hold a link request or the authorize address (frontend#520), or the
// next player finds it one Back press away. Made-up players and platforms only.

const HANDLE = LINK_HANDLES.platform;
const CONSENT = `/link/consent?request=${HANDLE}`;
const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D';
const LOGIN = `/account/login?next=${encodeURIComponent(AUTHORIZE)}`;

const allow = (page: Page) => page.getByRole('button', { name: 'Allow', exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** The entries of this tab, other than the one on screen, that hold a request or the address. */
const left = (page: Page) =>
	page.evaluate(() => {
		type Entry = { url: string | null; index: number };
		const { navigation } = window as unknown as {
			navigation: { entries(): Entry[]; currentEntry: Entry };
		};
		return navigation
			.entries()
			.filter((entry) => entry.index !== navigation.currentEntry.index)
			.map((entry) => entry.url ?? '')
			.filter((url) => url.includes('request') || url.includes('authorize'));
	});

/** The backend's authorize step, which sends the browser on to the consent page. */
async function standIn(page: Page) {
	await page.context().route('**/oauth/authorize/**', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<title>Authorize</title><script>location.replace(${JSON.stringify(CONSENT)})</script>`
		})
	);
}

/** End the session as the backend would, with no word to the page. */
const expire = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as { __openMock: { reset: () => void } }).__openMock.reset()
	);

/** On the consent page: nothing is behind it, and after Not you? Sign out nothing is left at all. */
async function signOutLeavesNothing(page: Page) {
	await expect(allow(page)).toBeVisible();
	expect(await left(page)).toEqual([]);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText("You're signed out.", { exact: true })).toBeVisible();
	await expect(page).toHaveURL('/link/consent');
	expect(await left(page)).toEqual([]);
	await page.goBack();
	expect(page.url()).not.toContain('request');
}

test.beforeEach(async ({ page }) => {
	// An entry of its own, so Back has somewhere to go.
	await page.goto('/account/login');
	await expect(h1(page, 'Sign in')).toBeVisible();
});

test('after a password sign-in on the way to a request', async ({ page }) => {
	await page.goto(CONSENT);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await signOutLeavesNothing(page);
});

test('after a sign-in with two-factor', async ({ page }) => {
	await page.goto(CONSENT);
	await submitSignIn(page, TWO_FACTOR_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await skipPasskeyStep(page);
	await signOutLeavesNothing(page);
});

test.describe('with passkeys', () => {
	test.use({ passkeys: true });

	test('after the passkey step', async ({ page }) => {
		await addVirtualAuthenticator(page);
		await page.goto(CONSENT);
		await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
		await page.getByRole('button', { name: 'Not now' }).click();
		await signOutLeavesNothing(page);
	});
});

test('after the session expired on the consent page', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await expect(allow(page)).toBeVisible();
	await expire(page);
	await allow(page).click();
	await expect(h1(page, 'Sign in')).toBeVisible();
	expect(await left(page)).toEqual([]);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await signOutLeavesNothing(page);
});

test('after going from Sign in to Create account and back', async ({ page }) => {
	await standIn(page);
	await page.goto(LOGIN);
	await link(page, 'Create account').click();
	await expect(page).toHaveURL(/\/account\/signup\?next=/);
	expect(await left(page)).toEqual([]);
	await link(page, 'Sign in').click();
	await expect(page).toHaveURL(/\/account\/login\?next=/);
	expect(await left(page)).toEqual([]);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await signOutLeavesNothing(page);
});

for (const from of [LOGIN, CONSENT]) {
	for (const name of ['Create account', 'Forgot your password?', 'OPEN']) {
		test(`after ${name} on Sign in, on the way to ${from.split('?')[0]}`, async ({ page }) => {
			await page.goto(from);
			await expect(h1(page, 'Sign in')).toBeVisible();
			const before = page.url();
			await link(page, name).click();
			await expect.poll(() => page.url()).not.toBe(before);
			expect(await left(page)).toEqual([]);
		});
	}
}

test('after a sign-in that comes back to the Continue page', async ({ page }) => {
	await page.goto(`/link/continue?next=${encodeURIComponent(AUTHORIZE)}`);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await expect(h1(page, 'Continue linking your account')).toBeVisible();
	expect(await left(page)).toEqual([]);
});

for (const path of [CONSENT, LOGIN]) {
	test(`after Sign out in the terms notice, from ${path.split('?')[0]}`, async ({ page }) => {
		await signIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
		await page.goto(path);
		const notice = page.getByTestId('agreements-notice');
		await notice.getByRole('button', { name: 'Sign out' }).click();
		await expect(page).toHaveURL('/account/login');
		expect(await left(page)).toEqual([]);
	});
}

for (const where of ['main', 'toast']) {
	test(`after Set up two-factor in the ${where} of the Continue page`, async ({ page }) => {
		await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
		await page.goto(LOGIN);
		await expect(page.getByText('Your account needs two-factor authentication.')).toBeVisible();
		await (
			where === 'main'
				? page.getByRole('main').getByRole('link', { name: 'Set up two-factor' })
				: page.getByRole('button', { name: 'Set up two-factor' })
		).click();
		await expect(page).toHaveURL(/\/profile\/two-factor$/);
		expect(await left(page)).toEqual([]);
	});
}

test('after Create your profile, for an account with no player', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await allow(page).click();
	await link(page, 'Create your profile').click();
	await expect(page).toHaveURL(/\/$/);
	expect(await left(page)).toEqual([]);
});

test('every other page keeps its entry', async ({ page }) => {
	await page.goto('/account/login?next=/matches');
	await link(page, 'Create account').click();
	await expect(page).toHaveURL('/account/signup');
	await page.goBack();
	await expect(page).toHaveURL('/account/login?next=/matches');
});
