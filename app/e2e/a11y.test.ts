import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	GRANTED_CLUB,
	LARKSPUR,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PLAYERS,
	TARNWICK_CLUB,
	THISTLE_BAY,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { setClubs } from './club-members';
import {
	ESTIMATE_SCREENS,
	PROVIDER_SCREENS,
	blockSimpleHome,
	emailsLoaded,
	expectNoAxeViolations,
	signIn,
	submitSignIn
} from './helpers';

// Oren's profile: a made-up player who shows where he plays and his ratings.
const PLAYER_ROUTE = `/players/${PLAYERS.find((p) => p.key === 'oren')!.code}`;

// The signed-in player's own season recap, which nobody else has.
const RECAP_ROUTE = `/players/${PLAYERS.find((p) => p.key === 'tamsin')!.code}/insights/recap`;
const MONTH_RECAP_ROUTE = `${RECAP_ROUTE}/month?month=2026-09`;
const EVENT_RECAP_ROUTE = `${RECAP_ROUTE}/events/E-SEED-0001`;
const RECAP_ROUTES = [RECAP_ROUTE, MONTH_RECAP_ROUTE, EVENT_RECAP_ROUTE];

const CLUB_ROUTE = `/clubs/${GRANTED_CLUB}`;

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
	...RECAP_ROUTES,
	'/profile',
	'/settings',
	'/profile/security',
	'/profile/two-factor',
	'/profile/passkeys',
	'/profile/details',
	'/profile/privacy',
	'/profile/connected-apps',
	'/profile/data',
	'/community-stats',
	CLUB_ROUTE,
	'/insights/community',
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
	...RECAP_ROUTES,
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
	'/community-stats',
	CLUB_ROUTE,
	'/insights/community',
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
		const upload = page.getByRole('button', { name: 'Check the file' });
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
		await expect(page.getByRole('table').getByText('Check name')).toBeVisible();
		expect((await axe()).violations).toEqual([]);
		await page.getByRole('tab', { name: "Can't record (1)" }).click();
		await expect(page.getByRole('table').getByText(/^date: /)).toBeVisible();
		expect((await axe()).violations).toEqual([]);
		await page.getByRole('button', { name: 'Record 1 match' }).click();
		// The scan is for all three: a recorded row, a failed row and a warning.
		const table = page.getByRole('table');
		await expect(table.getByText('Recorded', { exact: true })).toBeVisible();
		await expect(table.getByText('Failed', { exact: true })).toBeVisible();
		await expect(table.getByText(/^Warning/)).toBeVisible();
		expect((await axe()).violations).toEqual([]);
	});

	test(`the search by place has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signInAsPlayer(page);
		await page.goto('/players?by=place');
		await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('Zorvale, Quenmarch');
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page.getByTestId('place-results')).toBeVisible();
		const axe = () =>
			new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
		expect((await axe()).violations).toEqual([]);

		await page.getByRole('searchbox', { name: 'Name (optional)' }).fill('ki');
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page.getByText('Type at least 3 letters of a name')).toBeVisible();
		await page.getByRole('combobox', { name: 'City' }).fill('edd');
		await expect(page.getByRole('option')).toBeVisible();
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

	test(`the dialog that closes an organizer has no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signInAsManager(page, CAPTAIN_EMAIL);
		await page.goto('/organizer');
		await page.getByRole('button', { name: /^Close organizer, / }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await expectNoAxeViolations(page, { settle: 'finite' });
		// A refusal, with its link and OK.
		await page.evaluate((organizer) => {
			window.__openMock!.edit((state) => state.events.push({ ...state.events[0], organizer }));
		}, MALLOWFEN);
		await dialog.getByRole('button', { name: 'Close organizer' }).click();
		await expect(dialog.getByRole('alert')).toBeVisible();
		await expectNoAxeViolations(page, { settle: 'finite' });
	});

	for (const route of ROUTES) {
		test(`${route} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			// The mock's matches are in 2026, and the recaps are by the year and the month.
			if (RECAP_ROUTES.includes(route)) {
				await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
			}
			if (SIGNED_IN_ROUTES.has(route)) await signInAsPlayer(page);
			await page.goto(route);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			if (route === '/settings') await emailsLoaded(page);
			if (route === CLUB_ROUTE) {
				await expect(page.getByRole('list', { name: 'Matches at this club' })).toBeVisible();
			}
			if (route === RECAP_ROUTE) {
				await expect(page.getByTestId('recap-figures')).toBeVisible();
				await expect(page.getByTestId('recap-ratings')).toBeVisible();
			}
			if (route === MONTH_RECAP_ROUTE) {
				await expect(page.getByTestId('recap-figures')).toBeVisible();
			}
			if (route === EVENT_RECAP_ROUTE) {
				await expect(page.getByTestId('chart-unlock')).toBeVisible();
			}

			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
}

// The standard Home with the note that offers Simple view (frontend#764).
for (const scheme of ['dark', 'light'] as const) {
	test(`Home with the Simple view note has no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signInAsPlayer(page);
		await page.goto('/');
		await expect(page.getByRole('button', { name: 'Turn on Simple view' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'No thanks' })).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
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

// Every merged Simple page (frontend#764), in both themes: WCAG 2.1 A and AA, then 7:1 text
// (`color-contrast-enhanced`) on its own, since Simple view promises it. Settings opens as a
// standard page in the Simple layout, so it is checked for AA only. One test per page and theme.
// The Simple record form (`/record`) is not in this list: `simple-record-match.spec.ts` checks each
// of its steps for AA and 7:1 text in both themes.
const OREN = PLAYERS.find((p) => p.key === 'oren')!;
// A seed match the other side confirmed, waiting on the signed-in player to check.
const TO_CHECK = buildCode('match', '7QK2H9WD3NF');
const h1 = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' });

const SIMPLE_PAGES: { name: string; aaa: boolean; open: (page: Page) => Promise<void> }[] = [
	{
		name: 'Simple Home',
		aaa: true,
		open: async (page) => {
			await page.goto('/');
			await expect(h1(page, /^Hello/)).toBeFocused();
			await expect(page.getByText('Your doubles rating', { exact: true })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Check the score', exact: true })).toBeVisible();
		}
	},
	{
		name: "Simple Home that didn't load",
		aaa: true,
		open: async (page) => {
			await blockSimpleHome(page);
			await page.goto('/');
			await expect(page.getByText("We can't load your Home right now.")).toBeVisible();
			await expect(h1(page, 'Hello')).toBeFocused();
		}
	},
	{
		name: 'Check a score',
		aaa: true,
		open: async (page) => {
			await page.goto(`/matches/${TO_CHECK}`);
			await expect(h1(page, 'Is this score right?')).toBeFocused();
		}
	},
	{
		name: 'Check a score, done',
		aaa: true,
		open: async (page) => {
			await page.goto(`/matches/${TO_CHECK}`);
			await page.getByRole('button', { name: 'Yes, the score is right', exact: true }).click();
			await expect(h1(page, 'Thank you. The score is confirmed.')).toBeFocused();
		}
	},
	{
		name: 'Find a player with results',
		aaa: true,
		open: async (page) => {
			await page.goto('/players?q=quill');
			await expect(page.getByRole('heading', { level: 2, name: '1 player found' })).toBeVisible();
			await expect(page.getByRole('img', { name: /^Reliability: / }).first()).toBeVisible();
		}
	},
	{
		name: "Another player's Simple page",
		aaa: true,
		open: async (page) => {
			await page.goto(`/players/${OREN.code}`);
			await expect(h1(page, OREN.displayName)).toBeFocused();
			await expect(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		}
	},
	{
		name: 'Get help with a failed copy',
		aaa: true,
		open: async (page) => {
			// The browser refuses the copy, so the error in the status region shows.
			await page.addInitScript(() => {
				Object.defineProperty(navigator.clipboard, 'writeText', {
					value: () => Promise.reject(new Error('Denied'))
				});
			});
			await page.goto('/help');
			await expect(h1(page, 'Get help')).toBeFocused();
			await page.getByRole('button', { name: 'Copy the email address', exact: true }).click();
			await expect(
				page.getByText("We couldn't copy the address. Write it down instead.")
			).toBeVisible();
		}
	},
	{
		name: 'Simple view is on',
		aaa: true,
		open: async (page) => {
			await page.goto('/simple-view');
			await expect(h1(page, 'Simple view is on')).toBeFocused();
		}
	},
	{
		name: 'Settings in the Simple layout',
		aaa: false,
		open: async (page) => {
			await page.goto('/settings');
			await expect(page.getByRole('switch', { name: 'Simple view' })).toBeChecked();
			// The device push row comes after the browser is asked.
			await expect(
				page.getByRole('switch', { name: 'Allow notifications on this device' })
			).toBeVisible();
			await emailsLoaded(page);
		}
	}
];

for (const scheme of ['dark', 'light'] as const) {
	for (const one of SIMPLE_PAGES) {
		test(`${one.name} in Simple view has no WCAG 2.1 AA${one.aaa ? ' or 7:1 text' : ''} violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
			await signInAsPlayer(page);
			await one.open(page);
			const aa = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(aa.violations).toEqual([]);
			if (!one.aaa) return;
			const enhanced = await new AxeBuilder({ page })
				.withRules(['color-contrast-enhanced'])
				.analyze();
			expect(enhanced.violations).toEqual([]);
		});
	}
}

// Your clubs (frontend#993): the last section of Home, and large links on Simple Home.
for (const scheme of ['dark', 'light'] as const) {
	for (const view of ['standard', 'simple'] as const) {
		test(`Home with your clubs has no WCAG 2.1 AA violations (${view}, ${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await signInAsPlayer(page);
			await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], GRANTED_CLUB);
			if (view === 'simple') {
				await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
			}
			await page.goto('/');
			await expect(page.locator('#main a[href^="/clubs/"]')).toHaveCount(2);
			await expectNoAxeViolations(page, { settle: 'finite' });
			if (view === 'standard') return;
			const enhanced = await new AxeBuilder({ page })
				.withRules(['color-contrast-enhanced'])
				.analyze();
			expect(enhanced.violations).toEqual([]);
		});
	}
}

// Sign-in with a provider (frontend#765), with the mocks' made-up one turned on, and the player's
// own estimated rating (frontend#982).
for (const scheme of ['dark', 'light'] as const) {
	for (const screen of [...PROVIDER_SCREENS, ...ESTIMATE_SCREENS]) {
		test(`${screen.name} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await screen.open(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
