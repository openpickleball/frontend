import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	LARKSPUR,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PLAYERS,
	THISTLE_BAY,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { emailsLoaded, signIn, submitSignIn } from './helpers';

// Oren's profile: a made-up player who shows where he plays and his ratings.
const PLAYER_ROUTE = `/players/${PLAYERS.find((p) => p.key === 'oren')!.code}`;

// Every route. Dynamic segments get made-up values.
const ROUTES = [
	'/',
	'/record',
	'/matches',
	'/matches/M-7QK2-H9WD-3NFA',
	'/ratings',
	'/ratings/history',
	'/rankings',
	'/players',
	PLAYER_ROUTE,
	`${PLAYER_ROUTE}/ratings`,
	'/profile',
	'/settings',
	'/profile/security',
	'/profile/two-factor',
	'/profile/passkeys',
	'/profile/details',
	'/profile/privacy',
	'/profile/connected-apps',
	'/profile/data',
	'/account/sessions',
	'/does-not-exist',
	'/account/login',
	'/account/signup',
	'/account/verify-email/example-key',
	'/account/password/reset',
	'/account/password/reset/key/example-key'
];

// The signed-in routes send a signed-out visitor to sign in, so sign in to the mock backend first.
const SIGNED_IN_ROUTES = new Set([
	'/',
	'/record',
	'/matches',
	'/matches/M-7QK2-H9WD-3NFA',
	'/ratings',
	'/ratings/history',
	'/rankings',
	'/players',
	PLAYER_ROUTE,
	`${PLAYER_ROUTE}/ratings`,
	'/profile',
	'/settings',
	'/profile/security',
	'/profile/two-factor',
	'/profile/passkeys',
	'/profile/details',
	'/profile/privacy',
	'/profile/connected-apps',
	'/profile/data',
	'/account/sessions',
	'/does-not-exist'
]);

function signInAsPlayer(page: Page) {
	return signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
}

// The organizer's correction page, for the mock manager (two-factor on), on the made-up Event
// match. It needs no player, so the details form never stands in the way.
const SETTLE_ROUTE = '/matches/M-W6RT-3MXC-8KHV/settle';

// The organizer's results upload page, and the report of a made-up file with a recorded row, a
// failed row and a warning, uploaded through it.
const UPLOAD_ROUTE = '/organizer/events/E-SEED-0002';
const [first, second] = PLAYERS;
const RESULTS_CSV = [
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5',
	`S,RALLY,,2026-10-10,Pat Example,${first.code},,,${second.displayName},${second.code},,,11,7,,,,,,,,`,
	`S,RALLY,,10/10/2026,${first.displayName},${first.code},,,${second.displayName},${second.code},,,11,7,,,,,,,,`
].join('\n');

async function signInAsManager(page: Page, email = MANAGER_EMAIL) {
	await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

for (const scheme of ['dark', 'light'] as const) {
	test(`${UPLOAD_ROUTE} and its report have no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		// Days after the Event, so its results are still in time.
		await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
		await signInAsManager(page);
		await page.goto(UPLOAD_ROUTE);
		const upload = page.getByRole('button', { name: 'Upload results' });
		await expect(upload).toBeVisible();
		const axe = () =>
			new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
		expect((await axe()).violations).toEqual([]);

		await page.getByLabel('CSV file').setInputFiles({
			name: 'results.csv',
			mimeType: 'text/csv',
			buffer: Buffer.from(RESULTS_CSV)
		});
		await upload.click();
		// The scan is for all three: a recorded row, a failed row and a warning.
		const table = page.getByRole('table');
		await expect(table.getByText('Recorded', { exact: true })).toBeVisible();
		await expect(table.getByText('Failed', { exact: true })).toBeVisible();
		await expect(table.getByText(/^Warning/)).toBeVisible();
		expect((await axe()).violations).toEqual([]);
	});

	test(`${SETTLE_ROUTE} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/account/login');
		await submitSignIn(page, MANAGER_EMAIL, MOCK_PASSWORD);
		await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page).toHaveURL(/\/$/);
		await page.goto(SETTLE_ROUTE);
		await expect(page.getByRole('heading', { name: 'First team' })).toBeVisible();

		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	test(`an organizer's platforms have no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signInAsManager(page);
		// Larkspur has every status. Thistle Bay has a long name and a button.
		for (const code of [LARKSPUR, THISTLE_BAY]) {
			await page.goto(`/organizer/platforms/${code}`);
			await expect(page.getByTestId('platform').first()).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		}
	});

	test(`an organizer's members and an invite have no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signInAsManager(page, CAPTAIN_EMAIL);
		const axe = () =>
			new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
		// Mallowfen has members with no name and no player. Brackenmoor is verified.
		for (const code of [MALLOWFEN, BRACKENMOOR]) {
			await page.goto(`/organizer/members/${code}`);
			await expect(page.getByTestId('member').first()).toBeVisible();
			expect((await axe()).violations).toEqual([]);
		}
		await page.goto(`/organizer/invites/${MOCK_KEYS.organizerInvite}`);
		await expect(page.getByRole('button', { name: 'Accept invite' })).toBeVisible();
		expect((await axe()).violations).toEqual([]);
	});

	for (const route of ROUTES) {
		test(`${route} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			if (SIGNED_IN_ROUTES.has(route)) await signInAsPlayer(page);
			await page.goto(route);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			if (route === '/settings') await emailsLoaded(page);

			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
}

// The Simple layout (frontend#758), on its own page and around a standard page.
for (const scheme of ['dark', 'light'] as const) {
	test(`the Simple layout has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
		await signInAsPlayer(page);
		const axe = () =>
			new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
		await page.goto('/simple-view');
		await expect(page.getByRole('heading', { level: 1, name: 'Simple view is on' })).toBeVisible();
		expect((await axe()).violations).toEqual([]);
		await page.goto('/settings');
		await expect(page.getByRole('switch', { name: 'Simple view' })).toBeChecked();
		await emailsLoaded(page);
		expect((await axe()).violations).toEqual([]);
	});
}
