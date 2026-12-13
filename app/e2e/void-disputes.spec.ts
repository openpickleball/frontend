import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	COUNTED_EVENT_MATCH,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { submitSignIn } from './helpers';

// Disputing an organizer's void, and settling that dispute (plan `void-disputes`). Runs against
// PUBLIC_API_MOCK=all, on a phone. Larkspur's made-up admin is not in its trial and plays in no
// match. The mock state in sessionStorage stands for the backend, so a test starts from a voided
// match by editing it. Every player is made up.

const CODE = buildCode('match', COUNTED_EVENT_MATCH);
const MATCH = `/matches/${CODE}`;
const TAMSIN = PLAYERS.find((one) => one.key === 'tamsin')!.code;
const STATE_KEY = 'open-mock-state-v5';

type MockControls = { __openMock: { turnOnTwoFactor: (email: string) => void } };

async function signIn(page: Page, email: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	if (email === ORGANIZER_EMAIL) {
		await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await page.getByRole('button', { name: 'Continue' }).click();
	}
	await expect(page).toHaveURL(/\/$/);
	if (email === ORGANIZER_EMAIL) await finishProfile(page);
	await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
}

/** The admin has no player yet, so the app asks for the details once (made-up ones). */
async function finishProfile(page: Page) {
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill('1990');
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Last name').fill('Mock');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
}

/** The organizer voided the match two days ago. `disputed`: Tamsin disputed the void since. */
async function seedVoid(page: Page, { disputed = false, playedOn = '2026-11-18' } = {}) {
	await page.evaluate(
		([key, code, player, day]) => {
			const state = JSON.parse(sessionStorage.getItem(key!)!);
			const match = state.matches.find((one: { code: string }) => one.code === code);
			match.status = 'voided';
			match.playedOn = day;
			match.organizerVoidedAt = '2026-12-10T12:00:00Z';
			match.voidDisputes = player
				? [{ player, openedAt: '2026-12-11T12:00:00Z', outcome: null }]
				: [];
			sessionStorage.setItem(key!, JSON.stringify(state));
		},
		[STATE_KEY, CODE, disputed ? TAMSIN : null, playedOn] as const
	);
}

async function expectNoSidewaysScroll(page: Page) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

/** No WCAG 2.1 AA violation, once every animation that can end has ended. A spinner never ends. */
async function expectAccessible(page: Page) {
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
			.every((one) => one.playState === 'finished' || one.playState === 'idle')
	);
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(violations).toEqual([]);
}

const panel = (page: Page) => page.getByTestId('status-panel');
const myVoids = (page: Page) => page.getByRole('region', { name: 'Disputed voids' });
const toSettle = (page: Page) => page.getByRole('region', { name: 'Disputed voids to settle' });
const settle = (page: Page) => page.getByRole('region', { name: 'Settle this dispute' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settle this dispute' });

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/account/login');
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(email) => (window as unknown as MockControls).__openMock.turnOnTwoFactor(email),
		ORGANIZER_EMAIL
	);
});

test('a player disputes a void and withdraws, with the keyboard only', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL);
	await seedVoid(page);
	await page.goto(MATCH);
	await expect(panel(page)).toContainText('you can dispute the void until 9 Jan 2027');

	await page.getByRole('button', { name: 'Dispute this void' }).focus();
	await page.keyboard.press('Enter');
	const ask = page.getByRole('alertdialog', { name: 'Dispute this void?' });
	await expect(ask).toContainText('you can only dispute a void once');
	await ask.getByRole('button', { name: 'Dispute void' }).focus();
	await page.keyboard.press('Enter');

	await expect(page.getByText('Void disputed. The match stays voided.')).toBeVisible();
	await expect(panel(page)).toContainText("The event's organizer can settle it until 11 Jan 2027.");
	await expect(page.getByRole('heading', { name: 'Voided' })).toBeFocused();

	// The match is in its own section while the Disputed pill is on.
	await page.goto('/matches?show=disputed');
	await expect(myVoids(page).getByRole('link')).toHaveAttribute('href', MATCH);
	await myVoids(page).getByRole('link').click();

	await page.getByRole('button', { name: 'Withdraw my dispute' }).focus();
	await page.keyboard.press('Enter');
	const sure = page.getByRole('alertdialog', { name: 'Withdraw your dispute?' });
	await expect(sure).toContainText("You can't dispute this void again after you withdraw.");
	await sure.getByRole('button', { name: 'Withdraw dispute' }).focus();
	await page.keyboard.press('Enter');

	await expect(panel(page)).toContainText("so you can't dispute this void again");
	await expect(page.getByRole('heading', { name: 'Voided' })).toBeFocused();
	await expect(panel(page).getByRole('button')).toHaveCount(0);
	await page.goto('/matches?show=disputed');
	await expect(page.getByTestId('matches-section')).toBeVisible();
	await expect(myVoids(page)).toHaveCount(0);
});

test('a member restores a match from the organizer area, with the keyboard only', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL);
	await seedVoid(page, { disputed: true });
	await page.goto('/organizer');
	const row = toSettle(page).getByRole('link');
	await row.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(MATCH);
	await expect(panel(page)).toContainText('A player disputed this void.');

	await settle(page).getByRole('button', { name: 'Keep or restore' }).focus();
	await page.keyboard.press('Enter');
	await expect(dialog(page).getByRole('radio', { name: /Keep the void/ })).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Space');
	await page.keyboard.press('Tab');
	await page.keyboard.type('It was a league game.');
	await page.keyboard.press('Enter');
	await dialog(page).getByRole('button', { name: 'Settle the dispute' }).focus();
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByText('The match was recorded again with a new code.')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Disputes to settle' })).toBeVisible();
	await expect(toSettle(page)).toHaveCount(0);
});

test('a member keeps a void', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL);
	await seedVoid(page, { disputed: true });
	await page.goto(MATCH);
	await settle(page).getByRole('button', { name: 'Keep or restore' }).click();
	await dialog(page)
		.getByRole('radio', { name: /Keep the void/ })
		.click();
	await dialog(page).getByRole('textbox', { name: 'Reason' }).fill('It was a practice game.');
	await dialog(page).getByRole('button', { name: 'Settle the dispute' }).click();
	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByText('Dispute settled. The match stays voided.')).toBeVisible();
});

test('a refused restore says why and keeps the reason, and the right result settles it', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL);
	// Before the league starts, so the backend refuses to record the match again as it was.
	await seedVoid(page, { disputed: true, playedOn: '2026-10-25' });
	await page.goto(MATCH);
	await settle(page).getByRole('button', { name: 'Keep or restore' }).click();
	await dialog(page)
		.getByRole('radio', { name: /Restore the match/ })
		.click();
	const reason = dialog(page).getByRole('textbox', { name: 'Reason' });
	await reason.fill('It was a league game.');
	await dialog(page).getByRole('button', { name: 'Settle the dispute' }).click();
	const alert = dialog(page).getByRole('alert');
	await expect(alert).toBeFocused();
	await expect(alert).toContainText("The match can't be restored as it was recorded.");
	await expect(alert).toContainText("The date played must fall within the event's dates.");
	await expect(reason).toHaveValue('It was a league game.');

	await alert.getByRole('link', { name: 'Record the right result' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Record the right result');
	await page.getByLabel('Date played').fill('2026-11-18');
	await page.getByRole('textbox', { name: 'Reason' }).fill('The sheet has another date.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect(page).toHaveURL(/\/organizer$/);
	await expect(page.getByText('The right result was recorded as a new match.')).toBeVisible();
	await expect(toSettle(page)).toHaveCount(0);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`fits 320px with no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		const check = async () => {
			await expectNoSidewaysScroll(page);
			await expectAccessible(page);
		};
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 640 });
		await signIn(page, VERIFIED_EMAIL);
		await seedVoid(page);
		await page.goto(MATCH);
		await page.getByRole('button', { name: 'Dispute this void' }).click();
		await check();
		await page.getByRole('button', { name: 'Dispute void' }).click();
		await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toBeVisible();
		await check();
		await page.goto('/matches?show=disputed');
		await expect(myVoids(page)).toBeVisible();
		await check();

		await page.context().clearCookies();
		await page.evaluate((key) => {
			const state = JSON.parse(sessionStorage.getItem(key)!);
			sessionStorage.setItem(key, JSON.stringify({ ...state, session: null }));
		}, STATE_KEY);
		await signIn(page, ORGANIZER_EMAIL);
		await seedVoid(page, { disputed: true, playedOn: '2026-10-25' });
		await page.goto('/organizer');
		await expect(toSettle(page)).toBeVisible();
		await check();
		await page.goto(MATCH);
		await settle(page).getByRole('button', { name: 'Keep or restore' }).click();
		await dialog(page)
			.getByRole('radio', { name: /Restore the match/ })
			.click();
		await dialog(page).getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await dialog(page).getByRole('button', { name: 'Settle the dispute' }).click();
		await expect(dialog(page).getByRole('alert')).toBeVisible();
		await check();
		await page.goto(`${MATCH}/settle`);
		await expect(page.getByRole('heading', { name: 'First team' })).toBeVisible();
		await check();
	});
}
