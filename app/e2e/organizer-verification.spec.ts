import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL,
	GRANTED_CLUB
} from '../src/lib/mocks/fixtures';
import { expectNoSidewaysScroll, signInWithCode, submitSignIn } from './helpers';

// Applying for verification (#424), on a phone, against PUBLIC_API_MOCK=all. Made-up organizers,
// clubs and links only. Thistle Bay Social has an open request with a moderator's question.

const THISTLE = '/organizer/verification/G-WN3P-8TQX';

/** Fills every field of the form the way a made-up organizer would, by label. */
async function fillForm(page: Page) {
	await page.getByLabel('Website or social page (optional)').fill('https://saltmarsh.example');
	await page.getByLabel('Event listing link 1').fill('https://saltmarsh.example/events/ladder');
	await page.getByLabel('Events a month').fill('4');
	await page.getByLabel('Matches a month').fill('120');
	await page.getByRole('radio', { name: 'A tournament or league platform' }).check();
	await page.getByLabel('Platform name').fill('Brackethub (made up)');
	await page.getByLabel('Club code').fill(GRANTED_CLUB);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText('Juniper Court Club')).toBeVisible();
	await page.getByLabel('Note for the moderator (optional)').fill('A weekly ladder at one club.');
	for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check();
}

test('an admin applies for a new organizer, and reads the request and its checks', async ({
	page
}) => {
	await signInWithCode(page, TWO_FACTOR_EMAIL);
	await page.goto('/organizer/new');
	await page.getByLabel('Organizer name').fill('Saltmarsh Open Play');
	await page.getByRole('button', { name: 'Create organizer' }).click();
	await expect(page).toHaveURL(/\/organizer\/verification\/G-MOCK-\d+$/);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Apply for verification' })
	).toBeVisible();
	await expect(page.getByText('a moderator decides', { exact: false })).toBeVisible();
	await expect(page.getByText('Nothing here is checked automatically')).toHaveCount(0);

	// Missing fields are caught before anything is sent, and the first one takes focus.
	await page.getByRole('button', { name: 'Send for review' }).click();
	await expect(page.getByLabel('Event listing link 1')).toBeFocused();
	await expect(page.getByText('Give at least one event listing link.')).toBeVisible();

	// An unknown club code is not added.
	await page.getByLabel('Club code').fill('C-ZZZZ-0000');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText("We couldn't find a club with this code.")).toBeVisible();

	await fillForm(page);
	await expectNoSidewaysScroll(page, { against: 'viewport' });
	await page.getByRole('button', { name: 'Send for review' }).click();

	await expect(page.getByRole('heading', { level: 1, name: 'Verification request' })).toBeVisible();
	await expect(page.getByText('Waiting for review')).toBeVisible();
	await expect(page.getByText('There is no set time for a decision.')).toBeVisible();
	// The checks run in the background: they report on a later read.
	await expect(page.getByText('The checks are running.')).toBeVisible();
	const checks = page.getByRole('list', { name: 'Checks' });
	await expect(checks.getByText('Passed')).toBeVisible({ timeout: 15_000 });
	await expect(checks.getByText('Not found')).toBeVisible();
	await expect(page.getByText('open-verification=', { exact: false })).toBeVisible();
	await expectNoSidewaysScroll(page, { against: 'viewport' });

	// Organize now says the request is open, with a way back to it.
	await page.goto('/organizer');
	await page.getByRole('link', { name: 'See request for Saltmarsh Open Play' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Verification request' })).toBeVisible();
});

test('Check again starts the checks and reads them again; a fourth run waits', async ({ page }) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer');
	await page.getByRole('link', { name: 'See request for Thistle Bay Social' }).click();
	await expect(page).toHaveURL(new RegExp(`${THISTLE}$`));
	const checks = page.getByRole('list', { name: 'Checks' });
	await expect(checks.getByText('Last checked', { exact: false })).toHaveCount(2);

	const again = page.getByRole('button', { name: 'Check again' });
	for (let run = 0; run < 3; run++) {
		await again.click();
		await expect(page.getByText('The checks are running.')).toBeVisible();
		await expect(page.getByText('The checks are running.')).toBeHidden({ timeout: 15_000 });
		await expect(checks.getByText('Last checked', { exact: false })).toHaveCount(2);
	}
	await again.click();
	await expect(
		page.getByText('The checks can run only a few times an hour', { exact: false })
	).toBeVisible();
	await expect(page.getByText('Try again in 30 minutes', { exact: false })).toBeVisible();
});

test("an admin answers a moderator's question by sending the whole form again", async ({
	page
}) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(THISTLE);
	await expect(page.getByText('A moderator asked a question')).toBeVisible();
	await expect(page.getByText('Answer by ', { exact: false }).first()).toBeVisible();
	await expect(
		page.getByText('past event that shows its results?', { exact: false })
	).toBeVisible();

	await page.getByRole('button', { name: 'Answer by updating the form' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Answer the moderator' })).toBeVisible();
	// It starts from the request's form, with the statements left to confirm.
	await expect(page.getByLabel('Website or social page (optional)')).toHaveValue(
		'https://example.org'
	);
	for (const checkbox of await page.getByRole('checkbox').all()) {
		await expect(checkbox).not.toBeChecked();
	}
	// Cancel goes back to the request, and the question is still open.
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByText('A moderator asked a question')).toBeVisible();

	await page.getByRole('button', { name: 'Answer by updating the form' }).click();
	await fillForm(page);
	await expectNoSidewaysScroll(page, { against: 'viewport' });
	await page.getByRole('button', { name: 'Send answer' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Verification request' })).toBeVisible();
	// The question is answered.
	await expect(page.getByText('A moderator asked a question')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Answer by updating the form' })).toHaveCount(0);
});

test('a typed club code goes with the answer, and comes back with its name', async ({ page }) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(THISTLE);
	await page.getByRole('button', { name: 'Answer by updating the form' }).click();
	for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check();
	const send = page.getByRole('button', { name: 'Send answer' });
	// With no club, the first press warns.
	await send.click();
	await expect(page.getByText("You didn't name a club")).toBeVisible();
	await page.setViewportSize({ width: 320, height: 640 });
	await expectNoSidewaysScroll(page, { against: 'viewport' });
	// A typed code is added on Send, without a press on Add.
	await page.getByLabel('Club code').fill(GRANTED_CLUB);
	await send.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Verification request' })).toBeVisible();
});

test('an admin withdraws the open request with a recent two-factor step', async ({ page }) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(THISTLE);
	await expect(page.getByText('A moderator asked a question')).toBeVisible();
	await expectNoSidewaysScroll(page, { against: 'viewport' });

	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(window as unknown as { __openMock: { ageSteps: () => void } }).__openMock.ageSteps()
	);
	await page.getByRole('button', { name: 'Withdraw request' }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Withdraw this verification request?' });
	await expect(dialog.getByText('will need no answer', { exact: false })).toBeVisible();
	await expect(dialog.getByText('only a few a day', { exact: false })).toBeVisible();
	await dialog.getByRole('button', { name: 'Withdraw request' }).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await prompt.getByRole('button', { name: 'Confirm' }).click();

	await expect(page.getByText('Verification request withdrawn')).toBeVisible();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Apply for verification' })
	).toBeVisible();
	// Organize no longer links to a request. The organizer's row has Apply, which opens the form.
	await page.goto('/organizer');
	const apply = page
		.getByRole('region', { name: 'Your organizers' })
		.getByRole('link', { name: 'Apply for verification for Thistle Bay Social' });
	await expect(apply).toBeVisible();
	await expect(page.getByRole('link', { name: 'See request for Thistle Bay Social' })).toHaveCount(
		0
	);
	await apply.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(new RegExp(`${THISTLE}$`));
	await expect(
		page.getByRole('heading', { level: 1, name: 'Apply for verification' })
	).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`an open question fits 320px (${colorScheme})`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await page.emulateMedia({ colorScheme });
		await signInWithCode(page, MANAGER_EMAIL);
		await page.goto(THISTLE);
		await expect(page.getByRole('button', { name: 'Answer by updating the form' })).toBeVisible();
		await expectNoSidewaysScroll(page, { against: 'viewport' });
	});
}

test('an old two-factor step asks for a code before the form is sent', async ({ page }) => {
	await signInWithCode(page, TWO_FACTOR_EMAIL);
	await page.goto('/organizer/new');
	await page.getByLabel('Organizer name').fill('Fenwick Ladder');
	await page.getByRole('button', { name: 'Create organizer' }).click();
	await expect(page).toHaveURL(/\/organizer\/verification\/G-MOCK-\d+$/);
	await fillForm(page);
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(() =>
		(window as unknown as { __openMock: { ageSteps: () => void } }).__openMock.ageSteps()
	);
	await page.getByRole('button', { name: 'Send for review' }).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await prompt.getByRole('button', { name: 'Cancel' }).click();
	await expect(prompt).toBeHidden();
	await expect(page.getByLabel('Platform name')).toHaveValue('Brackethub (made up)');
	await page.getByRole('button', { name: 'Send for review' }).click();
	await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Verification request' })).toBeVisible();
});

test('an admin without two-factor sees the prompt to set it up, not the form', async ({ page }) => {
	await page.goto('/account/login');
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/organizer/new');
	await page.getByLabel('Organizer name').fill('Brindle Social');
	await page.getByRole('button', { name: 'Create organizer' }).click();
	await expect(page).toHaveURL(/\/organizer\/verification\/G-MOCK-\d+$/);
	await expect(page.getByText('Turn on two-factor sign-in to apply.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Send for review' })).toHaveCount(0);
});
