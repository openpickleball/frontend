import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// frontend#428 and #431. Runs against PUBLIC_API_MOCK=all, signed in as player@example.com
// (Tamsin Vale). Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const kit = byKey('kit');

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('from Players, the back link says Players and keeps the search', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill('ashd');
	await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await page.getByRole('main').getByRole('link', { name: 'Players', exact: true }).click();
	await expect(page).toHaveURL('/players?q=ashd');
	await expect(box).toHaveValue('ashd');
});

test('from a shared link, the back link says Players', async ({ page }) => {
	await page.goto(`/players/${kit.code}`);
	const back = page.getByRole('main').getByRole('link', { name: 'Players', exact: true });
	await expect(back).toHaveAttribute('href', '/players');
	await back.click();
	await expect(page).toHaveURL('/players');
});
