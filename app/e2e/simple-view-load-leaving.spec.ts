import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { blockSimpleHome, signIn } from './helpers';

// Try again on a Simple Home that didn't load reloads the page when it fails again. While the next
// page is still loading, that reload would put the player back on Home (frontend#993). Made-up data
// only.

test('a load that fails again while the next page opens does not bring the player back', async ({
	page
}) => {
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('chosen')) localStorage.setItem('simple-view', 'on');
		sessionStorage.setItem('chosen', 'yes');
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await blockSimpleHome(page);
	await page.goto('/');
	const again = page.getByRole('button', { name: 'Try again', exact: true });
	await expect(again).toBeVisible();

	// Hold the retry, and the code of the page that the player goes to.
	const retry = { asked: Promise.withResolvers<void>(), held: Promise.withResolvers<void>() };
	const next = { asked: Promise.withResolvers<void>(), held: Promise.withResolvers<void>() };
	await page.context().route('**/_app/immutable/**/*.js', async (route) => {
		const answer = await route.fetch();
		const code = await answer.text();
		if (code.includes('Finish the match you started')) {
			retry.asked.resolve();
			await retry.held.promise;
			await route.abort();
			return;
		}
		next.asked.resolve();
		await next.held.promise;
		await route.fulfill({ response: answer, body: code });
	});
	await page.evaluate(() => Object.assign(window, { samePage: true }));
	await again.click();
	await retry.asked.promise;
	await page.getByRole('button', { name: 'Use the standard view', exact: true }).click();
	await next.asked.promise;

	const failed = page.waitForEvent('requestfailed');
	retry.held.resolve();
	await failed;
	// No longer busy: the retry is over, and with it any reload it asked for.
	await expect(again).toHaveAttribute('aria-busy', 'false');
	next.held.resolve();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByText('Simple view is off', { exact: false }).first()).toBeVisible();
	expect(new URL(page.url()).pathname).toBe('/settings');
	expect(await page.evaluate(() => 'samePage' in window)).toBe(true);
});
