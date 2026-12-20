import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Each read of a player page goes out once per load (frontend#655). Runs against
// PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const player = `/api/v1/players/${oren.code}`;

/** How often each player read is sent, by path, from this call on. */
function recordReads(page: Page): Record<string, number> {
	const reads: Record<string, number> = {};
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() !== 'GET' || !pathname.startsWith('/api/v1/players/')) return;
		reads[pathname] = (reads[pathname] ?? 0) + 1;
	});
	return reads;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
});

test('Insights sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/insights`);
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/ratings`]: 1,
		[`${player}/rating-history`]: 1,
		[`${player}/stats`]: 1,
		[`${player}/stats/partners`]: 1
	});
});

test('Partners sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/insights/partners`);
	await expect(page.getByTestId('partner-records')).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/ratings`]: 1,
		[`${player}/stats/partners`]: 1
	});
});

test('Compare sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/compare`);
	await expect(page.getByTestId('your-record')).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/ratings`]: 1,
		[`${player}/stats/partners`]: 1,
		[`/api/v1/players/${tamsin.code}/stats/head-to-head/${oren.code}`]: 1
	});
});
