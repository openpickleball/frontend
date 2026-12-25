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
import { expectNoAxeViolations, expectNoSidewaysScroll, submitSignIn } from './helpers';

// Disputing an organizer's void, and settling that dispute (plan `void-disputes`). Runs against
// PUBLIC_API_MOCK=all, on a phone. Larkspur's made-up admin is not in its trial and plays in no
// match. The mock state stands for the backend, so a test starts from a voided match by editing
// it. Every player is made up.

const CODE = buildCode('match', COUNTED_EVENT_MATCH);
const MATCH = `/matches/${CODE}`;
const TAMSIN = PLAYERS.find((one) => one.key === 'tamsin')!.code;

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
		([code, player, day]) =>
			window.__openMock!.edit((state) => {
				const match = state.matches.find((one) => one.code === code)!;
				match.status = 'voided';
				match.playedOn = day;
				match.organizerVoidedAt = '2026-12-10T12:00:00Z';
				match.voidDisputes = player
					? [{ player, openedAt: '2026-12-11T12:00:00Z', outcome: null }]
					: [];
			}),
		[CODE, disputed ? TAMSIN : null, playedOn] as const
	);
}

/**
 * The organizer's unread notification about the dispute, as the mocks make it when a player disputes
 * a void (`makeNotification`). `seedVoid` edits only the match, so it makes none.
 */
async function seedVoidDisputedNotice(page: Page) {
	await page.evaluate(
		([email, match]) =>
			window.__openMock!.edit((state) => {
				const counter = (state.notificationCounter ?? 0) + 1;
				state.notificationCounter = counter;
				(state.notifications ??= []).push({
					email,
					handle: `mock-notice-new-${counter}`,
					kind: 'match_void_disputed',
					match,
					createdAt: Math.floor(Date.now() / 1000),
					readAt: null
				});
			}),
		[ORGANIZER_EMAIL, CODE] as const
	);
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
	await expect(panel(page)).toContainText("the event's organizer can settle it until 11 Jan 2027.");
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

/** A 320px wide phone in this theme. */
async function smallScreen(page: Page, scheme: 'dark' | 'light') {
	await page.emulateMedia({ colorScheme: scheme });
	await page.setViewportSize({ width: 320, height: 640 });
}

/** The page fits its width and has no accessibility violations. */
async function checkPage(page: Page) {
	await expectNoSidewaysScroll(page);
	await expectNoAxeViolations(page, { settle: 'finite' });
}

for (const scheme of ['dark', 'light'] as const) {
	test(`a player's pages fit 320px with no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await smallScreen(page, scheme);
		await signIn(page, VERIFIED_EMAIL);
		await seedVoid(page);
		await page.goto(MATCH);
		await page.getByRole('button', { name: 'Dispute this void' }).click();
		await checkPage(page);
		await page.getByRole('button', { name: 'Dispute void' }).click();
		await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toBeVisible();
		await checkPage(page);
		await page.goto('/matches?show=disputed');
		await expect(myVoids(page)).toBeVisible();
		await checkPage(page);
	});

	test(`an organizer's pages fit 320px with no WCAG 2.1 AA violations (${scheme})`, async ({
		page
	}) => {
		await smallScreen(page, scheme);
		await signIn(page, ORGANIZER_EMAIL);
		await seedVoid(page, { disputed: true, playedOn: '2026-10-25' });
		await seedVoidDisputedNotice(page);
		await page.goto('/organizer');
		await expect(toSettle(page)).toBeVisible();
		// The dispute told the organizer, so the checks cover the bell with its dot.
		await expect(
			page.getByRole('link', { name: 'Notifications, unread', exact: true })
		).toBeVisible();
		await checkPage(page);
		await page.goto(MATCH);
		await settle(page).getByRole('button', { name: 'Keep or restore' }).click();
		await dialog(page)
			.getByRole('radio', { name: /Restore the match/ })
			.click();
		await dialog(page).getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await dialog(page).getByRole('button', { name: 'Settle the dispute' }).click();
		await expect(dialog(page).getByRole('alert')).toBeVisible();
		await checkPage(page);
		await page.goto(`${MATCH}/settle`);
		await expect(page.getByRole('heading', { name: 'First team' })).toBeVisible();
		await checkPage(page);
	});
}
