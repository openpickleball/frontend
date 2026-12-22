import type { Page } from '@playwright/test';
import { CAPTAIN_EMAIL, MOCK_PASSWORD, SCORER_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn, signInWithCode } from './helpers';

// Listing an organizer on openpb.org (frontend#512), on a phone, against PUBLIC_API_MOCK=all. Made-up
// organizers and players only. captain@example.com (Marit Holloway) has two-factor on and is the
// admin of Brackenmoor, which is verified, and Mallowfen, which is not.

const ORG = 'Brackenmoor Ladder';
const UNVERIFIED_ORG = 'Mallowfen Paddle Crew';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const listButton = (page: Page, name = ORG) => button(page, `List on openpb.org, ${name}`);
const takeOffButton = (page: Page) => button(page, `Take off openpb.org, ${ORG}`);

test('an admin lists a verified organizer by keyboard, then takes it off, at 320px', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signInWithCode(page, CAPTAIN_EMAIL);
	await page.goto('/organizer');
	await expect(listButton(page)).toBeVisible();
	await expect(listButton(page, UNVERIFIED_ORG)).toHaveCount(0);

	await listButton(page).focus();
	await page.keyboard.press('Enter');
	const list = page.getByRole('dialog', { name: `List ${ORG} on openpb.org?` });
	await expect(list).toContainText('If the name is yours, it names you.');
	await expect(list.getByRole('button', { name: 'Cancel' })).toBeFocused();
	await expectNoSidewaysScroll(page);
	await expectNoAxeViolations(page, { settle: 'finite' });
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await expect(list).toHaveCount(0);
	await expect(page.getByText('Listed on openpb.org', { exact: true })).toBeVisible();
	await expect(takeOffButton(page)).toBeFocused();

	await page.reload();
	await takeOffButton(page).click();
	const takeOff = page.getByRole('dialog', { name: `Take ${ORG} off openpb.org?` });
	// It opens only after the press has read the membership again. Before that there is no fade-in
	// to settle, and axe could read its colors part way through.
	await expect(takeOff).toBeVisible();
	await expectNoSidewaysScroll(page);
	await expectNoAxeViolations(page, { settle: 'finite' });
	await takeOff.getByRole('button', { name: 'Take off', exact: true }).click();
	await expect(takeOff).toHaveCount(0);
	await expect(page.getByText('Taken off openpb.org', { exact: true })).toBeVisible();
	await expect(listButton(page)).toBeFocused();
	await expectNoSidewaysScroll(page);
});

test('a match manager of the same organizer has no control for it', async ({ page }) => {
	await signIn(page, SCORER_EMAIL, MOCK_PASSWORD);
	await page.goto('/organizer');
	await expect(page.getByRole('link', { name: `Platforms for ${ORG}` })).toBeVisible();
	await expect(page.getByRole('button', { name: 'openpb.org' })).toHaveCount(0);
});
