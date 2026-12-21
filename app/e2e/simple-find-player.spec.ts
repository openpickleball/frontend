import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Find a player in Simple view (frontend#762) on the mock build, where Simple view is offered
// before the release. Every player here is a made-up fixture player: Oren has both ratings, Bea
// Singles only, Kit none, and Rosa's ratings are hidden for one read.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const oren = byKey('oren');
const bea = byKey('bea');
const kit = byKey('kit');
const rosa = byKey('rosa');

const field = (page: Page) => page.getByRole('searchbox', { name: 'Name or OPEN code' });
const searchButton = (page: Page) => page.getByRole('button', { name: 'Search', exact: true });
const result = (page: Page, name: string) =>
	page.getByRole('main').getByRole('link', { name: new RegExp(`^${name}`) });

async function search(page: Page, text: string) {
	await field(page).fill(text);
	await searchButton(page).click();
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
});

test('finds a player by name from Simple Home, reads their ratings, and Back keeps the search', async ({
	page
}) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Find a player', exact: true }).click();
	await expect(page).toHaveURL('/players');
	await expect(page).toHaveTitle('Find a player · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Find a player' })).toBeFocused();
	// No rankings in Simple view.
	await expect(page.getByText(/rankings/i)).toHaveCount(0);

	// Typing alone searches nothing.
	await field(page).fill('quill');
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);

	await searchButton(page).click();
	await expect(page).toHaveURL('/players?q=quill');
	await expect(page.getByRole('heading', { level: 2, name: '1 player found' })).toBeFocused();
	const found = result(page, oren.displayName);
	await expect(found).toHaveAttribute('href', `/players/${oren.code}`);
	await expect(found).toContainText('Doubles');
	await expect(page.getByText('Demonstration', { exact: true })).toHaveCount(1);

	await found.click();
	await expect(page).toHaveURL(`/players/${oren.code}`);
	await expect(page.getByRole('heading', { level: 1, name: oren.displayName })).toBeFocused();
	await expect(page.getByText('Doubles rating', { exact: true })).toBeVisible();
	await expect(page.getByText('Singles rating', { exact: true })).toBeVisible();
	await expect(page.getByRole('img', { name: /^Reliability: / }).first()).toBeVisible();
	await expect(
		page.getByText(`To compare your record with ${oren.displayName}, use the standard view.`)
	).toBeVisible();

	await page.goBack();
	await expect(page).toHaveURL('/players?q=quill');
	await expect(field(page)).toHaveValue('quill');
	await expect(result(page, oren.displayName)).toBeVisible();

	// Find another player goes back to the search.
	await result(page, oren.displayName).click();
	await page.getByRole('link', { name: 'Find another player', exact: true }).click();
	await expect(page).toHaveURL('/players');
});

test('finds a player by their whole OPEN code from Simple Home, and one with Singles only', async ({
	page
}) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Find a player', exact: true }).click();
	await expect(page).toHaveURL('/players');
	await expect(page.getByRole('heading', { level: 1, name: 'Find a player' })).toBeFocused();
	await search(page, bea.code.slice(0, 6));
	await expect(page.getByText('Enter the whole OPEN code, like P-XXXX-XXXX.')).toBeVisible();
	await expect(field(page)).toBeFocused();

	await search(page, bea.code.toLowerCase());
	await expect(page.getByRole('heading', { level: 2, name: '1 player found' })).toBeFocused();
	// A code lookup's result has no rating: the player's page shows it.
	await expect(result(page, bea.displayName)).not.toContainText('Doubles');
	await result(page, bea.displayName).click();
	await expect(page.getByText(`${bea.displayName} has no doubles rating yet.`)).toBeVisible();
	await expect(page.getByText('Singles rating', { exact: true })).toBeVisible();
});

test('says what to do when the text is short or nobody matches', async ({ page }) => {
	await page.goto('/players');
	await searchButton(page).click();
	await expect(
		page.getByText('Type at least 3 letters of a name, or the whole OPEN code.')
	).toBeVisible();
	await expect(field(page)).toBeFocused();
	await expect(page).toHaveURL('/players');

	await search(page, 'zzqx');
	await expect(
		page.getByText('No players found. Check the spelling, or search by OPEN code.')
	).toBeVisible();
	await expect(field(page)).toBeFocused();
});

test('opens a player with no rating, and one whose ratings are hidden', async ({ page }) => {
	await page.goto(`/players?q=${encodeURIComponent(kit.displayName)}`);
	await result(page, kit.displayName).click();
	await expect(
		page.getByText(
			`${kit.displayName} doesn't have a rating yet. Ratings come from matches that count.`
		)
	).toBeVisible();

	await page.goto(`/players?q=${encodeURIComponent(rosa.displayName)}`);
	await expect(result(page, rosa.displayName)).toBeVisible();
	// The mock state has no setting that hides ratings, so the next read gets the backend's 404.
	await page.evaluate(
		(path) => window.__openMock!.failNext('GET', path, 404),
		`/api/v1/players/${rosa.code}/ratings`
	);
	await result(page, rosa.displayName).click();
	await expect(page.getByText(`Ratings for ${rosa.displayName} are not shown.`)).toBeVisible();
	await expect(page.getByText('Demonstration', { exact: true })).toHaveCount(0);
});
