import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// A refusal on Check your chance (frontend#804): focus stays on the button, so the page has to
// bring the whole message above the phone's tab bar.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

test('the whole message shows above the tab bar', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}/insights/chance?format=singles`);
	const box = page.getByLabel('Your opponent: name or OPEN code');
	await box.fill(buildCode('player', 'QQQQQQQ'));
	await box.press('Enter');
	await expect(page.getByText("We couldn't find a player with this code.").first()).toBeVisible();
	// By keyboard: a click by the test would scroll the button into view first.
	await page.getByRole('button', { name: 'Check your chance' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('alert')).toBeVisible();
	const tabBar = page.getByRole('navigation', { name: 'Main' });
	await expect
		.poll(async () => {
			const alert = (await page.getByRole('alert').boundingBox())!;
			const bar = (await tabBar.boundingBox())!;
			return alert.y + alert.height - bar.y;
		})
		.toBeLessThanOrEqual(0);
});
