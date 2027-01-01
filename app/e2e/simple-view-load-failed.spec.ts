import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { blockSimpleHome, signIn } from './helpers';

// When Simple Home's code fails twice with a connection, the page reloads, because some browsers
// remember a file that failed. A player who left Home meanwhile must not lose the page they are on
// (frontend#993). Made-up data only.

/** Press Try again on the Home that didn't load, and hold the answer until `fail()`. */
async function tryAgain(page: Page) {
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await blockSimpleHome(page);
	await page.goto('/');
	await expect(page.getByText("We can't load your Home right now.")).toBeVisible();
	const held = Promise.withResolvers<void>();
	const asked = Promise.withResolvers<void>();
	await page.context().route('**/_app/immutable/**/*.js', async (route) => {
		const code = await (await route.fetch()).text();
		if (!code.includes('Finish the match you started')) return route.fallback();
		asked.resolve();
		await held.promise;
		await route.abort();
	});
	await page.evaluate(() => (document.documentElement.dataset.samePage = 'yes'));
	await page.getByRole('button', { name: 'Try again', exact: true }).click();
	await asked.promise;
	return { fail: () => held.resolve() };
}

const samePage = (page: Page) => page.locator('html[data-same-page="yes"]');

test('a load that fails again after the player left Home leaves their page alone', async ({
	page
}) => {
	const { fail } = await tryAgain(page);
	await page.getByRole('button', { name: 'Use the standard view', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	const failed = page.waitForEvent('requestfailed');
	let reloads = 0;
	page.on('request', (request) => {
		if (request.isNavigationRequest()) reloads += 1;
	});
	fail();
	await failed;
	// A reload would start right after the failure. This is long enough to see its request.
	await page.waitForTimeout(1000);
	expect(reloads).toBe(0);
	await expect(samePage(page)).toHaveCount(1);
});

test('a load that fails again while Home is open reloads the page', async ({ page }) => {
	const { fail } = await tryAgain(page);
	await expect(samePage(page)).toHaveCount(1);
	fail();
	await expect(samePage(page)).toHaveCount(0);
});
