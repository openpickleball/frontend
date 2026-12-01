import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { buildCode } from '../src/lib/domain/codes';
import { expect, test } from './fixtures';
import { openFromNav } from './helpers';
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

	test('is the settings page: the code on one line, then the settings groups, with no numbers', async ({
		page
	}) => {
		await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
		await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
		await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 2 })).toHaveText([
			'Account',
			'Privacy',
			'Your data',
			'Help and about'
		]);
		const main = page.getByRole('main');
		for (const [name, href] of [
			['Profile details', '/profile/details'],
			['Password and security', '/profile/security'],
			['Profile visibility', '/profile/privacy'],
			['Copy of your data', '/profile/data']
		]) {
			await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute(
				'href',
				href
			);
		}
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

		// The name and the other profile details are on Profile details, not here.
		await expect(main.getByTestId('profile-name')).toHaveCount(0);
		await expect(main.getByRole('link', { name: /Display name/ })).toHaveCount(0);
		// The settings themselves are on their own pages.
		await expect(page.getByRole('switch')).toHaveCount(0);
		await expect(page.getByRole('textbox')).toHaveCount(0);
		// The match count and the ratings are on Home and the Ratings tab.
		await expect(page.getByTestId('match-count')).toHaveCount(0);
		await expect(page.getByTestId('ratings')).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Ratings' })).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Matches' })).toHaveCount(0);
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
		await expect(page.getByRole('heading', { level: 2, name: 'Account' })).toBeVisible();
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
		await page.getByRole('link', { name: /^Profile visibility/ }).click();
		const name = page.getByRole('switch', { name: 'Show my last name as an initial' });
		await expect(name).not.toBeChecked();
		await expect(name).toBeEnabled();
		await expect(name).toHaveAccessibleDescription(`Shown as ${tamsin.displayName}`);

		await name.click();
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);
		await page.getByRole('main').getByRole('link', { name: 'Profile' }).click();
		await page.getByRole('link', { name: /^Profile details/ }).click();
		await expect(page.getByTestId('profile-name')).toContainText(initial);

		// Kept after a reload, since the backend holds it.
		await page.goto('/profile/privacy');
		await expect(name).toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${initial}`);

		await name.click();
		await expect(name).not.toBeChecked();
		await expect(name).toHaveAccessibleDescription(`Shown as ${tamsin.displayName}`);
		await page.getByRole('main').getByRole('link', { name: 'Profile' }).click();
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

		// Past the other two lines to the City field.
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
		await page.getByRole('link', { name: /^Profile visibility/ }).click();
		await expect(page).toHaveURL(/\/profile\/privacy$/);
		await expect(page).toHaveTitle('Profile visibility · OPEN Pickleball');
		const matches = page.getByRole('switch', { name: 'Match history' });
		await expect(matches).toBeChecked();
		await expect(page.getByRole('switch')).toHaveCount(8);
		// An adult's current ratings are always shown, so there is no switch for them.
		await expect(page.getByTestId('privacy-rating-fixed')).toBeVisible();
		await expect(page.getByRole('switch', { name: 'Current ratings' })).toHaveCount(0);

		await matches.click();
		await expect(matches).not.toBeChecked();
		await expect(page.locator('#privacy-match_history-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Match history' })).not.toBeChecked();
		await expect(page.getByRole('switch', { name: 'Stats' })).toBeChecked();

		// The keyboard works too.
		await page.getByRole('switch', { name: 'Match history' }).focus();
		await page.keyboard.press('Space');
		await expect(page.getByRole('switch', { name: 'Match history' })).toBeChecked();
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
			"Signed-in players Men's or women's. Hiding it doesn't hide a rating in men's or women's doubles."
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

	test('fits the Profile visibility page at 320px with no sideways scroll', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await page.goto('/profile/privacy');
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeVisible();
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});

	test('a fresh visit to a settings page reads me/player for the code and the settings', async ({
		page
	}) => {
		await page.goto('/profile/privacy');
		await expect(page.getByRole('switch', { name: 'Match history' })).toBeVisible();
		const reads: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/me/player') {
				reads.push(request.url());
			}
		});
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Match history' })).toBeVisible();
		expect(reads).toHaveLength(2);
	});

	test('says how to get a copy of your data', async ({ page }) => {
		await page.getByRole('link', { name: /^Copy of your data/ }).click();
		await expect(page).toHaveURL(/\/profile\/data$/);
		await expect(page.getByRole('button', { name: 'Email me a download link' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'info@openpb.org' })).toHaveCount(0);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await expect(page.getByTestId('my-code')).toBeVisible();
			await expect(page.getByTestId('app-version')).toBeVisible();
			await expectNoAxeViolations(page);
		});

		test(`the Profile visibility page has no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/profile/privacy');
			await expect(page.getByRole('switch', { name: 'Match history' })).toBeVisible();
			await expect(page.getByRole('switch', { name: 'Age group' })).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});

test('signs in, opens Profile and a settings page, goes back, and signs out', async ({ page }) => {
	await page.goto('/account/login');
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByLabel('Password').fill(MOCK_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(/\/$/);

	await openFromNav(page, 'Profile');
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);

	await page.getByRole('link', { name: /^Profile visibility/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile visibility' })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: 'Profile' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();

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

	test('opens from the nav, with the tiles, a boxed demonstration notice, then the history', async ({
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
			'Current ratings',
			'Stats',
			'Rating history',
			'What moved it'
		]);

		// Each rating the API sends, in a tile of its own, with its reliability and a
		// Demonstration label, under a boxed notice that says they are demonstration numbers.
		const current = page.getByRole('region', { name: 'Current ratings' });
		const notice = current.getByTestId('demonstration-notice');
		await expect(notice).toContainText('Demonstration numbers');
		await expect(notice).toContainText(/demonstration numbers while the rating method/);
		const tiles = current.getByTestId('ratings').getByRole('listitem');
		await expect(tiles).toHaveCount(2);
		await expect(tiles.first()).toContainText('Mixed doubles');
		await expect(tiles.first()).toContainText('3.42');
		await expect(current.getByText('Reliability: 65 out of 100')).toBeVisible();
		await expect(current.getByText('Reliability: 40 out of 100')).toBeVisible();
		await expect(tiles.first()).toContainText('212 matches');
		await expect(tiles.first()).toContainText('Last played 2 Nov 2026');
		await expect(tiles.nth(1)).toContainText('1 match');
		await expect(tiles.nth(1)).not.toContainText('1 matches');
		await expect(current.getByText('Demonstration', { exact: true })).toHaveCount(2);
		// No Details link here: this is the page it opens.
		await expect(current.getByRole('link', { name: 'Details' })).toHaveCount(0);
		await expect(page.getByRole('main')).not.toContainText(/OPEN rating/i);
	});

	test('shows what moved the ratings five changes at a time', async ({ page }) => {
		await page.goto('/ratings');
		const history = page.getByRole('region', { name: 'What moved it' });
		// No intro line that restates the title.
		await expect(history.getByText(/newest first/)).toHaveCount(0);
		const list = history.getByTestId('rating-history');
		await expect(list.getByRole('listitem')).toHaveCount(5);
		// The newest change came from her mixed doubles match with Oren on 15 Oct, confirmed later.
		const first = list.getByRole('listitem').first();
		const match = buildCode('match', 'ZZZ00000004');
		await expect(first.getByRole('link')).toHaveAttribute('href', `/matches/${match}`);
		await expect(first).toContainText('Mixed doubles');
		await expect(first).toContainText('Played 15 Oct 2026');
		await expect(first).toContainText('+0.04');
		await expect(first).toContainText('3.42');
		await expect(first).toContainText('Reliability: 65 out of 100');
		await expect(first).toContainText('Demonstration');
		// A recount, and a rating a recount took away, each in plain words.
		await expect(list.getByText('Recounted', { exact: true }).first()).toBeVisible();
		await expect(list.getByText('Removed', { exact: true })).toBeVisible();
		await expect(list.getByText(/These are the numbers that were removed/)).toBeVisible();
		await expect(history).not.toContainText(/OPEN rating|replay|engine/i);

		await expect(history.getByTestId('rating-history-range')).toHaveText('1–5 of 8');
		await expect(history.getByRole('button', { name: 'Newer' })).toBeDisabled();
		await history.getByRole('button', { name: 'Older' }).click();
		await expect(history.getByTestId('rating-history-range')).toHaveText('6–8 of 8');
		await expect(list.getByRole('listitem')).toHaveCount(3);
		await expect(history.getByRole('button', { name: 'Older' })).toBeDisabled();
		await history.getByRole('button', { name: 'Newer' }).click();
		await expect(history.getByTestId('rating-history-range')).toHaveText('1–5 of 8');
		// A tab has no back link.
		await expect(page.getByRole('main').getByRole('link', { name: 'Profile' })).toHaveCount(0);
	});

	for (const width of [320, 1280]) {
		test(`shows her stats per format, as sent, at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/ratings');
			const stats = page.getByRole('region', { name: 'Stats' });
			const block = stats.getByTestId('format-stats').getByRole('listitem');
			const pick = (name: string) => stats.getByRole('radio', { name, exact: true }).click();
			// Made-up fixture stats, one format at a time: Singles and Doubles first, then the doubles
			// breakdown, with no breakdown label, since the switcher names the format.
			await expect(stats.getByRole('radio')).toHaveText([
				'Singles',
				'Doubles',
				'Mixed doubles',
				"Women's doubles"
			]);
			await expect(block).toHaveCount(1);
			await expect(stats).not.toContainText('Doubles breakdown');
			// Singles has no partner or opponent mean.
			await pick('Singles');
			await expect(stats.getByRole('heading', { level: 3 })).toHaveText('Singles');
			await expect(block).not.toContainText(/Average (partner|opponent) rating/);
			await pick('Mixed doubles');
			await expect(stats.getByRole('heading', { level: 3 })).toHaveText('Mixed doubles');
			await expect(block).toContainText(/Played\s*212/);
			await expect(block).toContainText(/Won\s*121/);
			await expect(block).toContainText(/Lost\s*90/);
			await expect(block).toContainText(
				/Average partner rating\s*3\.60\s*Reliability: 75 out of 100/
			);
			await expect(block).toContainText('Demonstration');
			// No partner rating counted in her women's doubles, so none shows.
			await pick("Women's doubles");
			await expect(block).toHaveAttribute('data-format', 'doubles_women');
			await expect(block).not.toContainText('Average partner rating');
			await expect(block).toContainText('Average opponent rating');
			await expect(page.getByRole('main')).not.toContainText(/official/i);
			await expect(page.getByRole('main')).not.toContainText(/OPEN rating/i);
			const scroll = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(scroll).toBe(0);
		});
	}

	test('a match opened from What moved it links back to the Ratings tab', async ({ page }) => {
		await page.goto('/ratings');
		const moved = page.getByRole('region', { name: 'What moved it' });
		await moved.getByTestId('rating-history').getByRole('link').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		const back = page.locator('#main').getByRole('link', { name: 'Ratings', exact: true });
		await expect(back).toHaveAttribute('href', '/ratings');
		await back.click();
		await expect(page).toHaveURL(/\/ratings$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Ratings' })).toBeVisible();
		// A plain click goes back in history, so there is no extra entry.
		await page.goBack();
		await expect(page).not.toHaveURL(/\/matches\/M-/);
	});

	test('takes What moved it by keyboard, each match row one link to its match', async ({
		page
	}) => {
		await page.goto('/ratings');
		const moved = page.getByRole('region', { name: 'What moved it' });
		const links = moved.getByTestId('rating-history').getByRole('link');
		// Two of the five on the first page came from one match each. The recounts are not links.
		await expect(links).toHaveCount(2);
		await expect(moved.getByText('Recounted', { exact: true }).first()).toBeVisible();
		await expect(links.first()).toHaveAccessibleName(
			/^Mixed doubles, played 15 Oct 2026, .+\. Change \+0\.04, rating after 3\.42, reliability 65 out of 100\. Demonstration\.$/
		);
		await links.first().focus();
		await page.keyboard.press('Tab');
		await expect(links.nth(1)).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(moved.getByRole('button', { name: 'Older' })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(moved.getByTestId('rating-history-range')).toHaveText('6–8 of 8');
		await expect(links).toHaveCount(2);
		await links.first().focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/matches\/M-/);
	});

	test('charts the history above the list, by keyboard, with a table and match links', async ({
		page
	}) => {
		await page.goto('/ratings');
		const history = page.getByRole('region', { name: 'Rating history' });
		const chart = history.getByTestId('rating-chart');
		// A recount removed her singles rating, so it opens on mixed doubles, which she still holds.
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');
		await expect(
			page.getByRole('region', { name: 'What moved it' }).getByTestId('rating-history')
		).toBeVisible();
		await expect(history.getByTestId('chart-reliability')).toContainText(
			'Reliability: 65 out of 100'
		);
		// The one switcher sits in Stats, above, and moves the chart too. It is a radio group: arrow
		// keys move between the formats, and Tab goes on to the chart's points.
		const stats = page.getByRole('region', { name: 'Stats' });
		await expect(history.getByRole('radio')).toHaveCount(0);
		await stats.getByRole('radio', { name: 'Mixed doubles' }).focus();
		await page.keyboard.press('ArrowRight');
		await expect(chart).toHaveAttribute('data-format', 'doubles_women');
		await expect(history.getByTestId('chart-reliability')).toContainText(
			'Reliability from an external rating: 30 out of 100'
		);
		await page.keyboard.press('ArrowLeft');
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');
		// The linked points are one tab stop, on the newest. The arrow keys move between them, and
		// each shows its numbers.
		await page.keyboard.press('Tab');
		await expect(chart.getByRole('link', { name: '17 Nov 2026: 3.42, +0.04' })).toBeFocused();
		await page.keyboard.press('ArrowLeft');
		await expect(chart.getByRole('link', { name: '14 Nov 2026: 3.40, +0.05' })).toBeFocused();
		await expect(history.getByTestId('chart-tooltip')).toContainText('Reliability: 58 out of 100');
		await page.keyboard.press('Tab');
		await expect(history.getByRole('button', { name: 'Show as table' })).toBeFocused();

		const toggle = history.getByRole('button', { name: 'Show as table' });
		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		const table = history.getByRole('table');
		// Newest first: two live updates and a recount.
		await expect(table.getByRole('row')).toHaveCount(4);
		await expect(table.getByRole('row').nth(1)).toContainText('17 Nov 2026');
		await expect(table.getByRole('row').nth(2)).toContainText('Recounted');
		const match = buildCode('match', 'ZZZ0000000G');
		await table.getByRole('link', { name: 'Open the match of 14 Nov 2026: 3.40, +0.05' }).click();
		await expect(page).toHaveURL(`/matches/${match}`);
	});

	test('the old rating history address redirects to it', async ({ page }) => {
		await page.goto('/profile/ratings');
		await expect(page).toHaveURL(/\/ratings$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Ratings' })).toBeVisible();
		await expect(page.getByTestId('rating-history')).toBeVisible();
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/ratings');
			await expect(page.getByTestId('ratings')).toBeVisible();
			await expect(page.getByTestId('rating-history')).toBeVisible();
			await expectNoAxeViolations(page);
		});
	}
});

test('a player with no rating history yet reads so', async ({ page }) => {
	await signIn(page, 'kit@example.com');
	await page.goto('/ratings');
	await expect(page.getByText(/Nothing has changed your ratings yet/)).toBeVisible();
});

test.describe('an account with no player and no signup details held', () => {
	test.beforeEach(async ({ page }) => {
		// The fixture signed up before this session, so nothing is held: the app must ask.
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

	test('a player aged 13 to 17 shows "First L." and keeps current ratings private until 18', async ({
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
		const ratings = page.getByRole('switch', { name: 'Current ratings' });
		await expect(ratings).not.toBeChecked();
		await ratings.click();
		// The backend's own refusal, and the switch goes back.
		await expect(
			page.getByText('Current ratings can be shown to other players only from age 18.')
		).toBeVisible();
		await expect(page.getByRole('switch', { name: 'Current ratings' })).not.toBeChecked();
		// No age group until 18, but the choice is theirs now, and both start private.
		const age = page.getByRole('switch', { name: 'Age group' });
		await expect(age).not.toBeChecked();
		await expect(age).toHaveAccessibleDescription(
			'Only me You have no age group until you turn 18. This choice applies from then.'
		);
		await expect(page.getByRole('switch', { name: 'Gender division' })).not.toBeChecked();
		await age.click();
		await expect(age).toBeChecked();
		await page.reload();
		await expect(page.getByRole('switch', { name: 'Age group' })).toBeChecked();
		await expectNoAxeViolations(page);
	});

	test('an under-13 birth year is refused, and stays refused after a reload', async ({ page }) => {
		await page.getByLabel('Month').selectOption('6');
		await page.getByLabel('Year').fill(String(new Date().getFullYear() - 5));
		await page.getByRole('radio', { name: 'Man', exact: true }).click();
		await page.getByLabel('First name').fill('Kid');
		await page.getByLabel('Last name').fill('Mock');
		await page.getByRole('button', { name: 'Save and show my code' }).click();

		const refusal = page.getByText("We can't create a player profile with these details.");
		await expect(refusal).toBeVisible();
		await expect(page.getByRole('button', { name: 'Save and show my code' })).toHaveCount(0);
		await page.reload();
		await expect(refusal).toBeVisible();
	});
});

test('signed out, the profile sends the player to sign in and back', async ({ page }) => {
	// The auth guard redirects before the page renders.
	await page.goto('/profile');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fprofile$/);
	await expect(page.getByTestId('my-code')).toHaveCount(0);
});

for (const path of ['/profile/details', '/profile/privacy', '/profile/data']) {
	test(`signed out, ${path} sends the player to sign in and back`, async ({ page }) => {
		await page.goto(path);
		await expect(page).toHaveURL(`/account/login?next=${encodeURIComponent(path)}`);
	});
}

test('signed out, the Ratings page sends the player to sign in and back', async ({ page }) => {
	await page.goto('/ratings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fratings$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
});

test('signed out, the old rating history address goes to sign in too', async ({ page }) => {
	await page.goto('/profile/ratings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2F(profile%2F)?ratings$/);
	await expect(page.getByTestId('rating-history')).toHaveCount(0);
});
