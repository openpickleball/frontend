import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com. Every player here is a
// made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const kit = byKey('kit');
const rosa = byKey('rosa');
const EXTRA_KITS = [
	{ code: buildCode('player', '2345678'), name: 'Kit Ashby' },
	{ code: buildCode('player', '3456789'), name: 'Kit Asher' }
];

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('finds a player by name, opens the profile, and Back keeps the search', async ({ page }) => {
	const tabBar = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
	const players = tabBar.getByRole('link', { name: 'Players', exact: true });
	await players.click();
	await expect(page).toHaveURL('/players');
	await expect(page).toHaveTitle('Players · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
	await expect(players).toHaveAttribute('aria-current', 'page');

	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill('ashd');
	const result = page.getByRole('main').getByRole('link', { name: kit.displayName });
	await expect(result).toHaveAttribute('href', `/players/${kit.code}`);
	await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('1 player found');

	await result.click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await expect(page.getByRole('heading', { level: 1, name: kit.displayName })).toBeVisible();
	await expect(players).toHaveAttribute('aria-current', 'page');

	await page.goBack();
	await expect(page).toHaveURL('/players');
	await expect(box).toHaveValue('ashd');
	await expect(result).toBeVisible();
});

test('finds a player by their whole OPEN code, and hints at part of one', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill(rosa.code.slice(0, 6));
	await expect(page.getByText('Enter the whole OPEN code, like P-XXXX-XXXX.')).toBeVisible();

	await box.fill(rosa.code.toLowerCase());
	await expect(
		page.getByRole('main').getByRole('link', { name: rosa.displayName })
	).toHaveAttribute('href', `/players/${rosa.code}`);
});

test('says when nobody matches the name', async ({ page }) => {
	await page.goto('/players');
	await page.getByRole('searchbox', { name: 'Name or OPEN code' }).fill('zzqx');
	await expect(
		page.getByText('No players found. Check the spelling, or search by OPEN code.')
	).toBeVisible();
});

test('fits a 320px phone with no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 740 });
	await page.goto('/players');
	await page.getByRole('searchbox', { name: 'Name or OPEN code' }).fill('mar');
	await expect(page.getByRole('main').getByRole('link').first()).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('works with the keyboard alone, through each result', async ({ page }) => {
	// Two more made-up players named Kit, so "kit" finds three. The mock keeps its state in
	// sessionStorage across a reload, so the test adds them there, once the page has stopped
	// asking the mock for anything (each answer saves the state again).
	await page.goto('/players');
	await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await page.evaluate((extra) => {
		const key = Object.keys(sessionStorage).find((k) => k.startsWith('open-mock-state'))!;
		const state = JSON.parse(sessionStorage.getItem(key)!);
		const base = state.players.find(
			(p: { displayName: string }) => p.displayName === 'Kit Ashdown'
		);
		for (const { code, name } of extra) {
			state.players.push({ ...base, code, displayName: name });
		}
		sessionStorage.setItem(key, JSON.stringify(state));
	}, EXTRA_KITS);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	// Tab from the top of the page until the field has focus.
	for (let i = 0; i < 20; i++) {
		await page.keyboard.press('Tab');
		if (await box.evaluate((el) => el === document.activeElement)) break;
	}
	await expect(box).toBeFocused();
	await page.keyboard.type('kit');
	const results = page.getByRole('main').getByRole('listitem').getByRole('link');
	await expect(results).toHaveCount(3);
	await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('3 players found');
	// Tab reaches each result in turn, whatever order the mock lists them in. Each link's
	// accessible name is the player's name alone: the avatar's initials stay out of it.
	const expected = ['Kit Ashby', kit.displayName, 'Kit Asher'];
	const reached: string[] = [];
	for (let i = 0; i < 3; i++) {
		await page.keyboard.press('Tab');
		await expect(results.nth(i)).toBeFocused();
		const text = (await results.nth(i).textContent()) ?? '';
		const name = expected.find((n) => text.includes(n));
		expect(name, text).toBeDefined();
		await expect(page.locator(':focus')).toHaveAccessibleName(name!);
		reached.push(name!);
	}
	expect([...reached].sort()).toEqual([...expected].sort());
	// Shift+Tab back to Kit Ashdown, found by name, and open him with Enter.
	const ashdown = results.filter({ hasText: kit.displayName });
	const index = reached.indexOf(kit.displayName);
	for (let i = 2; i > index; i--) await page.keyboard.press('Shift+Tab');
	await expect(ashdown).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(`/players/${kit.code}`);
});
