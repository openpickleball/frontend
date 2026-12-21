import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, signIn } from './helpers';

// Checking a score in Simple view (frontend#760), signed in as player@example.com (Tamsin Vale).
// The e2e build has the API mocks on, so Simple view is offered before the release. Every test
// gets a new browser context, so the mock backend starts from its seed data each time.

// Seed matches the other side confirmed, waiting on Tamsin: a doubles one and a singles one.
const DOUBLES = buildCode('match', '7QK2H9WD3NF');
const SINGLES = buildCode('match', '3FTB8ZRMK6P');
// A held match she still has to vouch for.
const HELD = buildCode('match', 'H2ZA6TQN4CJ');

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('confirms a score and offers the next match that needs her', async ({ page }) => {
	await page.goto(`/matches/${DOUBLES}`);
	await expect(h1(page, 'Is this score right?')).toBeFocused();
	await expect(page.getByText('Game 1: your team 11, other team 7')).toBeVisible();
	await expect(page.getByText('Your team won, 2 games to 1.')).toBeVisible();
	await expectNoAxeViolations(page);

	await button(page, 'Yes, the score is right').click();
	await expect(h1(page, 'Thank you. The score is confirmed.')).toBeFocused();
	await expect(
		page.getByRole('link', { name: 'Go to the next match that needs you' })
	).toBeVisible();
	await expectNoAxeViolations(page);
});

test('corrects a score with the point buttons and by typing', async ({ page }) => {
	await page.goto(`/matches/${SINGLES}`);
	await button(page, 'No, something is wrong').click();
	await expect(h1(page, 'What is wrong?')).toBeVisible();
	await button(page, 'The score is wrong').click();
	await expect(h1(page, 'What was the right score?')).toBeVisible();

	// Game 3 was 12-10. Make it 11-9.
	await button(page, '− 1 point, you, game 3').click();
	const theirs = page
		.getByRole('group', { name: 'Game 3' })
		.getByRole('textbox', { name: 'The other player' });
	await theirs.fill('9');
	await button(page, 'Check the new score').click();
	await expect(h1(page, 'Send the right score?')).toBeVisible();
	await expect(page.getByText('Game 3: you 11, the other player 9')).toBeVisible();
	await expectNoAxeViolations(page);

	await button(page, 'Yes, send the right score').click();
	await expect(h1(page, 'Right score sent')).toBeVisible();
	await expect(page).not.toHaveURL(new RegExp(SINGLES));
	await expect(page.getByText('The other player will be asked to check it.')).toBeVisible();
});

test('the score fields fit a 320px phone at 200% text', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto(`/matches/${SINGLES}`);
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	await button(page, 'No, something is wrong').click();
	await button(page, 'The score is wrong').click();
	await expect(h1(page, 'What was the right score?')).toBeVisible();
	const sideways = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(sideways).toBe(0);
});

test('each step opens at its title, not where the last one was scrolled', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto(`/matches/${DOUBLES}`);
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	const no = button(page, 'No, something is wrong');
	await no.scrollIntoViewIfNeeded();
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
	await no.click();
	await expect(h1(page, 'What is wrong?')).toBeFocused();
	await expect(h1(page, 'What is wrong?')).toBeInViewport();
	await button(page, 'The match did not happen, or the players are wrong').click();
	await expect(h1(page, 'Say this match is wrong?')).toBeInViewport();
});

test('says a match is wrong, with the back button and a reload on the way', async ({ page }) => {
	await page.goto(`/matches/${DOUBLES}`);
	await button(page, 'No, something is wrong').click();
	await expect(h1(page, 'What is wrong?')).toBeVisible();
	// The phone's back button goes back one step, and forward again.
	await page.goBack();
	await expect(h1(page, 'Is this score right?')).toBeVisible();
	await page.goForward();
	await expect(h1(page, 'What is wrong?')).toBeVisible();

	await button(page, 'The match did not happen, or the players are wrong').click();
	await expect(h1(page, 'Say this match is wrong?')).toBeVisible();
	// A reload starts the check again.
	await page.reload();
	await expect(h1(page, 'Is this score right?')).toBeVisible();

	await button(page, 'No, something is wrong').click();
	await button(page, 'The match did not happen, or the players are wrong').click();
	await button(page, 'Yes, say the match is wrong').click();
	await expect(h1(page, 'You said this match is wrong')).toBeVisible();
	await expect(page.getByText(/The match is now marked as disputed/)).toBeVisible();
	// The ending replaced the step it was pressed on: back shows where the match stands.
	await page.goBack();
	await expect(h1(page, 'Say this match is wrong?')).toHaveCount(0);
	await expect(button(page, 'Yes, say the match is wrong')).toHaveCount(0);
});

test('opens the standard page for a held match', async ({ page }) => {
	await page.goto(`/matches/${HELD}`);
	await expect(page.locator('#match-title')).toBeVisible();
	await expect(h1(page, 'Is this score right?')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Back to Home', exact: true })).toBeVisible();
});
