import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale, who plays in
// Zorvale, Quenmarch). The mock ranking holds made-up players, with a rating in every format,
// and Tamsin and Oren in Doubles. The list has 26 players: a first page of 25, then Show more.

test('a signed-out visit goes to sign in, then back to Rankings', async ({ page }) => {
	await page.goto('/rankings');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Frankings$/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
});

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('opens from Players, says the numbers are demonstration ones and lists Doubles', async ({
		page
	}) => {
		await page.goto('/players');
		await page.getByRole('link', { name: 'rankings' }).click();
		await expect(page).toHaveURL(/\/rankings$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
		await expect(page.getByTestId('demonstration-notice')).toContainText('Demonstration rankings');
		await expect(page.getByRole('heading', { level: 2, name: 'Doubles' })).toBeVisible();
		await expect(page.getByText('Ratings as of 3 December 2026.')).toBeVisible();
		const rows = page.getByTestId('ranking').getByRole('listitem');
		await expect(rows).toHaveCount(25);
		// Equal ratings share a rank, as the backend sent them.
		await expect(rows.nth(0)).toContainText('1');
		await expect(rows.nth(1).locator('span').first()).toHaveText('2');
		await expect(rows.nth(2).locator('span').first()).toHaveText('2');
		await expect(rows.nth(3).locator('span').first()).toHaveText('4');
	});

	test('shows more, then opens a player', async ({ page }) => {
		await page.goto('/rankings');
		const rows = page.getByTestId('ranking').getByRole('listitem');
		await expect(rows).toHaveCount(25);
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect(rows).toHaveCount(26);
		await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		await rows.first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\/P-/);
	});

	test('picks a format and an area', async ({ page }) => {
		await page.goto('/rankings');
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page.getByRole('heading', { level: 2, name: 'Singles' })).toBeVisible();
		await page.getByRole('radio', { name: 'Doubles' }).click();
		// "Quenmarch" and "Zorvale" are long for a segmented control, so Area is a select.
		const area = page.getByRole('combobox', { name: 'Area' });
		await area.selectOption({ label: 'Zorvale' });
		const rows = page.getByTestId('ranking').getByRole('listitem');
		await expect(rows).toHaveCount(14);
		await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		await area.selectOption({ label: 'Everywhere' });
		await expect(rows).toHaveCount(25);
	});

	test('links to the privacy settings, where a player leaves rankings', async ({ page }) => {
		await page.goto('/rankings');
		await page.getByRole('link', { name: 'Privacy settings' }).click();
		await expect(page).toHaveURL(/\/profile\/privacy$/);
		await expect(page.getByRole('heading', { level: 2, name: 'Rankings' })).toBeVisible();
	});

	test('has no accessibility violations', async ({ page }) => {
		await page.goto('/rankings');
		await expect(page.getByTestId('ranking')).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
});
