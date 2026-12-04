import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// frontend#428 and #431. Runs against PUBLIC_API_MOCK=all, signed in as player@example.com
// (Tamsin Vale). Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const kit = byKey('kit');

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('from Profile, the back link says Profile and goes back in history', async ({ page }) => {
	await page.goto('/profile');
	await page.getByRole('link', { name: /View your profile/ }).click();
	await expect(page).toHaveURL(`/players/${tamsin.code}`);
	const back = page.getByRole('main').getByRole('link', { name: 'Profile', exact: true });
	await expect(back).toHaveAttribute('href', '/profile');
	await back.click();
	await expect(page).toHaveURL('/profile');
	// It went back in history, so the page before Profile is not Profile twice.
	await page.goForward();
	await expect(page).toHaveURL(`/players/${tamsin.code}`);
});

test('from Players, the back link says Players and keeps the search', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill('ashd');
	await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await page.getByRole('main').getByRole('link', { name: 'Players', exact: true }).click();
	await expect(page).toHaveURL('/players');
	await expect(box).toHaveValue('ashd');
});

test('from a shared link, the back link says Players', async ({ page }) => {
	await page.goto(`/players/${kit.code}`);
	const back = page.getByRole('main').getByRole('link', { name: 'Players', exact: true });
	await expect(back).toHaveAttribute('href', '/players');
	await back.click();
	await expect(page).toHaveURL('/players');
});

test('after a reload, the back link keeps where the player came from', async ({ page }) => {
	await page.goto('/profile');
	await page.getByRole('link', { name: /View your profile/ }).click();
	await expect(page).toHaveURL(`/players/${tamsin.code}`);
	await page.reload();
	await expect(
		page.getByRole('main').getByRole('link', { name: 'Profile', exact: true })
	).toBeVisible();
});

test('says what you see on your own page, and not on another player', async ({ page }) => {
	await page.goto('/profile');
	await expect(page.getByText('Your profile page, as you see it')).toBeVisible();
	await page.getByRole('link', { name: /View your profile/ }).click();
	const note = page.getByTestId('own-profile-note');
	await expect(note).toContainText(
		'You see everything here. Others see what your privacy settings allow.'
	);
	await expect(note.getByRole('link', { name: 'Privacy settings' })).toHaveAttribute(
		'href',
		'/profile/privacy'
	);
	await page.goto(`/players/${kit.code}`);
	await expect(page.getByRole('heading', { level: 1, name: kit.displayName })).toBeVisible();
	await expect(page.getByTestId('own-profile-note')).toHaveCount(0);
});
