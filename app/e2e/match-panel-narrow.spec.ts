import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// A confirmed match on hold that Tamsin's team has not vouched for.
const HELD = buildCode('match', 'H2ZA6TQN4CJ');

test('keeps the vouch button inside the status panel at 320px', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.setViewportSize({ width: 320, height: 740 });
	await page.goto(`/matches/${HELD}`);
	const button = page.getByRole('button', { name: 'This match really happened' });
	await expect(button).toBeVisible();
	const box = (await button.boundingBox())!;
	const panel = (await page.getByTestId('status-panel').boundingBox())!;
	expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
});
