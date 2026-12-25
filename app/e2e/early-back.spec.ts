import type { Page } from '@playwright/test';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// Back or Forward pressed while a reloaded page still starts (frontend#960). SvelteKit listens for
// them only once its first navigation is done, so the app keeps an early one and replays it. The
// session read is held to keep that navigation open. Runs against PUBLIC_API_MOCK=all.

type Held = { sessionHeld?: boolean; letSessionGo?: () => void };

const rankings = (page: Page) =>
	page.getByRole('list', { name: 'Doubles rankings · Everywhere' }).getByRole('listitem');

/** From now on, a page's first session read waits until `letGo`. */
async function holdSession(page: Page) {
	await page.addInitScript(() => {
		const held = window as Held;
		const go = new Promise<void>((resolve) => (held.letSessionGo = resolve));
		const send = window.fetch;
		window.fetch = async (...args) => {
			const url = args[0] instanceof Request ? args[0].url : String(args[0]);
			if (url.includes('/auth/session')) {
				held.sessionHeld = true;
				await go;
			}
			return send(...args);
		};
	});
}

/** Reloads, and comes back while the page still starts. */
async function reloadAndHold(page: Page) {
	await page.reload();
	await page.waitForFunction(() => (window as Held).sessionHeld);
}

const letGo = (page: Page) => page.evaluate(() => (window as Held).letSessionGo!());

/** Players, then the first player's page. Gives that page's path and the player's name. */
async function openPlayer(page: Page) {
	await page.goto('/players');
	await expect(rankings(page)).toHaveCount(25);
	await rankings(page).first().click();
	await expect(page).toHaveURL(/\/players\/P-/);
	const title = page.locator('h1#player-title');
	await expect(title).not.toHaveText('Player');
	const name = await title.textContent();
	return { path: new URL(page.url()).pathname, name: name!.trim() };
}

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('Back while a reloaded page starts opens the page before, and Forward comes back', async ({
	page
}) => {
	const player = await openPlayer(page);
	await holdSession(page);
	await reloadAndHold(page);

	await page.goBack({ waitUntil: 'commit' });
	await letGo(page);

	await expect(rankings(page)).toHaveCount(25);
	await expect(page).toHaveURL(/\/players$/);

	await page.goForward();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(player.name);
	await expect(page).toHaveURL(player.path);
});

test('Forward while a reloaded page starts opens the page after, and Back comes back', async ({
	page
}) => {
	const player = await openPlayer(page);
	await page.goBack();
	await expect(rankings(page)).toHaveCount(25);
	await holdSession(page);
	await reloadAndHold(page);

	await page.goForward({ waitUntil: 'commit' });
	await letGo(page);

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(player.name);
	await expect(page).toHaveURL(player.path);

	await page.goBack();
	await expect(rankings(page)).toHaveCount(25);
	await expect(page).toHaveURL(/\/players$/);
});
