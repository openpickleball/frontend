import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// frontend#428 and #431. Runs against PUBLIC_API_MOCK=all, signed in as player@example.com
// (Tamsin Vale). Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const kit = byKey('kit');
const tamsin = byKey('tamsin');

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('from Players, the back link says Players and goes to /players', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill('ashd');
	await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await page.getByRole('main').getByRole('link', { name: 'Players', exact: true }).click();
	await expect(page).toHaveURL('/players');
	// The browser's back button is what brings the search back.
	await page.goBack();
	await page.goBack();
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

// frontend#526. Every back link goes to one fixed parent page, so following them can't loop.
// The walk ends at a page with no back link: Home, or a tab such as Players or Settings.

const BACK = '#main a:has(svg.lucide-arrow-left)';

/** Follow the back link until the page has none. Fails when a page comes up twice. */
async function walkUp(page: Page): Promise<string[]> {
	const seen: string[] = [];
	for (let step = 0; step < 8; step++) {
		const path = new URL(page.url()).pathname;
		expect(seen, `${path} came up twice`).not.toContain(path);
		seen.push(path);
		const back = page.locator(BACK).first();
		// A page without a back link is where the walk ends. Give a slow page time to show it.
		await back.waitFor({ timeout: 2000 }).catch(() => {});
		if ((await back.count()) === 0) return seen;
		await back.click();
		await expect(page).not.toHaveURL(new RegExp(`${path}$`));
	}
	throw new Error(`Back links did not end: ${seen.join(' > ')}`);
}

test.describe('back links go up to a fixed parent', () => {
	test('a player opened from a match, then Insights, does not loop', async ({ page }) => {
		await page.goto('/matches');
		await page.getByTestId('match-row').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		// Any player but you, since your own Insights page goes to Home.
		await page
			.locator('#main')
			.getByRole('table')
			.locator(`a:not([href="/players/${tamsin.code}"])`)
			.first()
			.click();
		await expect(page).toHaveURL(/\/players\/P-/);
		await page.getByRole('link', { name: 'Insights' }).click();
		await expect(page).toHaveURL(/\/insights$/);
		const path = new URL(page.url()).pathname;
		const profile = path.replace(/\/insights$/, '');
		expect(await walkUp(page)).toEqual([path, profile, '/players']);
	});

	test('Rating history and Partners go to Insights, then up to Home', async ({ page }) => {
		const mine = `/players/${tamsin.code}/insights`;
		for (const sub of ['/history', '/partners']) {
			await page.goto(`${mine}${sub}`);
			expect(await walkUp(page)).toEqual([`${mine}${sub}`, mine, '/']);
		}
	});

	test("another player's Rating history goes to Insights, the profile and Players", async ({
		page
	}) => {
		const profile = `/players/${kit.code}`;
		await page.goto(`${profile}/insights/history`);
		expect(await walkUp(page)).toEqual([
			`${profile}/insights/history`,
			`${profile}/insights`,
			profile,
			'/players'
		]);
	});

	test("Compare goes to the player's profile, then Players", async ({ page }) => {
		const profile = `/players/${kit.code}`;
		await page.goto(`${profile}/compare`);
		expect(await walkUp(page)).toEqual([`${profile}/compare`, profile, '/players']);
	});

	test('a match goes up to Matches, then Home', async ({ page }) => {
		await page.goto('/matches');
		await page.getByTestId('match-row').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		const match = new URL(page.url()).pathname;
		expect(await walkUp(page)).toEqual([match, '/matches', '/']);
	});

	test('Settings pages go to Settings', async ({ page }) => {
		for (const path of ['/profile/details', '/profile/security', '/profile/privacy']) {
			await page.goto(path);
			expect(await walkUp(page)).toEqual([path, '/settings']);
		}
	});
});
