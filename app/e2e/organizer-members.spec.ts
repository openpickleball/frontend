import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	KEEPER_EMAIL,
	MALLOWFEN,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	SCORER_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { expectNavCurrent, openFromNav, signIn, submitSignIn } from './helpers';

// An organizer's name and members (frontend#517), on a phone, against PUBLIC_API_MOCK=all. Made-up
// organizers, players and addresses only. captain@example.com (Marit Holloway) has two-factor on and
// is the admin of Mallowfen, which is not verified, and Brackenmoor, which is.

const ORG = 'Mallowfen Paddle Crew';
const VERIFIED_ORG = 'Brackenmoor Ladder';
const pathOf = (code: string) => `/organizer/members/${code}`;
const INVITED = 'If this address can be invited, an email with a link is on its way.';

const rows = (page: Page) => page.getByTestId('member');
const rowOf = (page: Page, name: string) => rows(page).filter({ hasText: name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page) => page.getByRole('textbox', { name: 'Email' });
const confirm = (page: Page) => page.getByRole('alertdialog');
const answer = (page: Page, name: string) =>
	confirm(page).getByRole('button', { name, exact: true });
const codeField = (page: Page) => page.getByLabel('Code from your app');
const prompt = (page: Page) => page.getByRole('dialog', { name: "Confirm it's you" });
const focused = (page: Page) => page.locator(':focus');

async function signInWithCode(page: Page, email: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	await codeField(page).fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

async function openMembers(page: Page, code = MALLOWFEN) {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await page.goto(pathOf(code));
	await expect(rows(page).first()).toBeVisible();
}

/** The last two-factor step is too old for an invite or a change. */
const ageSteps = (page: Page) => page.evaluate(() => window.__openMock!.ageSteps());
const mail = (page: Page) =>
	page.evaluate(() =>
		window
			.__openMock!.mail()
			.filter((sent) => sent.kind === 'organizer_invite')
			.map((sent) => sent.to)
	);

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

test('an admin invites someone by keyboard, and a member gets the same answer but no email', async ({
	page
}) => {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await openFromNav(page, 'Events');
	await page.getByRole('link', { name: `Members for ${ORG}`, exact: true }).click();
	await expect(page).toHaveURL(pathOf(MALLOWFEN));
	await expect(page).toHaveTitle('Members · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();
	await expectNavCurrent(page, 'Events');
	await expect(rows(page).first()).toContainText('Marit Holloway');
	await expect(rows(page).first()).toContainText('You');

	// The code step first, and Cancel keeps what was typed.
	await ageSteps(page);
	await field(page).focus();
	await page.keyboard.type('new.helper@example.com');
	await page.keyboard.press('Enter');
	await expect(codeField(page)).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(prompt(page)).toHaveCount(0);
	await expect(field(page)).toHaveValue('new.helper@example.com');
	await expect(field(page)).toBeFocused();
	await expect(page.getByRole('alert')).toHaveCount(0);
	expect(await mail(page)).toEqual([]);

	await page.keyboard.press('Enter');
	await expect(codeField(page)).toBeFocused();
	await page.keyboard.type(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText(INVITED);
	const said = await focused(page).textContent();
	await expect(field(page)).toHaveValue('');
	await expect.poll(() => mail(page)).toEqual(['new.helper@example.com']);
	await scan(page);

	// A member's address: the page must not tell the difference.
	await field(page).fill(SCORER_EMAIL);
	await page.keyboard.press('Enter');
	await expect(field(page)).toHaveValue('');
	await expect(focused(page)).toContainText(INVITED);
	expect(await focused(page).textContent()).toBe(said);
	expect(await mail(page)).toEqual(['new.helper@example.com']);
});

test('an admin changes a role and removes a member, and the list keeps it', async ({ page }) => {
	await openMembers(page);
	const before = await rows(page).count();
	await ageSteps(page);
	await button(page, 'Make admin, Corin Ashby').click();
	await expect(confirm(page)).toHaveAccessibleName('Make Corin Ashby an admin?');
	await scan(page);
	await answer(page, 'Make admin').click();
	await expect(codeField(page)).toBeFocused();
	await page.keyboard.type(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(confirm(page)).toHaveCount(0);
	await expect(focused(page)).toContainText(`Corin Ashby is now an admin of ${ORG}.`);
	await expect(button(page, 'Make match manager, Corin Ashby')).toBeVisible();

	// Escape changes nothing, and focus goes back to the button.
	await button(page, 'Remove, Corin Ashby').focus();
	await page.keyboard.press('Enter');
	await expect(confirm(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(confirm(page)).toHaveCount(0);
	await expect(button(page, 'Remove, Corin Ashby')).toBeFocused();

	await page.keyboard.press('Enter');
	await answer(page, 'Remove').click();
	await expect(focused(page)).toContainText(`Corin Ashby is no longer a member of ${ORG}.`);
	await expect(rows(page)).toHaveCount(before - 1);
	await page.reload();
	await expect(rows(page)).toHaveCount(before - 1);
	await expect(rowOf(page, 'Corin Ashby')).toHaveCount(0);
});

test('the last admin with two-factor can not leave, then hands over and leaves', async ({
	page
}) => {
	await openMembers(page);
	await button(page, 'Leave, Marit Holloway').click();
	await expect(confirm(page)).toHaveAccessibleName(`Leave ${ORG}?`);
	await answer(page, 'Leave').click();
	await expect(confirm(page).getByRole('alert')).toContainText(
		`${ORG} must keep an admin with two-factor sign-in.`
	);
	await scan(page);
	await answer(page, 'Cancel').click();

	await page.evaluate((email) => window.__openMock!.turnOnTwoFactor(email), SCORER_EMAIL);
	await button(page, 'Make admin, Corin Ashby').click();
	await answer(page, 'Make admin').click();
	await expect(focused(page)).toContainText(`Corin Ashby is now an admin of ${ORG}.`);

	// Never the not found page on the way.
	await page.evaluate(() => {
		const seen: string[] = [];
		(window as unknown as { titles: string[] }).titles = seen;
		new MutationObserver(() => seen.push(document.title)).observe(document.head, {
			childList: true,
			subtree: true,
			characterData: true
		});
	});
	await button(page, 'Leave, Marit Holloway').click();
	await answer(page, 'Leave').click();
	await expect(page).toHaveURL('/organizer');
	await expect(page.getByText(`You left ${ORG}.`)).toBeVisible();
	await expect(page.getByRole('link', { name: `Members for ${VERIFIED_ORG}` })).toBeVisible();
	await expect(page.getByRole('link', { name: `Members for ${ORG}` })).toHaveCount(0);
	const titles = await page.evaluate(() => (window as unknown as { titles: string[] }).titles);
	expect(titles.filter((title) => /not found/i.test(title))).toEqual([]);
});

test('giving up the admin role turns the page into what a match manager sees', async ({ page }) => {
	await openMembers(page);
	await page.evaluate((email) => window.__openMock!.turnOnTwoFactor(email), SCORER_EMAIL);
	await button(page, 'Make admin, Corin Ashby').click();
	await answer(page, 'Make admin').click();
	await expect(focused(page)).toContainText('Corin Ashby is now an admin');
	await button(page, 'Make match manager, Marit Holloway').click();
	await answer(page, 'Make match manager').click();
	await expect(focused(page)).toContainText(`You are now a match manager of ${ORG}.`);
	await expect(page.getByText(`An admin of ${ORG} manages its members.`)).toBeVisible();
	await expect(rows(page)).toHaveCount(0);
	await scan(page);
});

test('an admin renames an organizer that is not verified, and reads why not for one that is', async ({
	page
}) => {
	await signInWithCode(page, CAPTAIN_EMAIL);
	await openFromNav(page, 'Events');
	await button(page, `Rename ${ORG}`).click();
	const dialog = page.getByRole('dialog', { name: 'Rename this organizer' });
	const name = dialog.getByRole('textbox');
	await expect(name).toBeFocused();
	await expect(name).toHaveValue(ORG);
	await scan(page);
	await name.fill('  Mallowfen Open Play  ');
	await page.keyboard.press('Enter');
	await expect(dialog).toHaveCount(0);
	await expect(button(page, 'Rename Mallowfen Open Play')).toBeFocused();
	await expect(page.getByText('Name changed', { exact: true })).toBeVisible();
	await page.reload();
	await expect(button(page, 'Rename Mallowfen Open Play')).toBeVisible();
	await expect(page.getByText(ORG)).toHaveCount(0);

	await button(page, `Rename ${VERIFIED_ORG}`).click();
	await expect(dialog).toContainText(
		`OPEN verified ${VERIFIED_ORG} under this name, so it can't be changed here.`
	);
	await expect(dialog.getByRole('textbox')).toHaveCount(0);
	await scan(page);
});

test('a match manager is told that an admin manages the members, with no link to them', async ({
	page
}) => {
	const asked: string[] = [];
	page.on('request', (request) => asked.push(new URL(request.url()).pathname));
	await signIn(page, KEEPER_EMAIL, MOCK_PASSWORD);
	await openFromNav(page, 'Events');
	await expect(page.getByRole('link', { name: `Platforms for ${ORG}` })).toBeVisible();
	await expect(page.getByRole('link', { name: `Members for ${ORG}` })).toHaveCount(0);
	await expect(button(page, `Rename ${ORG}`)).toHaveCount(0);
	await page.goto(pathOf(MALLOWFEN));
	await expect(page.getByText(`An admin of ${ORG} manages its members.`)).toBeVisible();
	expect(asked.filter((path) => path.endsWith('/members'))).toEqual([]);
});

test('the page is not found for a player who is no member', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(pathOf(MALLOWFEN));
	await expect(page.getByText("We couldn't find this page")).toBeVisible();
});

test('fits 320px with the longest names and addresses', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	for (const code of [MALLOWFEN, BRACKENMOOR]) {
		if (code === MALLOWFEN) await openMembers(page, code);
		else await page.goto(pathOf(code));
		await expect(rows(page).first()).toBeVisible();
		expect(await sidewaysScroll(page)).toBe(0);
		await field(page).fill(`${'x'.repeat(60)}@example.com`);
		expect(await sidewaysScroll(page)).toBe(0);
	}
});
