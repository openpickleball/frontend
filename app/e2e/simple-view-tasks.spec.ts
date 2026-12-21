import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { mainNav, signIn } from './helpers';

// Every merged Simple view task in one session (frontend#764), on the mock build, where Simple
// view is offered before the release: turn it on in Settings, see the ratings on Simple Home, check
// a score, find a player, get help, and go back to the standard view. Recording a match is left to
// its own issue (frontend#761), which adds that step here. Made-up fixture players only.

const oren = PLAYERS.find((p) => p.key === 'oren')!;
// The seed's held match, the oldest that needs the player. Its hold is lifted for this test, so
// Simple Home's "Check the score" opens a score to check. A held match opens the standard page,
// which the reflow spec checks.
const HELD = buildCode('match', 'H2ZA6TQN4CJ');
const h1 = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const simpleSwitch = (page: Page) => page.getByRole('switch', { name: 'Simple view' });

async function backToHome(page: Page) {
	await link(page, 'Back to Home').click();
	await expect(page).toHaveURL('/');
	await expect(h1(page, /^Hello/)).toBeFocused();
}

test('a player does every Simple view task, then goes back to the standard view', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.evaluate((code) => {
		window.__openMock!.edit((state) => {
			delete state.matches.find((match) => match.code === code)!.hold;
		});
	}, HELD);

	// Turn it on with the Settings switch.
	await page.goto('/settings');
	await simpleSwitch(page).click();
	await expect(page).toHaveURL('/simple-view');
	await expect(h1(page, 'Simple view is on')).toBeFocused();
	await expect(mainNav(page)).toHaveCount(0);

	// Simple Home: the ratings, and a score waiting to be checked.
	await backToHome(page);
	await expect(page.getByText('Your doubles rating', { exact: true })).toBeVisible();
	await expect(page.getByRole('img', { name: /^Reliability: / }).first()).toBeVisible();

	// Check a score: confirm it.
	await link(page, 'Check the score').click();
	await expect(page).toHaveURL(/\/matches\/M-/);
	await expect(h1(page, 'Is this score right?')).toBeFocused();
	await button(page, 'Yes, the score is right').click();
	await expect(h1(page, 'Thank you. The score is confirmed.')).toBeFocused();
	await backToHome(page);

	// Find a player by name and open their page.
	await link(page, 'Find a player').click();
	await expect(h1(page, 'Find a player')).toBeFocused();
	await page.getByRole('searchbox', { name: 'Name or OPEN code' }).fill('quill');
	await button(page, 'Search').click();
	await expect(page.getByRole('heading', { level: 2, name: '1 player found' })).toBeFocused();
	await page
		.getByRole('main')
		.getByRole('link', { name: new RegExp(`^${oren.displayName}`) })
		.click();
	await expect(page).toHaveURL(`/players/${oren.code}`);
	await expect(h1(page, oren.displayName)).toBeFocused();
	await expect(page.getByText('Doubles rating', { exact: true })).toBeVisible();
	await backToHome(page);

	// Get help.
	await link(page, 'Get help').click();
	await expect(page).toHaveURL('/help');
	await expect(h1(page, 'Get help')).toBeFocused();
	await expect(link(page, 'Write an email to OPEN')).toBeVisible();

	// Back to the standard view: Settings, with the switch off and focused.
	await button(page, 'Use the standard view').click();
	await expect(page).toHaveURL('/settings');
	await expect(simpleSwitch(page)).not.toBeChecked();
	await expect(simpleSwitch(page)).toBeFocused();
	await expect(page.getByRole('status').filter({ hasText: 'Simple view is off.' })).toBeVisible();
	await expect(mainNav(page)).toBeVisible();
});
