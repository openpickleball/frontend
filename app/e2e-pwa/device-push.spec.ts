import type { BrowserContext } from '@playwright/test';
import { expect, test } from '../e2e/fixtures';

// The Notifications section on Settings with the app's own worker (frontend#889). The mock builds
// can't check this, because MSW owns the worker there. There is no backend, so this spec answers the
// calls the section needs and refuses the rest. Made-up data only.

/** A signed-in account whose backend sends push. The other reads fail, and Settings still opens. */
async function signedIn(context: BrowserContext) {
	await context.route(/\/(api|_allauth)\//, (route) => {
		const { pathname } = new URL(route.request().url());
		if (pathname === '/_allauth/browser/v1/auth/session')
			return route.fulfill({
				json: {
					status: 200,
					data: { user: { email: 'made-up@example.com', has_usable_password: true }, methods: [] },
					meta: { is_authenticated: true }
				}
			});
		if (pathname === '/api/v1/push/config')
			return route.fulfill({ json: { enabled: true, public_key: 'made-up-key' } });
		return route.fulfill({
			status: 500,
			json: { code: 'server_error', message: 'Something went wrong.', errors: [] }
		});
	});
}

test('Notifications shows on a first visit once a slow worker is ready', async ({
	page,
	context
}) => {
	await signedIn(context);
	// Hold the worker's script until the page has shown Settings without it. The browser has the
	// registration as soon as the app asks for it, before the script arrives, so the app waits for it.
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await context.route('**/service-worker.js', async (route) => {
		await held;
		await route.continue();
	});

	await page.goto('/settings');
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
	const section = page.getByRole('heading', { level: 2, name: 'Notifications' });
	await expect(section).toHaveCount(0);

	release();
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect(section).toBeVisible();
});
