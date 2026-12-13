import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	EVENT_MATCH,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { expectNavCurrent, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, on a phone. Larkspur's made-up admin is not in its trial and
// plays in no match. The clock stands on a day of the made-up league, whose matches can change
// until 2027-01-13. Every player is a made-up fixture player.

const EVENT = '/organizer/events/E-SEED-0001';
const DISPUTED = buildCode('match', EVENT_MATCH);
const player = (key: string) => PLAYERS.find((one) => one.key === key)!;

type MockControls = {
	__openMock: { turnOnTwoFactor: (email: string) => void; ageSteps: () => void };
};

async function signInAsAdmin(page: Page) {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/account/login');
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(email) => (window as unknown as MockControls).__openMock.turnOnTwoFactor(email),
		ORGANIZER_EMAIL
	);
	await submitSignIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

const matches = (page: Page) => page.getByRole('region', { name: 'Matches' });
const rows = (page: Page) =>
	matches(page).getByRole('list', { name: 'Matches of this Event' }).getByRole('link');
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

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

async function fillSlot(page: Page, name: RegExp, key: string) {
	await page.getByRole('combobox', { name }).fill(player(key).code);
	await page.keyboard.press('Tab');
	await expect(
		page
			.getByTestId('chip')
			.filter({ hasText: player(key).code })
			.first()
	).toBeVisible();
}

test.beforeEach(({ page }) => signInAsAdmin(page));

test('opens a match from the Event, and voids it with the keyboard only', async ({ page }) => {
	await page.goto(EVENT);
	const row = rows(page).filter({ hasText: 'Disputed' });
	await expect(row).toHaveCount(1);
	await row.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(`${EVENT}/matches/${DISPUTED}`);
	await expectNavCurrent(page, 'Events');

	await page.getByRole('button', { name: 'Void this match' }).focus();
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('dialog', { name: 'Void this match?' });
	await expect(dialog.getByRole('textbox', { name: 'Reason' })).toBeFocused();
	await page.keyboard.type('Entered twice.');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');

	await expect(page.getByText('Match voided.')).toBeVisible();
	await expect(page.getByText('Voided', { exact: true })).toBeVisible();
	await expect(h1(page)).toBeFocused();
	await expect(page.getByRole('region', { name: 'Change this match' })).toHaveCount(0);
	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: 'Event', exact: true })
		.click();
	await expect(rows(page).filter({ hasText: 'Voided' })).toHaveCount(1);
});

test('corrects a score after the two-factor step, and keeps the form on Cancel', async ({
	page
}) => {
	await page.goto(`${EVENT}/matches/${DISPUTED}`);
	await page.getByRole('link', { name: 'Correct this match' }).click();
	await expect(h1(page)).toHaveText('Correct this match');
	await page.getByRole('textbox', { name: "Game 1, second team's points" }).fill('9');
	await page.getByRole('textbox', { name: 'Reason' }).fill('The sheet says 11 to 9.');
	await page.evaluate(() => (window as unknown as MockControls).__openMock.ageSteps());

	const save = page.getByRole('button', { name: 'Save the correction' });
	await save.click();
	const prompt = page.getByRole('dialog');
	await expect(prompt.getByLabel('Code')).toBeVisible();
	await expect(prompt.getByLabel('Password', { exact: true })).toHaveCount(0);
	await prompt.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('textbox', { name: 'Reason' })).toHaveValue(
		'The sheet says 11 to 9.'
	);
	await expect(page.getByRole('alert')).toHaveCount(0);

	await save.click();
	await prompt.getByLabel('Code').fill(MOCK_TOTP_CODE);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(page.getByText('Correction saved.')).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`${EVENT}/matches/M-`));
	await expect(page).not.toHaveURL(new RegExp(DISPUTED));
	await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
	await expect(page.getByTestId('scoreboard-team').last()).toContainText('9');
});

test('adds a match to the Event', async ({ page }) => {
	await page.goto(EVENT);
	await expect(rows(page).first()).toBeVisible();
	const before = await rows(page).count();
	await matches(page).getByRole('link', { name: 'Add a match' }).click();
	await expect(h1(page)).toHaveText('Add a match');
	await page.getByRole('radio', { name: 'Singles' }).click();
	await fillSlot(page, /^First team, player/, 'bea');
	await fillSlot(page, /^Second team, player/, 'oren');
	await page.getByRole('textbox', { name: "Game 1, first team's points" }).fill('11');
	await page.getByRole('textbox', { name: "Game 1, second team's points" }).fill('6');
	await page.getByRole('button', { name: 'Add the match' }).click();
	await expect(page.getByText('Match added.')).toBeVisible();
	await expect(h1(page)).toHaveText('Singles · Sat 12 Dec');
	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: 'Event', exact: true })
		.click();
	await expect(rows(page)).toHaveCount(before + 1);
});

test('every page of an Event match walks up its breadcrumb trail', async ({ page }) => {
	const match = `${EVENT}/matches/${DISPUTED}`;
	const walks: [string, string[]][] = [
		[`${match}/correct`, [match, EVENT, '/organizer']],
		[`${EVENT}/matches/new`, [EVENT, '/organizer']]
	];
	for (const [start, parents] of walks) {
		await page.goto(start);
		for (const parent of parents) {
			await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').last().click();
			await expect(page).toHaveURL(parent);
		}
	}
});

for (const scheme of ['dark', 'light'] as const) {
	test(`fits 320px with no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 640 });
		await page.goto(EVENT);
		await expect(rows(page).first()).toBeVisible();
		await expectNoSidewaysScroll(page);
		await expectAccessible(page);

		await page.goto(`${EVENT}/matches/${DISPUTED}`);
		const open = page.getByRole('button', { name: 'Void this match' });
		await expect(open).toBeVisible();
		await expectNoSidewaysScroll(page);
		await expectAccessible(page);
		await open.click();
		await page.getByRole('button', { name: 'Void the match' }).click();
		await expect(page.getByText('Enter a reason.')).toBeVisible();
		await expectAccessible(page);

		for (const path of [`/matches/${DISPUTED}/correct`, '/matches/new']) {
			await page.goto(`${EVENT}${path}`);
			await expect(page.getByRole('heading', { name: 'First team' })).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectAccessible(page);
		}
	});
}
