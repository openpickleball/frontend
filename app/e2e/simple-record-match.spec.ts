import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// Recording a match in Simple view (frontend#761), signed in as player@example.com (Tamsin Vale).
// The e2e build has the API mocks on, so Simple view is offered before the release. Every test
// gets a new browser context, so the mock backend starts from its seed data each time.

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slot = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const game = (page: Page, n: number) => page.getByRole('group', { name: `Game ${n}`, exact: true });

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

async function openRecord(page: Page) {
	await page.goto('/record');
	await expect(h1(page, 'Record a match')).toBeVisible();
}

/** Pick a recent player in a slot. */
async function pickRecent(page: Page, place: string, name: string) {
	await slot(page, place).getByRole('button', { name, exact: true }).click();
	await expect(slot(page, place).getByRole('button', { name: 'Change this player' })).toBeFocused();
}

/** A standard doubles match with recent players: 11-7 and 11-9. */
async function fillDoubles(page: Page) {
	await pickRecent(page, 'Your partner', 'Oren Quill');
	await pickRecent(page, 'Other team, first player', 'Kit Ashdown');
	await pickRecent(page, 'Other team, second player', 'Bea Marlowe');
	// "+ 1 point" and typing both work.
	await game(page, 1).getByRole('textbox', { name: 'Your team' }).fill('10');
	await button(page, '+ 1 point, your team, game 1').click();
	await game(page, 1).getByRole('textbox', { name: 'Other team' }).fill('7');
	await game(page, 2).getByRole('textbox', { name: 'Your team' }).fill('11');
	await game(page, 2).getByRole('textbox', { name: 'Other team' }).fill('9');
}

test('records a standard doubles match without opening Other rules', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await openRecord(page);
	await expect(page.getByTestId('record-rules')).toHaveText(
		'Doubles, games to 11, side-out scoring, win by 2.'
	);
	await expectNoAxeViolations(page);
	await fillDoubles(page);
	await button(page, 'Check the match').click();

	await expect(h1(page, 'Send this match?')).toBeVisible();
	await expect(page.getByText('Your team: You and Oren Quill')).toBeVisible();
	await expect(page.getByText('Game 1: your team 11, other team 7')).toBeVisible();
	await expect(page.getByText('Your team won, 2 games to 0.')).toBeVisible();
	await expectNoSidewaysScroll(page, { against: 'viewport' });
	await expectNoAxeViolations(page);

	await button(page, 'Yes, send the match').click();
	await expect(h1(page, 'Match sent')).toBeVisible();
	await expect(page.getByText('The other team will be asked to check the score.')).toBeVisible();
	await expectNoAxeViolations(page);
	await page.getByRole('link', { name: 'See the match' }).click();
	await expect(page).toHaveURL(/\/matches\/M-/);
});

test('records a singles match with other rules and a player found by name', async ({ page }) => {
	await openRecord(page);
	await button(page, 'Other rules').click();
	await expect(h1(page, 'Other rules')).toBeVisible();
	await page.getByRole('radio', { name: 'Singles', exact: true }).check();
	await page.getByRole('radio', { name: 'Games to 15', exact: true }).check();
	await expectNoAxeViolations(page);
	await button(page, 'Done').click();
	await expect(page.getByTestId('record-rules')).toHaveText(
		'Singles, games to 15, side-out scoring, win by 2.'
	);

	await slot(page, 'The other player').getByRole('button', { name: 'Someone else' }).click();
	await expect(h1(page, 'Choose the other player')).toBeFocused();
	await page.getByRole('textbox', { name: 'Name or OPEN code' }).fill('ashd');
	await page.getByRole('button', { name: /^Kit Ashdown/ }).click();
	await expect(
		slot(page, 'The other player').getByRole('button', { name: 'Change this player' })
	).toBeFocused();

	await game(page, 1).getByRole('textbox', { name: 'You', exact: true }).fill('15');
	await game(page, 1).getByRole('textbox', { name: 'The other player' }).fill('10');
	await button(page, 'Check the match').click();
	await expect(h1(page, 'Send this match?')).toBeVisible();
	await expect(page.getByText('You against Kit Ashdown')).toBeVisible();
	await button(page, 'Yes, send the match').click();
	await expect(h1(page, 'Match sent')).toBeVisible();
	await expect(page.getByText('The other player will be asked to check the score.')).toBeVisible();
});

test('keeps a match on the device with no connection', async ({ page }) => {
	await openRecord(page);
	await fillDoubles(page);
	await button(page, 'Check the match').click();
	await expect(h1(page, 'Send this match?')).toBeVisible();
	await page.context().setOffline(true);
	await button(page, 'Yes, send the match').click();
	await expect(h1(page, 'Match saved on this device')).toBeVisible();
	await expect(page.getByText(/There is no connection right now/)).toBeVisible();
	await expect(page.getByText('Match sent', { exact: true })).toHaveCount(0);
	await page.context().setOffline(false);
});

test('keeps an unfinished match after leaving, and Home says to finish it', async ({ page }) => {
	await openRecord(page);
	await pickRecent(page, 'Your partner', 'Oren Quill');
	await game(page, 1).getByRole('textbox', { name: 'Your team' }).fill('8');
	await page.getByRole('link', { name: 'Back to Home' }).click();
	const finish = page.getByRole('link', { name: 'Finish the match you started' });
	await expect(finish).toBeVisible();
	await finish.click();
	await expect(h1(page, 'Record a match')).toBeVisible();
	await expect(slot(page, 'Your partner').getByText('Oren Quill', { exact: true })).toBeVisible();
	await expect(game(page, 1).getByRole('textbox', { name: 'Your team' })).toHaveValue('8');
});

/**
 * No sideways scroll, WCAG 2.1 AA, and 7:1 text contrast (axe's `color-contrast-enhanced`), the
 * checks frontend#764 asked of the record page in the Simple layout.
 */
async function expectReadable(page: Page) {
	await expectNoSidewaysScroll(page);
	await expectNoAxeViolations(page);
	const { violations } = await new AxeBuilder({ page })
		.withRules(['color-contrast-enhanced'])
		.analyze();
	expect(violations.flatMap((one) => one.nodes.map((node) => node.target.join(' ')))).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390, 1280]) {
		test(`every step reads at ${width}px with 200% text (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height: 800 });
			await openRecord(page);
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expectReadable(page);

			await button(page, 'Other rules').click();
			await expect(h1(page, 'Other rules')).toBeVisible();
			await expectReadable(page);
			await button(page, 'Done').click();

			await slot(page, 'Your partner').getByRole('button', { name: 'Someone else' }).click();
			await expect(h1(page, 'Choose your partner')).toBeVisible();
			await page.getByRole('textbox', { name: 'Name or OPEN code' }).fill('ore');
			const oren = page.getByRole('button', { name: /^Oren Quill/ });
			await expect(oren).toBeVisible();
			await expectReadable(page);
			await oren.click();
			await expect(h1(page, 'Record a match')).toBeVisible();

			const sendTheSameMatch = async () => {
				await pickRecent(page, 'Other team, first player', 'Kit Ashdown');
				await pickRecent(page, 'Other team, second player', 'Bea Marlowe');
				await game(page, 1).getByRole('textbox', { name: 'Your team' }).fill('11');
				await game(page, 1).getByRole('textbox', { name: 'Other team' }).fill('5');
				await button(page, 'Check the match').click();
				await expect(h1(page, 'Send this match?')).toBeVisible();
			};
			await sendTheSameMatch();
			await expectReadable(page);
			await button(page, 'Yes, send the match').click();
			await expect(h1(page, 'Match sent')).toBeVisible();
			await expectReadable(page);

			// Back from the ending is a new, blank form. The same teams again get the question.
			await page.goBack();
			await expect(h1(page, 'Record a match')).toBeVisible();
			await pickRecent(page, 'Your partner', 'Oren Quill');
			await sendTheSameMatch();
			await button(page, 'Yes, send the match').click();
			await expect(h1(page, 'Did you play these teams again?')).toBeVisible();
			await expectReadable(page);

			await page.context().setOffline(true);
			await button(page, 'Yes, we played again').click();
			await expect(h1(page, 'Match saved on this device')).toBeVisible();
			await expectReadable(page);
			await page.context().setOffline(false);
		});
	}
}
