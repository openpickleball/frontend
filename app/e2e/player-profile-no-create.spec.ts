import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS } from '../src/lib/mocks/fixtures';

// Runs against PUBLIC_API_MOCK=all. organizer@example.com is a made-up account with no player.
// Viewing a profile only reads: it never asks for the viewer's own player or sign-up details.
const oren = PLAYERS.find((p) => p.key === 'oren')!;

/**
 * Sign in through the mock API from inside a signed-out page, so no signed-in screen opens
 * before the profile does (Home would ask for the code and the details waiting from sign-up).
 */
async function signInQuietly(page: Page, email: string) {
	await page.goto('/account/login');
	// The form shows once the app's first session check has answered. Signing in before then races it.
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
	const status = await page.evaluate(
		async ({ email, password }) => {
			const base = '/_allauth/browser/v1';
			await fetch(`${base}/config`);
			const token =
				document.cookie
					.split('; ')
					.find((c) => c.startsWith('csrftoken='))
					?.split('=')[1] ?? '';
			const response = await fetch(`${base}/auth/login`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
				body: JSON.stringify({ email, password })
			});
			return response.status;
		},
		{ email, password: MOCK_PASSWORD }
	);
	expect(status).toBe(200);
}

test('viewing a profile with a fresh session sends no write for your own player', async ({
	page
}) => {
	const writes: string[] = [];
	page.on('request', (request) => {
		if (request.method() !== 'GET' && new URL(request.url()).pathname === '/api/v1/me/player') {
			writes.push(`${request.method()} ${request.url()}`);
		}
	});
	await signInQuietly(page, 'organizer@example.com');
	await page.goto(`/players/${oren.code}`);
	await expect(page.getByRole('region', { name: 'Matches' })).toBeVisible();
	await page.goto(`/players/${oren.code}/insights`);
	await expect(page.getByRole('region', { name: 'Rating history' })).toBeVisible();
	// Give a late write the time to go out before checking there was none.
	await page.waitForLoadState('networkidle');
	expect(writes).toEqual([]);
});
