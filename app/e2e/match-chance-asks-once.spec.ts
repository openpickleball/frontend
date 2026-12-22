import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Whether estimates are on is asked once per page load (frontend#804).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const INSIGHTS = `/players/${tamsin.code}/insights`;

/** Every question about a match's chance that this page sends, from now on. */
function questions(page: Page): string[] {
	const asked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/me/match-prediction') asked.push(url.search);
	});
	return asked;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
});

test('your own Insights asks once, and the page it leads to does not ask again', async ({
	page
}) => {
	const asked = questions(page);
	await page.goto(INSIGHTS);
	const wayIn = page.getByRole('region', { name: 'Your chance in a match' });
	await expect(wayIn).toBeVisible();
	await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
	expect(asked).toHaveLength(1);
	await wayIn.getByRole('link', { name: 'Check your chance' }).click();
	await expect(page.getByRole('button', { name: 'Check your chance' })).toBeVisible();
	expect(asked).toHaveLength(1);
});

test('Check your chance asks once when it is opened by itself', async ({ page }) => {
	const asked = questions(page);
	await page.goto(`${INSIGHTS}/chance`);
	await expect(page.getByRole('button', { name: 'Check your chance' })).toBeVisible();
	expect(asked).toHaveLength(1);
});
