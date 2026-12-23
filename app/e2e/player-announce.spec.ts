import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

// frontend#869: a screen reader hears the name of the player whose page opens, once. It hears
// SvelteKit's announcer and the page's own polite line, so both are logged. Every player here is a
// made-up fixture player.

const kit = PLAYERS.find((p) => p.key === 'kit')!;
const title = (name: string) => `${name} · OPEN Pickleball`;

declare global {
	interface Window {
		__said: string[];
	}
}

/** Every text either region gets, in order. */
function log(page: Page) {
	return page.addInitScript(() => {
		window.__said = [];
		const last = new Map<Element, string>();
		new MutationObserver(() => {
			for (const region of document.querySelectorAll(
				'#svelte-announcer, [data-testid="name-announcer"]'
			)) {
				const text = region.textContent?.trim() ?? '';
				if (text && last.get(region) !== text) window.__said.push(text);
				last.set(region, text);
			}
		}).observe(document, { subtree: true, childList: true, characterData: true });
	});
}

const said = (page: Page) => page.evaluate(() => window.__said);
const clear = (page: Page) => page.evaluate(() => void (window.__said = []));

/** The page is in, and nothing more is on its way. */
async function opened(page: Page, name: string) {
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	await page.waitForLoadState('networkidle');
}

test.beforeEach(async ({ page }) => {
	await log(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('opening a player from the rankings says their name once', async ({ page }) => {
	await openFromNav(page, 'Players');
	const row = page
		.getByRole('main')
		.getByRole('listitem')
		.getByRole('link')
		.filter({ hasNotText: 'Tamsin' })
		.first();
	const name = (await row.locator('[data-slot="item-title"]').innerText()).trim();

	await clear(page);
	await row.click();
	await opened(page, name);
	expect(await said(page)).toEqual([title(name)]);
});

test('opening a player from a search says their name once', async ({ page }) => {
	await openFromNav(page, 'Players');
	await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill('ashd');
	const result = page.getByRole('main').getByRole('link', { name: kit.displayName });
	await expect(result).toBeVisible();

	await clear(page);
	await result.click();
	await opened(page, kit.displayName);
	expect(await said(page)).toEqual([title(kit.displayName)]);
});

test('a direct link says the name once, when the page has loaded', async ({ page }) => {
	await page.goto(`/players/${kit.code}`);
	await opened(page, kit.displayName);
	expect(await said(page)).toEqual([title(kit.displayName)]);
});

test('a search in Simple view names the player and puts focus on the name', async ({ page }) => {
	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.goto('/players?q=ashd');
	const result = page
		.getByRole('main')
		.getByRole('link', { name: new RegExp(`^${kit.displayName}`) });
	await expect(result).toBeVisible();

	await clear(page);
	await result.click();
	await opened(page, kit.displayName);
	await expect(page.getByRole('heading', { level: 1, name: kit.displayName })).toBeFocused();
	expect(await said(page)).toEqual([title(kit.displayName)]);
});
