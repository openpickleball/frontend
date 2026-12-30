import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	emailsLoaded,
	expectNoAxeViolations,
	openFromNav,
	savePlayer,
	submitSignIn
} from './helpers';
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

test.describe('an account that has a player (me/player exists)', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL);
		await page.goto('/settings');
	});

	test('Settings has the groups, then Sign out, and no code or numbers', async ({ page }) => {
		await page.goto('/settings');
		await expect(page).toHaveTitle('Settings · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await emailsLoaded(page);
		// Notifications shows because Chromium has web push and the mocks say push is on. Display
		// shows because Simple view is offered in every build since its release (frontend#764).
		await expect(page.getByRole('heading', { level: 2 })).toHaveText([
			'Display',
			'Account',
			'Notifications',
			'Emails',
			'Privacy',
			'Your data',
			'Help and about'
		]);
		const main = page.getByRole('main');
		for (const [name, href] of [
			['Profile details', '/profile/details'],
			['Password and security', '/profile/security'],
			['Profile visibility', '/profile/privacy'],
			['Connected apps', '/profile/connected-apps'],
			['Copy of your data', '/profile/data']
		]) {
			await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute(
				'href',
				href
			);
		}
		await expect(main.getByRole('link', { name: /^Profile details/ })).toHaveAttribute(
			'href',
			'/profile/details'
		);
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
		// The device's switches, Simple view and notifications, off until the player picks them,
		// then the two emails.
		await expect(page.getByRole('switch')).toHaveCount(4);
		await expect(page.getByRole('switch', { name: 'Simple view' })).not.toBeChecked();
		await expect(
			page.getByRole('switch', { name: 'Allow notifications on this device' })
		).not.toBeChecked();
		await expect(page.getByRole('textbox')).toHaveCount(0);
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

		await savePlayer(page, () => name.click());
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);
		await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await page.goto('/settings');
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page.getByTestId('profile-name')).toContainText(initial);

		// Kept after a reload, since the backend holds it.
		await page.goto('/profile/privacy');
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);

		await savePlayer(page, () => name.click());
		await expect(name).not.toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${tamsin.displayName}`);
		await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await page.goto('/settings');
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
		await expect(main.getByText('Woman', { exact: true })).toBeVisible();
		await expect(main.getByRole('button', { name: 'delete your account' })).toHaveCount(2);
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
		await savePlayer(page, () => page.getByRole('button', { name: 'Save' }).click());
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
		// The Profile picture section comes first: the mocked player may add a picture.
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Add a picture' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: 'Profile visibility' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Change email' })).toBeFocused();
		await page.keyboard.press('Tab');
		const removes = page.getByRole('button', { name: 'delete your account' });
		await expect(removes.first()).toBeFocused();
		await page.keyboard.press('Enter');
		const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect(removes.first()).toBeFocused();

		// Past the other line to the City field.
		await page.keyboard.press('Tab');
		await expect(removes.nth(1)).toBeFocused();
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
		// Profile picture is one of them: the mocked player may add a picture.
		await expect(page.getByRole('switch')).toHaveCount(10);
		// Matches, rating history and current ratings always show (ADR 0097): no switch for them.
		await expect(page.getByTestId('privacy-history-fixed')).toBeVisible();
		for (const name of ['Match history', 'Rating history', 'Current ratings']) {
			await expect(page.getByRole('switch', { name })).toHaveCount(0);
		}

		await savePlayer(page, () => stats.click());
		await expect(stats).not.toBeChecked();
		await expect(page.locator('#privacy-stats-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Stats' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Clubs' })).toBeChecked();

		// The keyboard works too.
		await page.getByRole('switch', { name: 'Stats' }).focus();
		await page.keyboard.press('Space');
		await expect(page.getByRole('switch', { name: 'Stats' })).toBeChecked();
	});

	test('changes who sees the gender and age, and keeps both after a reload', async ({ page }) => {
		await page.goto('/profile/privacy');
		const division = page.getByRole('switch', { name: 'Gender' });
		const age = page.getByRole('switch', { name: 'Age', exact: true });
		// An adult starts with both shown to signed-in players.
		await expect(division).toBeChecked();
		await expect(division).toHaveAccessibleDescription(
			"Signed-in players Man or woman. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings. While this is hidden, the community chart by gender leaves you out, from its next update."
		);
		await expect(age).toBeChecked();
		await expect(age).toHaveAccessibleDescription(
			'Signed-in players Your age in years, never your birth month or year. While this is hidden, the community chart by age leaves you out, from its next update.'
		);

		await savePlayer(page, () => division.click());
		await expect(division).not.toBeChecked();
		await expect(page.locator('#privacy-gender_division-state')).toHaveText('Only me');
		await savePlayer(page, () => age.click());
		await expect(age).not.toBeChecked();
		await expect(page.locator('#privacy-age_group-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Gender' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age', exact: true })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'City and region' })).toBeChecked();
	});

	test('changes the gender and age group with the keyboard', async ({ page }) => {
		await page.goto('/profile/privacy');
		const city = page.getByRole('switch', { name: 'City and region' });
		const division = page.getByRole('switch', { name: 'Gender' });
		const age = page.getByRole('switch', { name: 'Age', exact: true });
		await expect(age).toBeChecked();
		// Tab order follows the rows: city and region, then the gender, then the age.
		await city.focus();
		await page.keyboard.press('Tab');
		await expect(division).toBeFocused();
		await savePlayer(page, () => page.keyboard.press('Space'));
		await expect(division).not.toBeChecked();
		await page.keyboard.press('Tab');
		await expect(age).toBeFocused();
		await savePlayer(page, () => page.keyboard.press('Enter'));
		await expect(age).not.toBeChecked();
		await savePlayer(page, () => page.keyboard.press('Space'));
		await expect(age).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Gender' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age', exact: true })).toBeChecked();
	});

	test('leaves rankings, keeps it after a reload, and rejoins', async ({ page }) => {
		await page.goto('/profile/privacy');
		const main = page.getByRole('switch', { name: 'Appear in rankings', exact: true });
		const area = page.getByRole('switch', { name: 'Appear in rankings for my area' });
		// An adult starts in every ranking.
		await expect(main).toBeChecked();
		await expect(area).toBeChecked();
		await savePlayer(page, () => main.click());
		await expect(main).not.toBeChecked();
		// The main switch rules the area one.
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
			"Signed-in players Other players can still add you to a match by your OPEN Code, and your profile still opens by code. It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches."
		);
		await savePlayer(page, () => search.click());
		await expect(search).not.toBeChecked();
		await expect(page.locator('#privacy-search-state')).toHaveText('Only me');
		await expect(search).toHaveAccessibleDescription(
			"Only me Other players can still add you to a match by your OPEN Code. It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches."
		);

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Age', exact: true })).toBeChecked();

		await savePlayer(page, () => page.getByRole('switch', { name: 'Player search' }).click());
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeChecked();
	});

	test('changes player search with the keyboard', async ({ page }) => {
		await page.goto('/profile/privacy');
		const age = page.getByRole('switch', { name: 'Age', exact: true });
		const search = page.getByRole('switch', { name: 'Player search' });
		await expect(search).toBeChecked();
		// Tab order follows the rows: the age, then player search.
		await age.focus();
		await page.keyboard.press('Tab');
		await expect(search).toBeFocused();
		await savePlayer(page, () => page.keyboard.press('Space'));
		await expect(search).not.toBeChecked();
		await savePlayer(page, () => page.keyboard.press('Enter'));
		await expect(search).toBeChecked();
		await savePlayer(page, () => page.keyboard.press('Space'));
		await expect(search).not.toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Player search' })).not.toBeChecked();
	});

	test('fits the Profile visibility page at 320px with no sideways scroll', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await page.goto('/profile/privacy');
		await expect(page.getByRole('switch', { name: 'Age', exact: true })).toBeVisible();
		await expect(page.getByRole('switch', { name: 'Player search' })).toBeVisible();
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});

	test('a fresh visit to a settings page reads me/player once, for the code and the settings', async ({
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
		expect(reads).toHaveLength(1);
	});

	test('says how to get a copy of your data', async ({ page }) => {
		await page.goto('/settings');
		await page.getByRole('link', { name: /^Copy of your data/ }).click();
		await expect(page).toHaveURL(/\/profile\/data$/);
		await expect(page.getByRole('button', { name: 'Email me a download link' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'info@openpb.org' })).toHaveCount(0);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`Settings has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/settings');
			await expect(page.getByTestId('app-version')).toBeVisible();
			await emailsLoaded(page);
			await expectNoAxeViolations(page);
		});

		test(`the Profile visibility page has no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/profile/privacy');
			await expect(page.getByRole('switch', { name: 'Stats' })).toBeVisible();
			await expect(page.getByRole('switch', { name: 'Age', exact: true })).toBeVisible();
			await expect(page.getByRole('switch', { name: 'Player search' })).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});

test('signs in, opens Settings and a page under it, goes back, and signs out', async ({ page }) => {
	await page.goto('/account/login');
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByLabel('Password').fill(MOCK_PASSWORD);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);

	await openFromNav(page, 'Settings');
	await expect(page).toHaveURL(/\/settings$/);
	await page.getByRole('link', { name: /^Profile details/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile details' })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Settings', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await page.getByRole('link', { name: /^Profile visibility/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile visibility' })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

	await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await page.goto('/settings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fsettings$/);
});

test.describe('an account with no player and no signup details held', () => {
	test.beforeEach(async ({ page }) => {
		// The fixture has no details stored with it (as an account from before ADR 0094), so the
		// app must ask.
		await signIn(page, UNVERIFIED_EMAIL, MOCK_KEYS.verifyEmail);
		await page.goto('/');
	});

	test('asks for the details, names each missing one, then shows the code', async ({ page }) => {
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
		await expect(page.getByTestId('my-code')).toHaveCount(0);
		await expect(page.getByText(/can't change your privacy settings/)).toHaveCount(0);

		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByText('Enter your birth month.')).toBeVisible();
		await expect(page.getByText('Enter your birth year.')).toBeVisible();
		await expect(page.getByText('Choose a gender.')).toBeVisible();
		await expect(page.getByText('Enter your first name.')).toBeVisible();
		await expect(page.getByText('Enter your last name.')).toBeVisible();
		await expectNoAxeViolations(page);

		await page.getByLabel('Month').selectOption('6');
		await page.getByLabel('Year').fill('1990');
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();

		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
		// The backend built the name from the first and last name.
		await page.goto('/settings');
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

	test('a player aged 13 to 17 shows "First L." and has the settings for adults locked off until 18', async ({
		page
	}) => {
		await page.getByLabel('Month').selectOption('1');
		await page.getByLabel('Year').fill(String(new Date().getFullYear() - 15));
		await page.getByRole('radio', { name: 'Woman' }).click();
		await page.getByLabel('First name').fill('Wren');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
		await page.goto('/settings');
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
		// City and region, the gender, rankings and clubs are locked off until 18 (ADR 0097).
		const place = page.getByRole('switch', { name: 'City and region' });
		await expect(place).not.toBeChecked();
		await expect(place).toBeDisabled();
		await expect(place).toHaveAccessibleDescription(
			'Only me You can show your city and region from age 18.'
		);
		const division = page.getByRole('switch', { name: 'Gender' });
		await expect(division).toBeDisabled();
		await expect(division).toHaveAccessibleDescription(
			"Only me Man or woman. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings."
		);
		const rankings = page.getByRole('switch', { name: 'Appear in rankings', exact: true });
		await expect(rankings).not.toBeChecked();
		await expect(rankings).toBeDisabled();
		await expect(rankings).toHaveAccessibleDescription(/You can appear in rankings from age 18\./);
		const clubs = page.getByRole('switch', { name: 'Clubs', exact: true });
		await expect(clubs).not.toBeChecked();
		await expect(clubs).toBeDisabled();
		// No age until 18, but the choice is theirs now, and both start private.
		const age = page.getByRole('switch', { name: 'Age', exact: true });
		await expect(age).not.toBeChecked();
		await expect(age).toHaveAccessibleDescription(
			"Only me Other players can't see your age until you turn 18. This choice applies from then."
		);
		await savePlayer(page, () => age.click());
		await expect(age).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Age', exact: true })).toBeChecked();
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
	await page.goto('/settings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fsettings$/);
	await expect(page.getByTestId('my-code')).toHaveCount(0);
});

for (const path of [
	'/settings',
	'/profile/details',
	'/profile/privacy',
	'/profile/connected-apps',
	'/profile/data',
	'/community-stats'
]) {
	test(`signed out, ${path} sends the player to sign in and back`, async ({ page }) => {
		await page.goto(path);
		await expect(page).toHaveURL(`/account/login?next=${encodeURIComponent(path)}`);
	});
}

test('signed out, the old Rating history address sends the player to sign in and back, with the pick', async ({
	page
}) => {
	await page.goto('/ratings/history?format=singles');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fratings%2Fhistory%3Fformat%3Dsingles$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	// Then on to the player's own Insights page, with the pick.
	await expect(page).toHaveURL(/\/players\/P-[A-Z0-9-]+\/insights\?format=singles$/);
	await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
});

test('signed out, the old rating history address goes to sign in too', async ({ page }) => {
	await page.goto('/profile/ratings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2F(profile%2F)?ratings$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
});
