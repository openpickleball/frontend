import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { buildCode } from '../src/lib/domain/codes';
import { expect, test } from './fixtures';
import { openFromNav, submitSignIn } from './helpers';
import {
	MOCK_KEYS,
	MOCK_PASSWORD,
	PLAYERS,
	UNVERIFIED_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';

// Runs under PUBLIC_API_MOCK=all (playwright.config.ts). The sign-in screens belong to the auth
// task, so these tests sign in through the mock API from inside the page, the way the app's own
// calls reach it. The service worker answers those fetches, not Playwright's request context.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

async function signIn(page: Page, email: string, verifyKey?: string) {
	await page.goto('/');
	// The mock worker is ready once it controls the page.
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
	const status = await page.evaluate(
		async ({ email, password, verifyKey }) => {
			const base = '/_allauth/browser/v1';
			const token = () =>
				document.cookie
					.split('; ')
					.find((c) => c.startsWith('csrftoken='))
					?.split('=')[1] ?? '';
			const post = (path: string, body: unknown) =>
				fetch(`${base}/auth/${path}`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token() },
					body: JSON.stringify(body)
				});
			await fetch(`${base}/config`);
			if (verifyKey) await post('email/verify', { key: verifyKey });
			return (await post('login', { email, password })).status;
		},
		{ email, password: MOCK_PASSWORD, verifyKey }
	);
	expect(status).toBe(200);
}

async function expectNoAxeViolations(page: Page) {
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

test.describe('an account that has a player (me/player exists)', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL);
		await page.goto('/profile');
	});

	test('is the profile page: the code on one line, then Profile details and View your profile', async ({
		page
	}) => {
		await expect(page).toHaveTitle('Profile · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
		await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
		await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 2 })).toHaveText(['About you']);
		const main = page.getByRole('main');
		await expect(main.getByRole('link', { name: /^Profile details/ })).toHaveAttribute(
			'href',
			'/profile/details'
		);
		await expect(main.getByRole('link', { name: /^View your profile/ })).toHaveAttribute(
			'href',
			`/players/${tamsin.code}`
		);
		// The settings are on Settings, and the name is on Profile details.
		for (const name of ['Password and security', 'Profile visibility', 'Copy of your data']) {
			await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveCount(0);
		}
		await expect(main.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
		await expect(main.getByTestId('app-version')).toHaveCount(0);
		await expect(main.getByTestId('profile-name')).toHaveCount(0);
		await expect(page.getByRole('switch')).toHaveCount(0);
		await expect(page.getByRole('textbox')).toHaveCount(0);
		// The match count and the ratings are on Home and the Ratings tab.
		await expect(page.getByTestId('match-count')).toHaveCount(0);
		await expect(page.getByTestId('ratings')).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Ratings' })).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Matches' })).toHaveCount(0);
	});

	test('View your profile opens your own page', async ({ page }) => {
		await page.getByRole('link', { name: /^View your profile/ }).click();
		await expect(page).toHaveURL(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: tamsin.displayName })).toBeVisible();
	});

	test('Settings has the groups, then Sign out, and no code or numbers', async ({ page }) => {
		await page.goto('/settings');
		await expect(page).toHaveTitle('Settings · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 2 })).toHaveText([
			'Account',
			'Privacy',
			'Your data',
			'Help and about'
		]);
		const main = page.getByRole('main');
		for (const [name, href] of [
			['Password and security', '/profile/security'],
			['Profile visibility', '/profile/privacy'],
			['Copy of your data', '/profile/data']
		]) {
			await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute(
				'href',
				href
			);
		}
		await expect(main.getByRole('link', { name: /^Profile details/ })).toHaveCount(0);
		await expect(main.getByRole('link', { name: /^Terms of Service/ })).toHaveAttribute(
			'target',
			'_blank'
		);
		await expect(main.getByRole('link', { name: /^Privacy Policy/ })).toHaveAttribute(
			'target',
			'_blank'
		);
		await expect(main.getByRole('button', { name: /^Send feedback/ })).toBeVisible();
		await expect(main.getByTestId('app-version')).toHaveText(/^\d+\.\d+\.\d+( \([0-9a-f]{7}\))?$/);
		await expect(main.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await expect(main.getByTestId('my-code')).toHaveCount(0);
		await expect(page.getByRole('switch')).toHaveCount(0);
		await expect(page.getByRole('textbox')).toHaveCount(0);
	});

	test('reads me/player once, for the code', async ({ page }) => {
		// `goto` in beforeEach returns at the load event, often before the page sends its read.
		await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);

		const reads: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/me/player') {
				reads.push(request.url());
			}
		});
		await page.reload();
		await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
		await expect(page.getByRole('heading', { level: 2, name: 'About you' })).toBeVisible();
		expect(reads).toHaveLength(1);
	});

	test('copies the code', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.getByRole('button', { name: 'Copy code' }).click();
		await expect(page.getByText('Code copied')).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(tamsin.code);
	});

	test('offers Copy code and no Share, even where the browser has a share sheet', async ({
		page
	}) => {
		await page.addInitScript(() =>
			Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} })
		);
		await page.reload();
		await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Share' })).toHaveCount(0);
	});

	test('has no Display name page any more', async ({ page }) => {
		await page.goto('/profile/name');
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
		).toBeVisible();
		await expect(page.getByRole('textbox')).toHaveCount(0);
	});

	test('shows the last name as an initial and back, everywhere the name shows', async ({
		page
	}) => {
		const [first, last] = tamsin.displayName.split(' ');
		const initial = `${first} ${last[0]}.`;
		await page.goto('/settings');
		await page.getByRole('link', { name: /^Profile visibility/ }).click();
		const name = page.getByRole('switch', { name: 'Show my last name as an initial' });
		await expect(name).not.toBeChecked();
		await expect(name).toBeEnabled();
		await expect(name).toHaveAccessibleDescription(`Shown as ${tamsin.displayName}`);

		await name.click();
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);
		await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await page.goto('/profile');
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page.getByTestId('profile-name')).toContainText(initial);

		// Kept after a reload, since the backend holds it.
		await page.goto('/profile/privacy');
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);

		await name.click();
		await expect(name).not.toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${tamsin.displayName}`);
		await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await page.goto('/profile');
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page.getByTestId('profile-name')).toContainText(tamsin.displayName);
	});

	test('Profile details shows each fixed detail, and saves and clears the city', async ({
		page
	}) => {
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page).toHaveURL(/\/profile\/details$/);
		await expect(page).toHaveTitle('Profile details · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Profile details' })).toBeVisible();

		const name = page.getByTestId('profile-name');
		await expect(name).toContainText(tamsin.displayName);
		await expect(name).toContainText('You choose how your last name shows in Profile visibility.');
		const main = page.getByRole('main');
		await expect(main.getByText(VERIFIED_EMAIL)).toBeVisible();
		await expect(main.getByText("Women's")).toBeVisible();
		await expect(main.getByRole('button', { name: 'delete your account' })).toHaveCount(3);
		// Only the city is a field.
		await expect(main.getByRole('textbox')).toHaveCount(0);

		const city = page.getByRole('combobox', { name: 'City' });
		await expect(city).toHaveValue(`${tamsin.city}, ${tamsin.region}`);
		await city.fill('Riv');
		await page.getByRole('option', { name: 'Riverbend, Oregon, United States' }).click();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Saved')).toBeVisible();
		await expect(city).toHaveValue('Riverbend, Oregon');

		// Kept after a reload, since the backend holds it.
		await page.reload();
		await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('Riverbend, Oregon');

		// Text that is not a picked city is refused before anything is sent.
		await city.fill('Nowhere at all');
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(
			page.getByText('Choose your city from the list, or clear the field.')
		).toBeVisible();

		// Cleared, the city and region are gone. The field is already empty, so wait for the save
		// itself before reloading.
		await city.fill('');
		const cleared = page.waitForResponse(
			(response) =>
				response.request().method() === 'PATCH' &&
				new URL(response.url()).pathname === '/api/v1/me/player'
		);
		await page.getByRole('button', { name: 'Save' }).click();
		expect((await cleared).status()).toBe(200);
		await expect(page.getByText('Saved')).toBeVisible();
		await page.reload();
		await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('');
	});

	test('Profile details works with the keyboard', async ({ page }) => {
		await page.goto('/profile/details');
		const heading = page.getByRole('heading', { level: 1, name: 'Profile details' });
		await expect(page.getByTestId('profile-name')).toBeVisible();
		// Start from the title, then move with Tab only.
		await heading.click();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: 'Profile visibility' })).toBeFocused();
		await page.keyboard.press('Tab');
		const removes = page.getByRole('button', { name: 'delete your account' });
		await expect(removes.first()).toBeFocused();
		await page.keyboard.press('Enter');
		const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect(removes.first()).toBeFocused();

		// Past Change email and the other two lines to the City field.
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Change email' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(removes.nth(1)).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(removes.nth(2)).toBeFocused();
		await page.keyboard.press('Tab');
		const city = page.getByRole('combobox', { name: 'City' });
		await expect(city).toBeFocused();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.type('Harbor');
		await expect(page.getByRole('option', { name: 'Harbor Point, Iceland' })).toBeVisible();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(city).toHaveValue('Harbor Point, Iceland');
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Save' })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page.getByText('Saved')).toBeVisible();
		await expect(city).toHaveValue('Harbor Point');
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the Profile details page has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/profile/details');
			await expect(page.getByTestId('profile-name')).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}

	test('changes who can see a detail, and keeps it after a reload', async ({ page }) => {
		await page.goto('/settings');
		await page.getByRole('link', { name: /^Profile visibility/ }).click();
		await expect(page).toHaveURL(/\/profile\/privacy$/);
		await expect(page).toHaveTitle('Profile visibility · OPEN Pickleball');
		const stats = page.getByRole('switch', { name: 'Stats' });
		await expect(stats).toBeChecked();
		await expect(page.getByRole('switch')).toHaveCount(10);
		// Matches, rating history and current ratings always show (ADR 0097): no switch for them.
		await expect(page.getByTestId('privacy-history-fixed')).toBeVisible();
		for (const name of ['Match history', 'Rating history', 'Current ratings']) {
			await expect(page.getByRole('switch', { name })).toHaveCount(0);
		}

		await stats.click();
		await expect(stats).not.toBeChecked();
		await expect(page.locator('#privacy-stats-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Stats' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Home club' })).toBeChecked();

		// The keyboard works too.
		await page.getByRole('switch', { name: 'Stats' }).focus();
		await page.keyboard.press('Space');
		await expect(page.getByRole('switch', { name: 'Stats' })).toBeChecked();
	});

	test('changes who sees the gender division and age group, and keeps both after a reload', async ({
		page
	}) => {
		await page.goto('/profile/privacy');
		const division = page.getByRole('switch', { name: 'Gender division' });
		const age = page.getByRole('switch', { name: 'Age group' });
		// An adult starts with both shown to signed-in players.
		await expect(division).toBeChecked();
		await expect(division).toHaveAccessibleDescription(
			"Signed-in players Men's or women's. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings."
		);
		await expect(age).toBeChecked();
		await expect(age).toHaveAccessibleDescription(
			'Signed-in players 18+, 35+, 50+ or 65+, never your exact age.'
		);

		await division.click();
		await expect(division).not.toBeChecked();
		await expect(page.locator('#privacy-gender_division-state')).toHaveText('Only me');
		await age.click();
		await expect(age).not.toBeChecked();
		await expect(page.locator('#privacy-age_group-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Gender division' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age group' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'City and region' })).toBeChecked();
	});

	test('changes the gender division and age group with the keyboard', async ({ page }) => {
		await page.goto('/profile/privacy');
		const city = page.getByRole('switch', { name: 'City and region' });
		const division = page.getByRole('switch', { name: 'Gender division' });
		const age = page.getByRole('switch', { name: 'Age group' });
		await expect(age).toBeChecked();
		// Tab order follows the rows: city and region, then the gender division, then the age group.
		await city.focus();
		await page.keyboard.press('Tab');
		await expect(division).toBeFocused();
		await page.keyboard.press('Space');
		await expect(division).not.toBeChecked();
		await page.keyboard.press('Tab');
		await expect(age).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(age).not.toBeChecked();
		await page.keyboard.press('Space');
		await expect(age).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Gender division' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeChecked();
	});

	test('leaves rankings, keeps it after a reload, and rejoins', async ({ page }) => {
		await page.goto('/profile/privacy');
		const main = page.getByRole('switch', { name: 'Appear in rankings', exact: true });
		const area = page.getByRole('switch', { name: 'Appear in rankings for my area' });
		// An adult starts in every ranking.
		await expect(main).toBeChecked();
		await expect(area).toBeChecked();
		await main.click();
		await expect(main).not.toBeChecked();
		// The main switch rules the other two.
		await expect(area).toBeDisabled();
		await page.reload();
		await expect(main).not.toBeChecked();
		await expect(area).toBeDisabled();
		await main.click();
		await expect(main).toBeChecked();
		await expect(area).toBeEnabled();
	});

	test('leaves and rejoins player search, and keeps it after a reload', async ({ page }) => {
		await page.goto('/profile/privacy');
		const search = page.getByRole('switch', { name: 'Player search' });
		// An adult starts in search.
		await expect(search).toBeChecked();
		await expect(search).toHaveAccessibleDescription(
			'Signed-in players Other players can still add you to a match by your OPEN Code, and your profile still opens by code.'
		);
		await search.click();
		await expect(search).not.toBeChecked();
		await expect(page.locator('#privacy-search-state')).toHaveText('Only me');
		await expect(search).toHaveAccessibleDescription(
			'Only me Other players can still add you to a match by your OPEN Code.'
		);

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeChecked();

		await page.getByRole('switch', { name: 'Player search' }).click();
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeChecked();
	});

	test('changes player search with the keyboard', async ({ page }) => {
		await page.goto('/profile/privacy');
		const age = page.getByRole('switch', { name: 'Age group' });
		const search = page.getByRole('switch', { name: 'Player search' });
		await expect(search).toBeChecked();
		// Tab order follows the rows: the age group, then player search.
		await age.focus();
		await page.keyboard.press('Tab');
		await expect(search).toBeFocused();
		await page.keyboard.press('Space');
		await expect(search).not.toBeChecked();
		await page.keyboard.press('Enter');
		await expect(search).toBeChecked();
		await page.keyboard.press('Space');
		await expect(search).not.toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).not.toBeChecked();
	});

	test('fits the Profile visibility page at 320px with no sideways scroll', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await page.goto('/profile/privacy');
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeVisible();
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeVisible();
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});

	test('a fresh visit to a settings page reads me/player for the code and the settings', async ({
		page
	}) => {
		await page.goto('/profile/privacy');
		await expect(page.getByRole('switch', { name: 'Stats' })).toBeVisible();
		const reads: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/me/player') {
				reads.push(request.url());
			}
		});
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Stats' })).toBeVisible();
		expect(reads).toHaveLength(2);
	});

	test('says how to get a copy of your data', async ({ page }) => {
		await page.goto('/settings');
		await page.getByRole('link', { name: /^Copy of your data/ }).click();
		await expect(page).toHaveURL(/\/profile\/data$/);
		await expect(page.getByRole('button', { name: 'Email me a download link' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'info@openpb.org' })).toHaveCount(0);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`Profile has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await expect(page.getByTestId('my-code')).toBeVisible();
			await expect(page.getByRole('link', { name: /^View your profile/ })).toBeVisible();
			await expectNoAxeViolations(page);
		});

		test(`Settings has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/settings');
			await expect(page.getByTestId('app-version')).toBeVisible();
			await expectNoAxeViolations(page);
		});

		test(`the Profile visibility page has no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/profile/privacy');
			await expect(page.getByRole('switch', { name: 'Stats' })).toBeVisible();
			await expect(page.getByRole('switch', { name: 'Age group' })).toBeVisible();
			await expect(page.getByRole('switch', { name: 'Player search' })).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});

test('signs in, opens Profile and Settings and a page under each, goes back, and signs out', async ({
	page
}) => {
	await page.goto('/account/login');
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByLabel('Password').fill(MOCK_PASSWORD);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);

	await openFromNav(page, 'Profile');
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);

	await page.getByRole('link', { name: /^Profile details/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile details' })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Profile', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();

	await openFromNav(page, 'Settings');
	await expect(page).toHaveURL(/\/settings$/);
	await page.getByRole('link', { name: /^Profile visibility/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile visibility' })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

	await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await page.goto('/profile');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fprofile$/);
});

test.describe('the Ratings tab', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL);
		await page.goto('/');
	});

	/** Picks a format in the picker at the top of the page. */
	const pick = (page: Page, name: string) =>
		page.getByTestId('format-picker').getByRole('radio', { name, exact: true }).click();

	test('opens from the nav on Doubles > Overall, with the picker, the tile, Stats and the history', async ({
		page
	}) => {
		const tabBar = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
		await tabBar.getByRole('link', { name: 'Ratings' }).click();
		await expect(page).toHaveURL(/\/ratings$/);
		await expect(page).toHaveTitle('Ratings · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Ratings' })).toBeVisible();
		await expect(tabBar.getByRole('link', { name: 'Ratings' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(page.getByRole('heading', { level: 2 })).toHaveText([
			'Current rating',
			'Stats',
			'Rating history'
		]);

		// Two rows, each labelled where the player can see it. Row two offers her own division.
		const picker = page.getByTestId('format-picker');
		await expect(picker.getByRole('radiogroup')).toHaveCount(2);
		await expect(picker.getByText('Format', { exact: true })).toBeVisible();
		await expect(picker.getByText('Division', { exact: true })).toBeVisible();
		await expect(picker.getByRole('radio')).toHaveText([
			'Singles',
			'Doubles',
			'Overall',
			'Mixed',
			"Women's"
		]);
		await expect(picker.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(picker.getByRole('radio', { name: 'Overall' })).toBeChecked();

		// Tamsin's overall doubles rating shows in the tile, under the boxed notice.
		const current = page.getByRole('region', { name: 'Current rating' });
		await expect(current.getByTestId('demonstration-notice')).toContainText(
			'Demonstration numbers'
		);
		await expect(current.getByText("You don't have a Doubles rating yet.")).toHaveCount(0);
		await expect(current.getByText('3.41', { exact: true })).toBeVisible();
		// Her stats count every doubles match.
		const stats = page.getByRole('region', { name: 'Stats' });
		await expect(stats.getByRole('heading', { level: 3 })).toHaveText(/Doubles/);
		await expect(stats.getByTestId('format-stats')).toContainText(/Played\s*213/);
		const history = page.getByRole('region', { name: 'Rating history' });
		await expect(history.getByText('No Doubles rating changes yet.')).toHaveCount(0);
		await expect(history.getByTestId('rating-chart')).toHaveAttribute('data-format', 'doubles');
		// No reliability line above the chart, and no Details link: this is the page it opens.
		await expect(history.getByTestId('chart-reliability')).toHaveCount(0);
		await expect(current.getByRole('link', { name: 'Details' })).toHaveCount(0);
		await expect(page.getByRole('main')).not.toContainText(/OPEN rating/i);
	});

	test('moves the tile, Stats and the chart with the pick, and keeps it in the address', async ({
		page
	}) => {
		await page.goto('/ratings');
		const current = page.getByRole('region', { name: 'Current rating' });
		const tiles = current.getByTestId('ratings').getByRole('listitem');
		const stats = page.getByRole('region', { name: 'Stats' });
		const chart = page.getByRole('region', { name: 'Rating history' }).getByTestId('rating-chart');

		await pick(page, 'Mixed');
		await expect(page).toHaveURL(/\/ratings\?format=mixed_doubles$/);
		await expect(tiles).toHaveCount(1);
		await expect(tiles).toContainText('Mixed doubles');
		await expect(tiles).toContainText('3.42');
		await expect(
			tiles.getByRole('img', { name: 'Reliability 65 out of 100, reliable' })
		).toBeVisible();
		await expect(tiles).toContainText('212 matches');
		await expect(tiles).toContainText('Last played 2 Nov 2026');
		await expect(tiles).toContainText('Demonstration');
		await expect(stats.getByTestId('format-stats')).toContainText(/Played\s*212/);
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');

		await pick(page, "Women's");
		await expect(page).toHaveURL(/\/ratings\?format=doubles_women$/);
		await expect(tiles).toContainText("Women's doubles");
		await expect(tiles).toContainText('1 match');
		await expect(tiles).not.toContainText('1 matches');
		await expect(chart).toHaveAttribute('data-format', 'doubles_women');

		// Singles hides row two. A recount took her singles rating away.
		await pick(page, 'Singles');
		await expect(page).toHaveURL(/\/ratings\?format=singles$/);
		await expect(page.getByTestId('format-picker').getByRole('radiogroup')).toHaveCount(1);
		await expect(current.getByText("You don't have a Singles rating yet.")).toBeVisible();
		await expect(page.getByTestId('chart-removed')).toContainText('this rating no longer applies');

		// The pick survives a reload, and Doubles > Overall leaves the address bare.
		await page.reload();
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await pick(page, 'Doubles');
		await expect(page.getByRole('radio', { name: 'Overall' })).toBeChecked();
		await expect(page).toHaveURL(/\/ratings$/);
	});

	for (const width of [320, 1280]) {
		test(`shows her stats per format, as sent, with no sideways scroll at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/ratings');
			const stats = page.getByRole('region', { name: 'Stats' });
			const block = stats.getByTestId('format-stats').getByRole('listitem');
			// Made-up fixture stats, one format at a time, from the one picker at the top.
			await expect(stats.getByRole('radio')).toHaveCount(0);
			await expect(block).toHaveCount(1);
			// Singles has no partner or opponent mean.
			await pick(page, 'Singles');
			await expect(stats.getByRole('heading', { level: 3 })).toHaveText(/Singles/);
			await expect(block).not.toContainText(/Average (partner|opponent) rating/);
			await pick(page, 'Doubles');
			await pick(page, 'Mixed');
			await expect(stats.getByRole('heading', { level: 3 })).toHaveText(/Mixed doubles/);
			await expect(block).toContainText(/Played\s*212/);
			await expect(block).toContainText(/Won\s*121/);
			await expect(block).toContainText(/Lost\s*90/);
			await expect(block).toContainText(
				/Average partner rating\s*3\.60\s*Reliability: 75 out of 100/
			);
			await expect(block).toContainText('Demonstration');
			// No partner rating counted in her women's doubles, so none shows.
			await pick(page, "Women's");
			await expect(block).toHaveAttribute('data-format', 'doubles_women');
			await expect(block).not.toContainText('Average partner rating');
			await expect(block).toContainText('Average opponent rating');
			await expect(page.getByRole('main')).not.toContainText(/official/i);
			await expect(page.getByRole('main')).not.toContainText(/OPEN rating/i);
			// Each picker row stays on one line.
			for (const group of await page.getByTestId('format-picker').getByRole('radiogroup').all()) {
				const tops = await group
					.getByRole('radio')
					.evaluateAll((radios) => radios.map((r) => Math.round(r.getBoundingClientRect().top)));
				expect(new Set(tops).size).toBe(1);
			}
			const scroll = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(scroll).toBe(0);
		});
	}

	test('charts the picked format by keyboard, as a chart or a table, with match links', async ({
		page
	}) => {
		await page.goto('/ratings?format=mixed_doubles');
		const history = page.getByRole('region', { name: 'Rating history' });
		const chart = history.getByTestId('rating-chart');
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');
		// The chart has no format switcher of its own: the picker at the top moves it.
		await expect(history.getByRole('group', { name: 'Format' })).toHaveCount(0);
		await page.getByRole('radio', { name: 'Mixed' }).focus();
		await page.keyboard.press('ArrowRight');
		await expect(chart).toHaveAttribute('data-format', 'doubles_women');
		await page.keyboard.press('ArrowLeft');
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');

		// Show as: Chart | Table, a radio group next to the Demonstration label.
		const showAs = history.getByRole('group', { name: 'Show as' });
		await expect(showAs.getByRole('radio')).toHaveText(['Chart', 'Table']);
		await expect(showAs.getByRole('radio', { name: 'Chart' })).toBeChecked();

		// The linked points are one tab stop, on the newest. The arrow keys move between them, and
		// each shows its numbers.
		await chart.getByRole('link', { name: '17 Nov 2026: 3.42, +0.04' }).focus();
		await page.keyboard.press('ArrowLeft');
		await expect(chart.getByRole('link', { name: '14 Nov 2026: 3.40, +0.05' })).toBeFocused();
		await expect(history.getByTestId('chart-tooltip')).toContainText('Reliability: 58 out of 100');

		await showAs.getByRole('radio', { name: 'Table' }).click();
		const table = history.getByRole('table');
		// Newest first: two live updates and a recount.
		await expect(table.getByRole('row')).toHaveCount(4);
		await expect(table.getByRole('row').nth(1)).toContainText('17 Nov 2026');
		await expect(table.getByRole('row').nth(2)).toContainText('Recounted');
		const match = buildCode('match', 'ZZZ0000000G');
		await table.getByRole('link', { name: 'Open the match of 14 Nov 2026: 3.40, +0.05' }).click();
		await expect(page).toHaveURL(`/matches/${match}`);
		// Back to the tab, with the pick kept.
		const back = page.locator('#main').getByRole('link', { name: 'Ratings', exact: true });
		await expect(back).toHaveAttribute('href', '/ratings?format=mixed_doubles');
		await back.click();
		await expect(page).toHaveURL(/\/ratings\?format=mixed_doubles$/);
		await expect(page.getByRole('radio', { name: 'Mixed' })).toBeChecked();
	});

	test('links to Rating history from the section title, keeping the pick both ways', async ({
		page
	}) => {
		await page.goto('/ratings');
		await pick(page, 'Mixed');
		const history = page.getByRole('region', { name: 'Rating history' });
		const link = history.getByRole('link', { name: 'See what changed each rating' });
		await expect(link).toHaveAttribute('href', '/ratings/history?format=mixed_doubles');
		await link.click();
		await expect(page).toHaveURL(/\/ratings\/history\?format=mixed_doubles$/);
		await expect(page).toHaveTitle('Rating history · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Rating history' })).toBeVisible();
		// The page names the format and has no picker.
		await expect(page.getByTestId('history-format')).toHaveText('Mixed doubles');
		await expect(page.getByRole('radio')).toHaveCount(0);

		// The back link keeps the pick.
		const back = page.getByRole('main').getByRole('link', { name: 'Ratings', exact: true });
		await expect(back).toHaveAttribute('href', '/ratings?format=mixed_doubles');
		await back.click();
		await expect(page).toHaveURL(/\/ratings\?format=mixed_doubles$/);
		await expect(page.getByRole('radio', { name: 'Mixed' })).toBeChecked();
	});

	test('lists only the picked format on Rating history, newest first', async ({ page }) => {
		await page.goto('/ratings/history?format=mixed_doubles');
		const list = page.getByTestId('rating-history');
		const rows = list.getByRole('listitem');
		// Her mixed doubles changes: a live update, a recount, a live update.
		await expect(rows).toHaveCount(3);
		// The newest came from her mixed doubles match with Oren on 15 Oct, confirmed later.
		const first = rows.first();
		const match = buildCode('match', 'ZZZ00000004');
		await expect(first.getByRole('link')).toHaveAttribute('href', `/matches/${match}`);
		await expect(first).toContainText('Played 15 Oct 2026');
		await expect(first).toContainText('+0.04');
		await expect(first).toContainText('3.42');
		await expect(first).toContainText('Reliability: 65 out of 100');
		await expect(first).toContainText('Demonstration');
		// A recount reads in plain words: the date, not the format, under its title, then its icon.
		const recount = rows.nth(1);
		await expect(recount.getByTestId('history-plain-row')).toBeVisible();
		await expect(recount).toContainText(/^\s*Recounted\s*Demonstration\s*16 Nov 2026/);
		await expect(recount).not.toContainText('Mixed doubles');
		await expect(recount.getByTestId('row-icon')).toHaveAttribute('data-kind', 'replay');
		await expect(rows.nth(2)).toContainText('Played');
		await expect(list.getByRole('button', { name: 'Older' })).toHaveCount(0);

		await expect(page.getByTestId('history-format')).toHaveText('Mixed doubles');

		// Singles: the rating a recount took away, then two live updates.
		await page.goto('/ratings/history?format=singles');
		await expect(page.getByTestId('history-format')).toHaveText('Singles');
		await expect(rows).toHaveCount(3);
		await expect(rows.first()).toContainText(/^\s*Removed\s*Demonstration\s*16 Nov 2026/);
		await expect(rows.first()).toContainText('this rating no longer applies');
		await expect(rows.first().getByTestId('row-icon')).toHaveAttribute('data-kind', 'removed');
		// With no format it opens on Doubles: four live updates, each linking its match, and a
		// recount.
		await page.goto('/ratings/history');
		await expect(page.getByTestId('history-format')).toHaveText('Doubles');
		await expect(rows).toHaveCount(5);
		await expect(rows.first().getByRole('link')).toHaveAttribute(
			'href',
			`/matches/${buildCode('match', 'ZZZ00000004')}`
		);
		await expect(rows.nth(1)).toContainText(/^\s*Recounted/);
		await expect(page.getByRole('main')).not.toContainText(/OPEN rating|replay|engine/i);
	});

	test('a match opened from Rating history links back to Rating history', async ({ page }) => {
		await page.goto('/ratings/history?format=mixed_doubles');
		await page.getByTestId('rating-history').getByRole('link').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		const back = page.locator('#main').getByRole('link', { name: 'Rating history', exact: true });
		await expect(back).toHaveAttribute('href', '/ratings/history?format=mixed_doubles');
		await back.click();
		await expect(page).toHaveURL(/\/ratings\/history\?format=mixed_doubles$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Rating history' })).toBeVisible();
		await expect(page.getByTestId('history-format')).toHaveText('Mixed doubles');
		// A plain click goes back in history, so there is no extra entry.
		await page.goBack();
		await expect(page).not.toHaveURL(/\/matches\/M-/);
	});

	test('takes Rating history by keyboard, each match row one link to its match', async ({
		page
	}) => {
		await page.goto('/ratings/history?format=mixed_doubles');
		const links = page.getByTestId('rating-history').getByRole('link');
		// Two of the three came from one match each. The recount is not a link.
		await expect(links).toHaveCount(2);
		await expect(links.first()).toHaveAccessibleName(
			/^Mixed doubles, played 15 Oct 2026, .+\. Change \+0\.04, rating after 3\.42, reliability 65 out of 100\. Demonstration\.$/
		);
		await links.first().focus();
		await page.keyboard.press('Tab');
		await expect(links.nth(1)).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/matches\/M-/);
	});

	test('the old rating history address redirects to the tab', async ({ page }) => {
		await page.goto('/profile/ratings');
		await expect(page).toHaveURL(/\/ratings$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Ratings' })).toBeVisible();
		await expect(page.getByTestId('format-picker')).toBeVisible();
	});

	test('fits Rating history at 320px with no sideways scroll', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.goto('/ratings/history?format=doubles_women');
		await expect(page.getByTestId('rating-history').getByRole('listitem')).toHaveCount(2);
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/ratings?format=mixed_doubles');
			await expect(page.getByTestId('ratings')).toBeVisible();
			await expect(page.getByTestId('rating-chart')).toBeVisible();
			await expectNoAxeViolations(page);
		});

		test(`Rating history has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/ratings/history?format=mixed_doubles');
			await expect(page.getByTestId('rating-history')).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});

test('a player with no rating history yet reads so', async ({ page }) => {
	await signIn(page, 'kit@example.com');
	await page.goto('/ratings');
	await expect(
		page
			.getByRole('region', { name: 'Rating history' })
			.getByText(/Nothing has changed your ratings yet/)
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'See what changed each rating' })).toHaveCount(0);
});

test.describe('an account with no player and no signup details held', () => {
	test.beforeEach(async ({ page }) => {
		// The fixture has no details stored with it (as an account from before ADR 0094), so the
		// app must ask.
		await signIn(page, UNVERIFIED_EMAIL, MOCK_KEYS.verifyEmail);
		await page.goto('/profile');
	});

	test('asks for the details, names each missing one, then shows the code', async ({ page }) => {
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
		await expect(page.getByTestId('my-code')).toHaveCount(0);
		await expect(page.getByText(/can't change your privacy settings/)).toHaveCount(0);

		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByText('Enter your birth month.')).toBeVisible();
		await expect(page.getByText('Enter your birth year.')).toBeVisible();
		await expect(page.getByText('Choose a gender division.')).toBeVisible();
		await expect(page.getByText('Enter your first name.')).toBeVisible();
		await expect(page.getByText('Enter your last name.')).toBeVisible();
		await expectNoAxeViolations(page);

		await page.getByLabel('Month').selectOption('6');
		await page.getByLabel('Year').fill('1990');
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();

		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
		await page.reload();
		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
		// The backend built the name from the first and last name.
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page.getByTestId('profile-name')).toContainText('Wren Mock');
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the details form has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}

	test('a player aged 13 to 17 shows "First L." and has four settings locked off until 18', async ({
		page
	}) => {
		await page.getByLabel('Month').selectOption('1');
		await page.getByLabel('Year').fill(String(new Date().getFullYear() - 15));
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
		await page.getByRole('link', { name: /^Profile details/ }).click();
		const nameRow = page.getByTestId('profile-name');
		await expect(nameRow).toContainText('Wren M.');
		// The initial is locked until 18, so the line says so, and when it can change.
		await expect(nameRow).toContainText(
			'Your last name stays as an initial until you turn 18. Then you can change it in Profile visibility.'
		);
		await nameRow.getByRole('link', { name: 'Profile visibility' }).click();
		const name = page.getByRole('switch', { name: 'Show my last name as an initial' });
		await expect(name).toBeChecked();
		await expect(name).toBeDisabled();
		await expect(name).toHaveAccessibleDescription(
			'Shown as Wren M. This stays on until you turn 18.'
		);
		// Matches, rating history and current ratings show to signed-in players at any age.
		await expect(page.getByRole('switch', { name: 'Current ratings' })).toHaveCount(0);
		await expect(page.getByTestId('privacy-history-fixed')).toContainText('Signed-in players');
		// City and region, the gender division and rankings are locked off until 18 (ADR 0097).
		const place = page.getByRole('switch', { name: 'City and region' });
		await expect(place).not.toBeChecked();
		await expect(place).toBeDisabled();
		await expect(place).toHaveAccessibleDescription(
			'Only me You can show your city and region from age 18.'
		);
		const division = page.getByRole('switch', { name: 'Gender division' });
		await expect(division).toBeDisabled();
		await expect(division).toHaveAccessibleDescription(
			"Only me Men's or women's. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings."
		);
		const rankings = page.getByRole('switch', { name: 'Appear in rankings', exact: true });
		await expect(rankings).not.toBeChecked();
		await expect(rankings).toBeDisabled();
		await expect(rankings).toHaveAccessibleDescription(/You can appear in rankings from age 18\./);
		// No age group until 18, but the choice is theirs now, and both start private.
		const age = page.getByRole('switch', { name: 'Age group' });
		await expect(age).not.toBeChecked();
		await expect(age).toHaveAccessibleDescription(
			'Only me You have no age group until you turn 18. This choice applies from then.'
		);
		await age.click();
		await expect(age).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeChecked();
		// Out of player search until 18: the switch is off and can't be turned on.
		const search = page.getByRole('switch', { name: 'Player search' });
		await expect(search).not.toBeChecked();
		await expect(search).toBeDisabled();
		await expect(search).toHaveAccessibleDescription(
			'Only me You can be in player search from age 18. Other players can still add you to a match by your OPEN Code.'
		);
		await expectNoAxeViolations(page);
	});

	test('an under-13 birth year is refused, and the session stays refused after a reload', async ({
		page
	}) => {
		/** Fill the form with a birth year and send it. */
		async function send(year: number) {
			await page.getByLabel('Month').selectOption('6');
			await page.getByLabel('Year').fill(String(year));
			await page.getByRole('radio', { name: 'Man', exact: true }).click();
			await page.getByLabel('First name').fill('Kid');
			await page.getByLabel('Last name').fill('Mock');
			await page.getByRole('button', { name: 'Save and show my code' }).click();
		}
		await send(new Date().getFullYear() - 5);

		const refusal = page.getByText("We can't create a player profile with these details.");
		await expect(refusal).toBeVisible();
		await expect(page.getByRole('button', { name: 'Save and show my code' })).toHaveCount(0);
		// A load never creates (issue #448), so the app can't know of the refusal until it sends
		// again. The backend still refuses the session, whatever is sent.
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
		await send(1990);
		await expect(refusal).toBeVisible();
		await expect(page.getByTestId('my-code')).toHaveCount(0);
	});
});

test('signed out, the profile sends the player to sign in and back', async ({ page }) => {
	// The auth guard redirects before the page renders.
	await page.goto('/profile');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fprofile$/);
	await expect(page.getByTestId('my-code')).toHaveCount(0);
});

for (const path of ['/settings', '/profile/details', '/profile/privacy', '/profile/data']) {
	test(`signed out, ${path} sends the player to sign in and back`, async ({ page }) => {
		await page.goto(path);
		await expect(page).toHaveURL(`/account/login?next=${encodeURIComponent(path)}`);
	});
}

test('signed out, the Ratings page sends the player to sign in and back', async ({ page }) => {
	await page.goto('/ratings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fratings$/);
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
});

test('signed out, Rating history sends the player to sign in and back, with the pick', async ({
	page
}) => {
	await page.goto('/ratings/history?format=singles');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fratings%2Fhistory%3Fformat%3Dsingles$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/ratings\/history\?format=singles$/);
	await expect(page.getByTestId('history-format')).toHaveText('Singles');
});

test('signed out, the old rating history address goes to sign in too', async ({ page }) => {
	await page.goto('/profile/ratings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2F(profile%2F)?ratings$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
});
