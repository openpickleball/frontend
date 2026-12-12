import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// A refused score that a cap or a win by 1 could explain points to both (frontend#571), against
// PUBLIC_API_MOCK=all. Made-up players.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const HINT = 'Played to a score cap, or win by 1? Set it in Scoring.';

test('a 15-14 score with no cap leads to the cap, by keyboard, at 320px', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await page.getByRole('radio', { name: 'Singles' }).click();
	const opponent = page.getByLabel('Your opponent: name or OPEN code');
	await opponent.fill(codeOf('kit'));
	await opponent.blur();
	await page.getByLabel("Game 1, your team's points").fill('15');
	await page.getByLabel("Game 1, opponents' points").fill('14');
	await page.getByRole('button', { name: 'Record and confirm score' }).click();

	await expect(page.getByRole('alert').filter({ hasText: 'Fix 1 thing' })).toBeFocused();
	const hint = page.getByRole('link', { name: HINT, exact: true });
	await expect(hint).toBeVisible();
	for (const scheme of ['dark', 'light'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		// Colors fade from one theme to the other, and axe would measure a half-blended color.
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}

	// The game's error first, then this line.
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(hint).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('summary')).toBeFocused();
	await expect(page.locator('summary')).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(page.getByLabel('Score cap (optional)')).toBeFocused();
	await page.keyboard.type('15');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
	await expect(page.getByRole('region', { name: 'Details' })).toContainText('Score cap');
});
