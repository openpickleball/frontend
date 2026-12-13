import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The 30-day limit on a new match (frontend#616), against PUBLIC_API_MOCK=all. Made-up players.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const MATCH_URL = /\/matches\/M-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const TOO_OLD = 'A match must be recorded within 30 days of the day it was played.';

const date = (page: Page) => page.getByLabel('Date played');
const record = (page: Page) => page.getByRole('button', { name: 'Record and confirm score' });

test('a match is refused on day 31, kept offline on day 30, and fixed once it was sent too late', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T23:58:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(date(page)).toHaveAttribute('min', '2026-11-12');
	await page.getByRole('radio', { name: 'Singles' }).click();
	const opponent = page.getByLabel('Your opponent: name or OPEN code');
	await opponent.fill(codeOf('kit'));
	await opponent.blur();
	await expect(page.getByRole('button', { name: `Remove ${codeOf('kit')}` })).toBeVisible();
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('3');

	// Day 31: refused at the date, before anything is sent.
	await page.context().setOffline(true);
	await date(page).fill('2026-11-11');
	await record(page).click();
	await expect(page.getByRole('link', { name: TOO_OLD })).toBeVisible();
	await expect(date(page)).toHaveAccessibleDescription(TOO_OLD);
	await expect(page.getByTestId('queue-waiting')).toHaveCount(0);

	// Day 30, with no connection: kept on the device.
	await date(page).fill('2026-11-12');
	await record(page).click();
	await expect(page.getByTestId('queue-waiting')).toContainText('1 match waiting to send');

	// The connection is back after midnight UTC: too late.
	await page.clock.setFixedTime(new Date('2026-12-13T00:02:00Z'));
	await page.context().setOffline(false);
	const refused = page.getByTestId('queue-refused');
	await expect(refused).toContainText(
		"This match wasn't recorded in time. A match must be sent within 30 days of the day it was played."
	);
	await expect(refused).toContainText('If the date is wrong, fix it and record the match again.');
	await expect(refused.getByRole('button', { name: 'Delete' })).toBeVisible();

	await refused.getByRole('button', { name: 'Fix and record again' }).click();
	await expect(page).toHaveURL(/\/record/);
	await expect(date(page)).toHaveValue('2026-11-12');
	await expect(date(page)).toHaveAccessibleDescription(TOO_OLD);
	await expect(page.getByText('Fix 1 thing to record this match')).toBeVisible();

	await date(page).fill('2026-12-10');
	await record(page).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(refused).toHaveCount(0);
});
