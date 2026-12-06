import { expect, type Page } from '@playwright/test';

/** Fill in and submit the sign-in form, which must already be open. */
export async function submitSignIn(page: Page, email: string, password: string) {
	// Exact: the pending verification notice is named by its title, which also says "email".
	await page.getByLabel('Email', { exact: true }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export type SignupOptions = {
	/** The birth year typed in. Defaults to 1990. */
	birthYear?: string;
	firstName?: string;
	lastName?: string;
	/** Text typed into City. Leave out to keep City empty. */
	city?: string;
	/** The suggestion to choose once `city` is typed, for example "Riverbend, Ohio, United States". */
	cityOption?: string;
};

/** Fill screen 1 of the sign-up form and go on to screen 2, which must already be open. */
export async function fillSignupAccount(page: Page, email: string, password: string) {
	await page.getByLabel('Email', { exact: true }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password').fill(password);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'About you' })).toBeVisible();
}

/** Type the birth month (June) and year on screen 2 and press the age Continue. Does not wait. */
export async function submitAgeCheck(page: Page, birthYear = '1990') {
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill(birthYear);
	await page.getByRole('button', { name: 'Continue' }).click();
}

/**
 * Fill in the sign-up form, which must already be open, as a made-up player born in June would.
 * Goes through both screens and the age check, then fills the details and ticks both agreements.
 * Does not press Create account.
 */
export async function fillSignup(
	page: Page,
	email: string,
	password: string,
	{
		birthYear = '1990',
		firstName = 'Avery',
		lastName = 'Nightjar',
		city,
		cityOption
	}: SignupOptions = {}
) {
	await fillSignupAccount(page, email, password);
	await submitAgeCheck(page, birthYear);
	// The Change link replaces the age Continue once the check has passed.
	await expect(page.getByRole('button', { name: 'Change' })).toBeVisible();
	await fillSignupDetails(page, { firstName, lastName, city, cityOption });
}

/** Fill the details under the age check, which must have passed, and tick both agreements. */
export async function fillSignupDetails(
	page: Page,
	{ firstName = 'Avery', lastName = 'Nightjar', city, cityOption }: SignupOptions = {}
) {
	await expect(page.getByRole('radio', { name: 'Woman' })).toBeEnabled();
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill(firstName);
	await page.getByLabel('Last name').fill(lastName);
	if (city !== undefined) {
		await page.getByRole('combobox', { name: 'City (optional)' }).fill(city);
		if (cityOption !== undefined) await page.getByRole('option', { name: cityOption }).click();
	}
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await page.getByLabel(/I agree to the Privacy Policy/).check();
}

/** Open the sign-in page and sign in. Resolves once the player has landed on home. */
export async function signIn(page: Page, email: string, password: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, password);
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(/\/$/);
}

/**
 * After a password sign-in the sign-in page may show the passkey step (frontend#475): press Not
 * now, so the test goes on to where the sign-in was going. Does nothing when the page leaves
 * Sign in without the step, as for an account that has a passkey.
 */
export async function skipPasskeyStep(page: Page) {
	const notNow = page.getByRole('button', { name: 'Not now' });
	const left = page.waitForURL((url) => !url.pathname.startsWith('/account/login'));
	await Promise.race([notNow.waitFor(), left]);
	if (await notNow.isVisible()) await notNow.click();
}

/** The nav on screen: the tab bar below 1024px, the side nav from 1024px. */
export function mainNav(page: Page) {
	return page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
}

/** Below 1024px (the `lg` step) the tab bar and its Menu are the nav. */
function isPhone(page: Page) {
	return (page.viewportSize()?.width ?? 0) < 1024;
}

/** The nav pages that are not tabs: Record a match, Settings, and Events for an organizer member. */
type MenuPage = 'Record a match' | 'Settings' | 'Events';

/**
 * The page links that are not tabs (Record a match, Settings, and Events for an organizer member).
 * Below 1024px they are in the Menu sheet, so this opens it first. From 1024px they are in the side
 * nav.
 */
export async function navLinks(page: Page) {
	if (!isPhone(page)) return mainNav(page);
	await mainNav(page).getByRole('button', { name: 'Menu' }).click();
	return page.getByRole('dialog', { name: 'Menu' }).getByRole('navigation', { name: 'More' });
}

/**
 * Go to a nav page: Players (a tab on a phone), or one that has no tab (Record a match, Settings
 * or Events), through the Menu sheet on a phone.
 */
export async function openFromNav(page: Page, name: MenuPage | 'Players') {
	if (name === 'Players') {
		await mainNav(page).getByRole('link', { name, exact: true }).click();
		return;
	}
	await (await navLinks(page)).getByRole('link', { name, exact: true }).click();
}

/**
 * Check that the nav marks `name` as the current page: in the Menu sheet below 1024px, with
 * Menu drawn as current, then close the sheet again. Players is a tab, so it has no Menu.
 */
export async function expectNavCurrent(page: Page, name: MenuPage | 'Players') {
	if (name === 'Players') {
		const link = mainNav(page).getByRole('link', { name, exact: true });
		await expect(link).toHaveAttribute('aria-current', 'page');
		await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(1);
		return;
	}
	const phone = isPhone(page);
	if (phone) {
		await expect(mainNav(page).getByRole('button', { name: 'Menu' })).toHaveAttribute(
			'data-current',
			'true'
		);
	}
	const links = await navLinks(page);
	await expect(links.locator('[aria-current="page"]')).toHaveCount(1);
	await expect(links.getByRole('link', { name, exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	if (phone) {
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
	}
}

/** Sign out from the Settings page (the top bar has no Sign out), then wait for the sign-in page. */
export async function signOut(page: Page) {
	await openFromNav(page, 'Settings');
	await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).first().click();
	await expect(page).toHaveURL(/\/account\/login$/);
}

/**
 * A virtual passkey authenticator for this page, as a phone's screen lock would be (Chromium
 * only, through the DevTools protocol). `verified: false` makes every use fail, as a player who
 * cancels the browser's sheet would.
 */
export async function addVirtualAuthenticator(page: Page, { verified = true } = {}) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: verified,
			automaticPresenceSimulation: true
		}
	});
	return {
		/** The player's fingerprint or face check passes, or fails as a cancel would. */
		verify: (isUserVerified: boolean) =>
			cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
		credentials: async () =>
			(await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials
	};
}

/** Go to `path` by a client-side navigation, as a click on a link would, with no page load. */
export async function clientNav(page: Page, path: string) {
	await page.evaluate((href) => {
		const link = document.createElement('a');
		link.href = href;
		link.textContent = 'client nav';
		document.body.append(link);
		link.click();
		link.remove();
	}, path);
}
