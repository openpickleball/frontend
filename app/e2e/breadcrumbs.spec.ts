import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// frontend#428 and #431. Runs against PUBLIC_API_MOCK=all, signed in as player@example.com
// (Tamsin Vale). Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const kit = byKey('kit');
const tamsin = byKey('tamsin');

const trail = (page: Page) => page.getByRole('navigation', { name: 'Breadcrumb' });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('from Players, the breadcrumb starts at Players and goes to /players', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN code' });
	await box.fill('ashd');
	await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await trail(page).getByRole('link', { name: 'Players', exact: true }).click();
	await expect(page).toHaveURL('/players');
	// The browser's back button is what brings the search back.
	await page.goBack();
	await page.goBack();
	await expect(page).toHaveURL('/players?q=ashd');
	await expect(box).toHaveValue('ashd');
});

test('from a shared link, the breadcrumb starts at Players', async ({ page }) => {
	await page.goto(`/players/${kit.code}`);
	const back = trail(page).getByRole('link', { name: 'Players', exact: true });
	await expect(back).toHaveAttribute('href', '/players');
	await back.click();
	await expect(page).toHaveURL('/players');
});

// frontend#526 and #618. Every trail is built from the fixed parent tree, so following the step
// before the current page up and up can't loop. The walk ends at a page with no trail: a tab.

/** The trail's steps as text, the last one being the page. */
async function steps(page: Page): Promise<string[]> {
	await trail(page).waitFor();
	return (await trail(page).getByRole('listitem').allInnerTexts())
		.map((text) => text.trim())
		.filter(Boolean);
}

/** Follow the trail's parent (the link before the current page) until the page has no trail. */
async function walkUp(page: Page): Promise<string[]> {
	const seen: string[] = [];
	for (let step = 0; step < 8; step++) {
		const path = new URL(page.url()).pathname;
		expect(seen, `${path} came up twice`).not.toContain(path);
		seen.push(path);
		// A page without a trail is where the walk ends. Give a slow page time to show it.
		await trail(page)
			.waitFor({ timeout: 2000 })
			.catch(() => {});
		if ((await trail(page).count()) === 0) return seen;
		const links = trail(page).getByRole('link');
		const parent = links.nth((await links.count()) - 1);
		await parent.click();
		await expect(page).not.toHaveURL(new RegExp(`${path}$`));
	}
	throw new Error(`Breadcrumbs did not end: ${seen.join(' > ')}`);
}

test.describe('breadcrumbs go up the fixed parent tree', () => {
	test('your Insights, Rating history and Partners start at Home', async ({ page }) => {
		const mine = `/players/${tamsin.code}/insights`;
		await page.goto(mine);
		expect(await steps(page)).toEqual(['Home', 'Insights']);
		for (const [sub, name] of [
			['/history', 'Rating history'],
			['/partners', 'Partners']
		]) {
			await page.goto(`${mine}${sub}`);
			expect(await steps(page)).toEqual(['Home', 'Insights', name]);
			expect(await walkUp(page)).toEqual([`${mine}${sub}`, mine, '/']);
		}
	});

	test("another player's pages show the whole trail and walk up to Players", async ({ page }) => {
		const profile = `/players/${kit.code}`;
		await page.goto(profile);
		expect(await steps(page)).toEqual(['Players', kit.displayName]);
		await page.goto(`${profile}/insights/history`);
		expect(await steps(page)).toEqual(['Players', kit.displayName, 'Insights', 'Rating history']);
		expect(await walkUp(page)).toEqual([
			`${profile}/insights/history`,
			`${profile}/insights`,
			profile,
			'/players'
		]);
		await page.goto(`${profile}/insights/partners`);
		expect(await steps(page)).toEqual(['Players', kit.displayName, 'Insights', 'Partners']);
	});

	test("Compare goes to the player's profile, then Players", async ({ page }) => {
		const profile = `/players/${kit.code}`;
		await page.goto(`${profile}/compare`);
		expect(await steps(page)).toEqual(['Players', kit.displayName, 'Compare']);
		expect(await walkUp(page)).toEqual([`${profile}/compare`, profile, '/players']);
	});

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

	test('a match goes up to Matches, then Home, and its last step is the tab title', async ({
		page
	}) => {
		await page.goto('/matches');
		await expect(trail(page).getByRole('link', { name: 'Home' })).toBeVisible();
		await page.getByTestId('match-row').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		const match = new URL(page.url()).pathname;
		const all = await steps(page);
		expect(all.slice(0, 2)).toEqual(['Home', 'Matches']);
		await expect(page).toHaveTitle(`${all[2]} · OPEN Pickleball`);
		expect(await walkUp(page)).toEqual([match, '/matches', '/']);
	});

	test('Settings pages go to Settings', async ({ page }) => {
		const titles: Record<string, string> = {
			'/profile/details': 'Profile details',
			'/profile/security': 'Password and security',
			'/profile/privacy': 'Profile visibility'
		};
		for (const [path, title] of Object.entries(titles)) {
			await page.goto(path);
			expect(await steps(page)).toEqual(['Settings', title]);
			expect(await walkUp(page)).toEqual([path, '/settings']);
		}
	});

	test('a long trail stays whole and inside a 320px phone', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await page.goto(`/players/${kit.code}/insights/history`);
		expect(await steps(page)).toHaveLength(4);
		const box = await trail(page).boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(320);
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
		);
		expect(scroll).toBe(true);
	});
});
