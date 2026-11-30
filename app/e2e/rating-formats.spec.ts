import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// One format switcher for Stats and the Rating history chart (frontend#398). Runs against
// PUBLIC_API_MOCK=all. Made-up players: Tamsin (player@example.com) has stats in Singles, Doubles,
// Mixed doubles and Women's doubles, and rating changes in Mixed doubles, Women's doubles and
// Singles. Oren has only Doubles to show another player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');

const statsFormat = (page: Page) =>
	page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');

test.describe('the Ratings tab', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/ratings');
		await expect(chart(page)).toBeVisible();
	});

	test('shows one format at a time, and one switcher moves Stats and the chart', async ({
		page
	}) => {
		const stats = page.getByRole('region', { name: 'Stats' });
		await expect(page.getByRole('radiogroup')).toHaveCount(1);
		await expect(stats.getByRole('radiogroup')).toBeVisible();
		await expect(statsFormat(page)).toHaveCount(1);
		// It opens where the chart opens: mixed doubles, the newest change in a current rating.
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'mixed_doubles');
		await expect(chart(page)).toHaveAttribute('data-format', 'mixed_doubles');
		await expect(stats).not.toContainText('Doubles breakdown');

		await stats.getByRole('radio', { name: "Women's doubles" }).click();
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles_women');
		await expect(chart(page)).toHaveAttribute('data-format', 'doubles_women');

		// Doubles has counted matches but no rating change, and the chart says so.
		await stats.getByRole('radio', { name: 'Doubles', exact: true }).click();
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
		const history = page.getByRole('region', { name: 'Rating history' });
		await expect(history.getByText('No Doubles rating changes yet.')).toBeVisible();

		// What moved it keeps every format.
		const moved = page.getByRole('region', { name: 'What moved it' });
		await expect(moved).toContainText('Mixed doubles');
		await expect(moved).toContainText("Women's doubles");
	});

	test('moves both with the keyboard', async ({ page }) => {
		const stats = page.getByRole('region', { name: 'Stats' });
		await stats.getByRole('radio', { name: 'Mixed doubles' }).focus();
		await page.keyboard.press('ArrowLeft');
		await expect(stats.getByRole('radio', { name: 'Doubles', exact: true })).toBeChecked();
		await page.keyboard.press('ArrowLeft');
		await expect(stats.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'singles');
		await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	});

	for (const width of [320, 375]) {
		test(`has no sideways scroll at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await expect(
				page.getByRole('region', { name: 'Stats' }).getByRole('radiogroup')
			).toBeVisible();
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true);
		});
	}

	for (const scheme of ['light', 'dark'] as const) {
		test(`has no WCAG 2.1 AA violations with a format picked (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			const stats = page.getByRole('region', { name: 'Stats' });
			await stats.getByRole('radio', { name: 'Singles' }).click();
			await expect(chart(page)).toHaveAttribute('data-format', 'singles');
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test("another player's profile shows Singles and Doubles with one switcher", async ({ page }) => {
	await signIn(page, 'oren@example.com', MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}`);
	const stats = page.getByRole('region', { name: 'Stats' });
	const history = page.getByRole('region', { name: 'Rating history', exact: true });
	await expect(chart(page)).toBeVisible();
	await expect(page.getByRole('radiogroup')).toHaveCount(1);
	await expect(stats.getByRole('radio')).toHaveText(['Singles', 'Doubles']);
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await stats.getByRole('radio', { name: 'Doubles' }).click();
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
	await expect(history.getByText('No Doubles rating changes yet.')).toBeVisible();
});

test('a player with one format to show gets no switcher', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/players/${oren.code}`);
	await expect(chart(page)).toBeVisible();
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
	await expect(page.getByRole('radio')).toHaveCount(0);
});
