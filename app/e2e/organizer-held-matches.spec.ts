import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import {
	COUNTED_EVENT_MATCH,
	EVENT_MATCH,
	MANAGER_EMAIL,
	ORGANIZER_EMAIL
} from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signInWithCode, tabTo } from './helpers';

// An organizer's held matches (plan `organizer-held-matches`). Runs against PUBLIC_API_MOCK=all, on
// a phone. The mock manager (two-factor on, a Larkspur member) plays in none of these matches. No
// made-up Event match is held, so a test holds one by editing the mock state in sessionStorage,
// which stands for the backend. Every player is made up.

const COUNTED = buildCode('match', COUNTED_EVENT_MATCH);
const DISPUTED = buildCode('match', EVENT_MATCH);
const STATE_KEY = 'open-mock-state-v5';

type MockControls = { __openMock: { turnOnTwoFactor: (email: string) => void } };

/**
 * Sign in as a Larkspur member with two-factor on. Neither has a player yet, so the app asks for
 * made-up details once.
 */
async function signInAsMember(page: Page, email = MANAGER_EMAIL) {
	await page.goto('/account/login');
	if (email === ORGANIZER_EMAIL) {
		await page.waitForFunction(() => '__openMock' in window);
		await page.evaluate(
			(admin) => (window as unknown as MockControls).__openMock.turnOnTwoFactor(admin),
			email
		);
	}
	await signInWithCode(page, email, { open: false });
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill('1990');
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Last name').fill('Mock');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
	// The mocks save their state as they answer, so nothing may be out when a test edits it.
	await page.waitForLoadState('networkidle');
}

/** Put a match on hold. `otherVouched`: the other match of the hold is vouched for already. */
async function seedHold(page: Page, code: string, { otherVouched = false } = {}) {
	await page.evaluate(
		([key, held, other]) => {
			const state = JSON.parse(sessionStorage.getItem(key)!);
			const match = state.matches.find((one: { code: string }) => one.code === held);
			match.hold = { vouched: [], otherVouched: other };
			sessionStorage.setItem(key, JSON.stringify(state));
		},
		[STATE_KEY, code, otherVouched] as const
	);
}

const section = (page: Page) => page.getByRole('region', { name: 'Held matches' });
const row = (page: Page) => section(page).getByRole('link');
const disputes = (page: Page) => page.getByRole('region', { name: 'Disputes to settle' });

test('a manager vouches for a held match from the Events page, with the keyboard only', async ({
	page
}) => {
	await signInAsMember(page);
	await seedHold(page, COUNTED);
	await page.goto('/organizer');
	await expect(row(page)).toHaveCount(1);
	await expect(row(page)).toHaveAccessibleName(/ Needs your vouch\.$/);

	await tabTo(page, row(page), { max: 60 });
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(`/matches/${COUNTED}`);
	await expect(page.getByTestId('match-tags')).toHaveText('Needs your vouch');
	await expect(page.getByRole('region', { name: 'Event organizer' })).toHaveCount(0);

	await tabTo(page, page.getByRole('button', { name: 'This match really happened' }), { max: 60 });
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('alertdialog', { name: 'Vouch for this match?' });
	await expect(dialog).toBeVisible();
	await tabTo(page, dialog.getByRole('button', { name: 'Vouch for match' }), { checkFirst: true });
	await page.keyboard.press('Enter');
	await expect(page.getByText('Vouched. The hold ends once the others vouch too.')).toBeVisible();
	await expect(page.getByTestId('match-tags')).toHaveText('On hold');

	// It stays in the list until the other match is vouched for too, with the other tag.
	await page.goto('/organizer');
	await expect(row(page)).toHaveAccessibleName(/ On hold\.$/);
});

test('a match leaves the list once its hold ends', async ({ page }) => {
	await signInAsMember(page);
	await seedHold(page, COUNTED, { otherVouched: true });
	await page.goto('/organizer');
	await row(page).click();
	await page.getByRole('button', { name: 'This match really happened' }).click();
	await page.getByRole('button', { name: 'Vouch for match' }).click();
	await expect(
		page.getByText('Vouched. The hold has ended and the match now counts.')
	).toBeVisible();
	await expect(page.getByTestId('match-tags')).toHaveText('Confirmed');
	await page.goto('/organizer');
	await expect(disputes(page).getByRole('link')).toHaveCount(1);
	await expect(section(page)).toHaveCount(0);
});

test('settling a held dispute says that the match is on hold, and Events lists it', async ({
	page
}) => {
	await signInAsMember(page);
	await seedHold(page, DISPUTED);
	await page.goto('/organizer');
	// Disputed comes before the hold, as in the backend's order of states.
	await expect(row(page)).toHaveAccessibleName(/ Disputed\.$/);

	await page.goto(`/matches/${DISPUTED}`);
	await page.getByRole('button', { name: 'Confirm or void' }).click();
	const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
	const confirm = dialog.getByRole('radio', { name: /Confirm the score/ });
	await expect(confirm).toContainText("The match counts, unless it's on hold.");
	await confirm.click();
	await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked the score sheet.');
	await dialog.getByRole('button', { name: 'Settle the dispute' }).click();

	await expect(page).toHaveURL(/\/organizer$/);
	await expect(
		page.getByText(
			"Dispute settled. The match is on hold, so it doesn't count yet. See Held matches."
		)
	).toBeVisible();
	await expect(disputes(page).getByText('No disputes to settle')).toBeVisible();
	await expect(row(page)).toHaveAccessibleName(/ Needs your vouch\.$/);
});

test('a correction of a held dispute is on hold too', async ({ page }) => {
	await signInAsMember(page);
	await seedHold(page, DISPUTED);
	await page.goto(`/matches/${DISPUTED}/settle`);
	await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the score sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();

	await expect(page).toHaveURL(/\/organizer$/);
	await expect(
		page.getByText(
			"Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches."
		)
	).toBeVisible();
	await expect(row(page)).toHaveCount(1);
	await expect(row(page)).not.toHaveAttribute('href', `/matches/${DISPUTED}`);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`fits 320px with no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		const check = async () => {
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		};
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 640 });
		// The admin, as in the void disputes' check. The manager is also in an unverified organizer,
		// whose notice on Events has a button name axe refuses.
		await signInAsMember(page, ORGANIZER_EMAIL);
		await seedHold(page, COUNTED);
		await seedHold(page, DISPUTED);
		await page.goto('/organizer');
		await expect(row(page)).toHaveCount(2);
		await check();
		await page.goto(`/matches/${COUNTED}`);
		await expect(page.getByTestId('match-tags')).toHaveText('Needs your vouch');
		await check();
	});
}
