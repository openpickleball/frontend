import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// One format picker at the top drives the tile, Stats and the Rating history chart (frontend#408).
// It opens on Doubles > Overall. Runs against PUBLIC_API_MOCK=all. Made-up players: Tamsin
// (player@example.com, women's division) has stats in Singles, Doubles, Mixed doubles and Women's
// doubles, and rating changes in Doubles, Mixed doubles, Women's doubles and Singles. Oren has only Doubles
// to show another player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');

const picker = (page: Page) => page.getByTestId('format-picker');
const statsFormat = (page: Page) =>
	page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');

test.describe('the Ratings tab', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/ratings');
		await expect(picker(page)).toBeVisible();
	});

	test('opens on a Doubles rating for a player with doubles matches', async ({ page }) => {
		await expect(page.getByText("You don't have a Doubles rating yet.")).toHaveCount(0);
		await expect(page.getByText('3.41', { exact: true })).toBeVisible();
	});

	test('moves Stats and the chart with the keyboard, row by row', async ({ page }) => {
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
		// Row two: Overall, Mixed, Women's. The arrow keys move the pick.
		await picker(page).getByRole('radio', { name: 'Overall' }).focus();
		await page.keyboard.press('ArrowRight');
		await expect(picker(page).getByRole('radio', { name: 'Mixed' })).toBeChecked();
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'mixed_doubles');
		await expect(chart(page)).toHaveAttribute('data-format', 'mixed_doubles');
		await page.keyboard.press('ArrowRight');
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles_women');
		await expect(chart(page)).toHaveAttribute('data-format', 'doubles_women');
		// Row one: Singles hides row two.
		await picker(page).getByRole('radio', { name: 'Doubles' }).focus();
		await page.keyboard.press('ArrowLeft');
		await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(picker(page).getByRole('radiogroup')).toHaveCount(1);
		await expect(statsFormat(page)).toHaveAttribute('data-format', 'singles');
		await expect(chart(page)).toHaveAttribute('data-format', 'singles');
		// Back to Doubles: row two comes back on the doubles rating picked before.
		await page.keyboard.press('ArrowRight');
		await expect(picker(page).getByRole('radio', { name: "Women's" })).toBeChecked();
	});

	for (const width of [320, 375]) {
		test(`keeps each picker row on one line with no sideways scroll at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			for (const group of await picker(page).getByRole('radiogroup').all()) {
				const tops = await group
					.getByRole('radio')
					.evaluateAll((radios) => radios.map((r) => Math.round(r.getBoundingClientRect().top)));
				expect(new Set(tops).size).toBe(1);
			}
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
			await picker(page).getByRole('radio', { name: 'Singles' }).click();
			await expect(chart(page)).toHaveAttribute('data-format', 'singles');
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test("another player's profile has row one only, on Doubles", async ({ page }) => {
	await signIn(page, 'oren@example.com', MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}`);
	const history = page.getByRole('region', { name: 'Rating history', exact: true });
	await expect(picker(page).getByRole('radiogroup')).toHaveCount(1);
	await expect(picker(page).getByRole('radio')).toHaveText(['Singles', 'Doubles']);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
	await expect(history.getByText('No Doubles rating changes yet.')).toHaveCount(0);
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	// The pick stays on the page: a profile's address does not carry it.
	expect(new URL(page.url()).search).toBe('');
});

test('a player with one format to show still gets the picker, on it', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/players/${oren.code}`);
	await expect(chart(page)).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(statsFormat(page)).toHaveAttribute('data-format', 'doubles');
	await expect(page.getByRole('group', { name: 'Division' })).toHaveCount(0);
});
