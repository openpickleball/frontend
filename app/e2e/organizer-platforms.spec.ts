import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLATFORMS,
	PLATFORM_IDS,
	THISTLE_BAY
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { expectNavCurrent, openFromNav, signIn, submitSignIn } from './helpers';

// An organizer's platforms (frontend#519), on a phone, against PUBLIC_API_MOCK=all. Made-up
// organizers and platforms only. organizer@example.com is an admin of Larkspur, which is verified.
// manager@example.com is its match manager, and an admin of Thistle Bay, which is not verified.

const ORG = 'Larkspur Paddle League';
const pathOf = (code: string) => `/organizer/platforms/${code}`;
const granted = `Paddle Planner now has access for ${ORG}.`;
const removed = `Paddle Planner no longer has access for ${ORG}.`;

const rows = (page: Page) => page.getByTestId('platform');
const rowOf = (page: Page, name: string) => rows(page).filter({ hasText: name });
const field = (page: Page) => page.getByRole('textbox', { name: 'Client ID' });
const submit = (page: Page) => page.getByRole('button', { name: 'Grant access' });
const removeButton = (page: Page, name: string) =>
	page.getByRole('button', { name: `Remove access for ${name}`, exact: true });
const confirm = (page: Page) => page.getByRole('alertdialog');
const confirmRemove = (page: Page) =>
	confirm(page).getByRole('button', { name: 'Remove access', exact: true });
const prompt = (page: Page) => page.getByRole('dialog', { name: "Confirm it's you" });

async function signInWithCode(page: Page, email: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

/** Signs in as the admin of the verified organizer, with two-factor turned on first. */
async function signInAsAdmin(page: Page) {
	await page.goto('/account/login');
	// The mocks start after the page loads.
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate((email) => window.__openMock!.turnOnTwoFactor(email), ORGANIZER_EMAIL);
	await signInWithCode(page, ORGANIZER_EMAIL);
}

/** The last two-factor step is too old for a grant or a removal. */
const ageSteps = (page: Page) => page.evaluate(() => window.__openMock!.ageSteps());

async function scan(page: Page) {
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((a) => a.effect?.getTiming().iterations !== Infinity)
				.map((a) => a.finished.catch(() => undefined))
		)
	);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

const sidewaysScroll = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('an admin grants a platform and removes it, by keyboard, with the two-factor step', async ({
	page
}) => {
	await signInAsAdmin(page);
	await openFromNav(page, 'Events');
	await page.getByRole('link', { name: `Platforms for ${ORG}`, exact: true }).click();
	await expect(page).toHaveURL(pathOf(LARKSPUR));
	await expect(page).toHaveTitle('Platforms · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Platforms' })).toBeVisible();
	await expectNavCurrent(page, 'Events');
	const before = await rows(page).count();

	// The code step first, and Cancel keeps what was typed.
	await ageSteps(page);
	await field(page).focus();
	await page.keyboard.type(PLATFORM_IDS.planner);
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Code from your app')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(prompt(page)).toHaveCount(0);
	await expect(field(page)).toHaveValue(PLATFORM_IDS.planner);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(field(page)).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Code from your app')).toBeFocused();
	await page.keyboard.type(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(page.locator(':focus')).toContainText(granted);
	await expect(rows(page)).toHaveCount(before + 1);
	await expect(rowOf(page, 'Paddle Planner')).toContainText(PLATFORM_IDS.planner);
	await expect(rowOf(page, 'Paddle Planner')).toContainText('Approved');
	await expect(field(page)).toHaveValue('');
	await scan(page);

	// The removal: Cancel in the code step leaves the confirm open, with focus in it.
	await ageSteps(page);
	await removeButton(page, 'Paddle Planner').focus();
	await page.keyboard.press('Enter');
	await expect(confirm(page)).toHaveAccessibleName('Remove access for Paddle Planner?');
	await scan(page);
	await page.keyboard.press('Tab');
	await expect(confirmRemove(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Code from your app')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(prompt(page)).toHaveCount(0);
	await expect(confirm(page)).toBeVisible();
	await expect(confirm(page).getByRole('alert')).toHaveCount(0);
	await expect(confirmRemove(page)).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Code from your app')).toBeFocused();
	await page.keyboard.type(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(confirm(page)).toHaveCount(0);
	await expect(page.locator(':focus')).toContainText(removed);
	await expect(rows(page)).toHaveCount(before);

	await page.reload();
	await expect(rows(page)).toHaveCount(before);
	await expect(rowOf(page, 'Paddle Planner')).toHaveCount(0);
	await expect(page.getByText(removed)).toHaveCount(0);
});

test('a client ID that can not be granted, or is listed, says so by the field', async ({
	page
}) => {
	await signInAsAdmin(page);
	await page.goto(pathOf(LARKSPUR));
	await field(page).fill(PLATFORM_IDS.dovetail);
	await submit(page).click();
	await expect(field(page)).toBeFocused();
	await expect(field(page)).toHaveAccessibleDescription(/^This client ID can't be granted\./);
	await expect(field(page)).toHaveValue(PLATFORM_IDS.dovetail);
	await scan(page);
	await field(page).fill(PLATFORM_IDS.bracketwren);
	await submit(page).click();
	await expect(field(page)).toHaveAccessibleDescription(
		`This platform is already listed for ${ORG}.`
	);
});

test('a lost connection keeps the form and the confirm, and a retry works', async ({
	page,
	context
}) => {
	await signInAsAdmin(page);
	await page.goto(pathOf(LARKSPUR));
	await field(page).fill(PLATFORM_IDS.planner);
	await context.setOffline(true);
	await submit(page).click();
	const problem = page.getByRole('main').getByRole('alert');
	await expect(problem).toContainText("We can't reach the server.");
	await expect(field(page)).toHaveValue(PLATFORM_IDS.planner);
	await context.setOffline(false);
	await submit(page).click();
	await expect(page.getByText(granted)).toBeVisible();

	await removeButton(page, 'Paddle Planner').click();
	await context.setOffline(true);
	await confirmRemove(page).click();
	await expect(confirm(page).getByRole('alert')).toContainText("We can't reach the server.");
	await context.setOffline(false);
	await confirmRemove(page).click();
	await expect(page.getByText(removed)).toBeVisible();
});

test('a match manager sees the list alone, and a stranger to the organizer no page', async ({
	page
}) => {
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(pathOf(LARKSPUR.toLowerCase().replaceAll('-', '')));
	await expect(rows(page).first()).toBeVisible();
	await expect(
		page.getByText(`An admin of ${ORG} grants a platform access and removes it.`)
	).toBeVisible();
	await expect(field(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Remove access/ })).toHaveCount(0);

	await page.evaluate(
		([email, code]) => window.__openMock!.removeMembership(email, code),
		[MANAGER_EMAIL, LARKSPUR]
	);
	await page.goto(pathOf(LARKSPUR));
	await expect(
		page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
	).toBeVisible();
});

test('losing the membership while the page is open takes it away', async ({ page }) => {
	await signInAsAdmin(page);
	await page.goto(pathOf(LARKSPUR));
	await field(page).fill(PLATFORM_IDS.planner);
	await page.evaluate(
		([email, code]) => window.__openMock!.removeMembership(email, code),
		[ORGANIZER_EMAIL, LARKSPUR]
	);
	await submit(page).click();
	await expect(
		page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
	).toBeVisible();
});

test('an admin without two-factor is sent to set it up, and nothing is listed', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(pathOf(LARKSPUR));
	const link = page.getByRole('main').getByRole('link', { name: 'Set up two-factor' });
	await expect(link).toHaveAttribute('href', '/profile/two-factor');
	await expect(rows(page)).toHaveCount(0);
	await expect(field(page)).toHaveCount(0);
	await scan(page);
});

test('long names and client IDs fit a 320px phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(pathOf(THISTLE_BAY));
	const long = PLATFORMS.find((platform) => platform.clientId === PLATFORM_IDS.longNames)!;
	await expect(rowOf(page, long.name)).toContainText('Owned by Thistle Bay Social');
	expect(await sidewaysScroll(page)).toBe(0);
	// Not verified, so no grant, but a grant can still be removed.
	await expect(field(page)).toHaveCount(0);
	await expect(page.getByText(/^OPEN must verify Thistle Bay Social before/)).toBeVisible();
	await removeButton(page, 'Paddle Planner').click();
	await confirmRemove(page).click();
	await expect(
		page.getByText('Paddle Planner no longer has access for Thistle Bay Social.')
	).toBeVisible();
	expect(await sidewaysScroll(page)).toBe(0);

	// The long name in the confirm and the message as well.
	await page.evaluate(() => window.__openMock!.reset());
	await signInAsAdmin(page);
	await page.goto(pathOf(LARKSPUR));
	await field(page).fill(PLATFORM_IDS.longNames);
	await submit(page).click();
	await expect(page.locator(':focus')).toContainText(long.name);
	expect(await sidewaysScroll(page)).toBe(0);
	await removeButton(page, long.name).click();
	await expect(confirm(page)).toBeVisible();
	const inside = await confirm(page).evaluate((box) => box.scrollWidth - box.clientWidth);
	expect(inside).toBe(0);
	await scan(page);
});
