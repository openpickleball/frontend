import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PASSKEY_EMAIL,
	TWO_FACTOR_EMAIL
} from '../src/lib/mocks/fixtures';
import { addVirtualAuthenticator, signIn, signOut, skipPasskeyStep, submitSignIn } from './helpers';

test.use({ passkeys: true });

// Runs against PUBLIC_API_MOCK=all, with a CDP virtual authenticator standing in for the
// phone's screen lock. The mock checks the challenge, origin and type of each credential.

const axe = (page: Page) =>
	new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();

/** Answer the reauthentication prompt with the password, from whichever step it opens on. */
async function confirmWithPassword(page: Page) {
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt).toBeVisible();
	const toPassword = prompt.getByRole('button', { name: 'Use your password instead' });
	if (await toPassword.isVisible()) await toPassword.click();
	await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(prompt).toBeHidden();
}

/** Add a passkey from the two-factor page, confirming with the password when asked. */
async function addPasskeyInSettings(page: Page, name: string) {
	await page.goto('/profile/two-factor');
	const section = page.getByRole('region', { name: 'Passkeys' });
	await section.getByLabel('Name (optional)').fill(name);
	await section.getByRole('button', { name: 'Add a passkey' }).click();
	await confirmWithPassword(page);
	await expect(section.getByText(name, { exact: true }).first()).toBeVisible();
}

test('adds a passkey in Settings, then signs in with it alone', async ({ page }) => {
	const authenticator = await addVirtualAuthenticator(page);
	await signIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await addPasskeyInSettings(page, 'Made-up phone');
	// The first passkey turns two-factor on and makes recovery codes, shown once.
	await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
	expect(await authenticator.credentials()).toHaveLength(1);

	await signOut(page);
	await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
	await expect(page).toHaveURL(/\/$/);
	// A sign-in with a passkey is never followed by the passkey step.
	await expect(page.getByRole('heading', { name: 'Sign in faster next time' })).toBeHidden();
});

test('offers the passkey at the two-factor stage of an account with an app', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/account/login');
	await submitSignIn(page, TWO_FACTOR_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	// The step comes after the code.
	await expect(page.getByRole('heading', { name: 'Sign in faster next time' })).toBeVisible();
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(/\/$/);
	await addPasskeyInSettings(page, 'Made-up laptop');

	await signOut(page);
	await submitSignIn(page, TWO_FACTOR_EMAIL, MOCK_PASSWORD);
	await expect(page.getByRole('heading', { level: 1, name: "Confirm it's you" })).toBeVisible();
	// The code stays below the passkey.
	await expect(page.getByLabel('Code from your app')).toBeVisible();
	await page.getByRole('button', { name: 'Use a passkey' }).click();
	await expect(page).toHaveURL(/\/$/);
});

test('confirms it is the player with a passkey, renames it, and removes the last one', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await signIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await addPasskeyInSettings(page, 'Made-up phone');

	// New recovery codes need a recent confirmation: the prompt offers the passkey first.
	await page.evaluate(() =>
		(window as unknown as { __openMock: { ageSteps: () => void } }).__openMock.ageSteps()
	);
	await page.getByRole('button', { name: 'Make new recovery codes' }).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt.getByRole('button', { name: 'Use a passkey' })).toBeFocused();
	await prompt.getByRole('button', { name: 'Use a passkey' }).click();
	await expect(prompt).toBeHidden();
	await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();

	const section = page.getByRole('region', { name: 'Passkeys' });
	await section.getByRole('button', { name: 'Rename Made-up phone' }).click();
	const rename = page.getByRole('dialog', { name: 'Rename passkey' });
	await rename.getByLabel('Name', { exact: true }).fill('Made-up tablet');
	await rename.getByRole('button', { name: 'Save' }).click();
	await expect(section.getByText('Made-up tablet', { exact: true }).first()).toBeVisible();

	await section.getByRole('button', { name: 'Remove Made-up tablet' }).click();
	const remove = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
	await expect(remove).toContainText('turns two-factor authentication off');
	await remove.getByRole('button', { name: 'Remove passkey' }).click();
	await expect(section.getByText('Made-up tablet', { exact: true }).first()).toBeHidden();

	await signOut(page);
	await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	// The last passkey is gone, so the step is offered again.
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(/\/$/);
});

test('says no passkey was used when the player cancels the sheet', async ({ page }) => {
	const authenticator = await addVirtualAuthenticator(page);
	await signIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await addPasskeyInSettings(page, 'Made-up phone');
	await signOut(page);

	await authenticator.verify(false);
	await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
	await expect(page.getByText('No passkey was used.')).toBeVisible();
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
});

test('a password sign-in shows the passkey step, and Not now goes on to the page', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/account/login?next=/players');
	await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	const step = page.getByRole('region', { name: 'Sign in faster next time' });
	await expect(step).toBeVisible();
	expect((await axe(page)).violations).toEqual([]);
	await step.getByRole('button', { name: 'Not now' }).click();
	await expect(page).toHaveURL(/\/players$/);

	// Home does not offer it, and it comes back on the next sign-in, not on a reload.
	await page.goto('/');
	await expect(page.getByRole('main')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Sign in faster next time' })).toBeHidden();
	await signOut(page);
	await page.goto('/account/login');
	await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await expect(step).toBeVisible();
});

test('adds a passkey in the step, shows the recovery codes, and Continue goes on', async ({
	page
}) => {
	const authenticator = await addVirtualAuthenticator(page);
	await page.goto('/account/login?next=/players');
	await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await page.getByRole('button', { name: 'Add a passkey' }).click();
	await confirmWithPassword(page);
	const added = page.getByRole('region', { name: 'Your passkey was added' });
	await expect(added.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
	expect(await authenticator.credentials()).toHaveLength(1);
	expect((await axe(page)).violations).toEqual([]);
	await added.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/players$/);
});

test('fits 320px and works by keyboard, with no axe violations', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await addVirtualAuthenticator(page);
	await page.goto('/account/login');
	const passkey = page.getByRole('button', { name: 'Sign in with a passkey' });
	await expect(passkey).toBeVisible();
	expect((await axe(page)).violations).toEqual([]);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	await passkey.focus();
	await page.keyboard.press('Tab');
	await expect(page.getByLabel('Email', { exact: true })).toBeFocused();

	await submitSignIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/profile/two-factor');
	const section = page.getByRole('region', { name: 'Passkeys' });
	await expect(section).toBeVisible();
	expect((await axe(page)).violations).toEqual([]);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	await section.getByLabel('Name (optional)').focus();
	await page.keyboard.type('Made-up phone');
	await page.keyboard.press('Tab');
	await expect(section.getByRole('button', { name: 'Add a passkey' })).toBeFocused();
	await page.keyboard.press('Enter');
	await confirmWithPassword(page);
	await expect(section.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

// The Passkeys page (frontend#574).

const passkeysRow = (page: Page) => page.getByRole('main').getByRole('link', { name: /^Passkeys/ });

test('finds Passkeys under Password and security, adds one, then removes it', async ({ page }) => {
	// Every read of the setup key makes a new one, so this page never asks for it.
	const setupReads: string[] = [];
	await addVirtualAuthenticator(page);
	await signIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/security');
	await expect(passkeysRow(page)).toHaveAccessibleName('Passkeys None');
	page.on('request', (request) => {
		if (new URL(request.url()).pathname.endsWith('/authenticators/totp')) {
			setupReads.push(request.url());
		}
	});
	await passkeysRow(page).click();
	await expect(page).toHaveURL(/\/profile\/passkeys$/);
	await expect(page).toHaveTitle('Passkeys · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Passkeys' })).toBeVisible();

	const section = page.getByRole('region', { name: 'Your passkeys' });
	const note = section.getByText(/don't need to turn on two-factor authentication first/);
	await expect(note).toBeVisible();
	await expect(page.getByRole('region', { name: 'Recovery codes' })).toBeHidden();
	await section.getByLabel('Name (optional)').fill('Made-up phone');
	await section.getByRole('button', { name: 'Add a passkey' }).click();
	await confirmWithPassword(page);
	await expect(section.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
	await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
	await expect(note).toBeHidden();
	await expect(section.getByRole('button', { name: 'Add a passkey' })).toBeFocused();

	// The codes show once: they are gone when the player comes back.
	const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
	await trail.getByRole('link', { name: 'Settings' }).click();
	await page.getByRole('link', { name: /^Password and security/ }).click();
	await expect(passkeysRow(page)).toHaveAccessibleName('Passkeys 1 passkey');
	await passkeysRow(page).click();
	await expect(section.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
	await expect(page.getByRole('region', { name: 'Recovery codes' })).toBeHidden();

	await section.getByRole('button', { name: 'Remove Made-up phone' }).click();
	const remove = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
	await expect(remove).toContainText('turns two-factor authentication off');
	await remove.getByRole('button', { name: 'Remove passkey' }).click();
	await expect(section.getByText('Made-up phone', { exact: true }).first()).toBeHidden();
	await expect(note).toBeVisible();
	expect(setupReads).toEqual([]);
	await page.goto('/profile/security');
	await expect(passkeysRow(page)).toHaveAccessibleName('Passkeys None');
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the Passkeys page fits 320px and works by keyboard, with no axe violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 720 });
		const fits = async () =>
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				320
			);
		await addVirtualAuthenticator(page);
		await signIn(page, PASSKEY_EMAIL, MOCK_PASSWORD);
		await page.goto('/profile/security');
		await expect(passkeysRow(page)).toHaveAccessibleName('Passkeys None');
		await passkeysRow(page).focus();
		await page.keyboard.press('Enter');
		const section = page.getByRole('region', { name: 'Your passkeys' });
		await expect(section).toBeVisible();
		expect((await axe(page)).violations).toEqual([]);
		await fits();

		await section.getByLabel('Name (optional)').focus();
		await page.keyboard.type('Made-up phone');
		await page.keyboard.press('Tab');
		await expect(section.getByRole('button', { name: 'Add a passkey' })).toBeFocused();
		await page.keyboard.press('Enter');
		await confirmWithPassword(page);
		await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
		await expect(section.getByRole('button', { name: 'Add a passkey' })).toBeFocused();
		expect((await axe(page)).violations).toEqual([]);
		await fits();

		const remove = section.getByRole('button', { name: 'Remove Made-up phone' });
		await remove.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('alertdialog', { name: 'Remove this passkey?' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(remove).toBeFocused();
	});
}
