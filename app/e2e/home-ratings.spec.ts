import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// What the Ratings tab and the Profile page held, now on Home, which is the player's own profile
// (frontend#430). Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

const tile = (page: Page) => page.getByTestId('ratings-main').getByRole('listitem');

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
});

test('copies the code', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
	await page.getByRole('button', { name: 'Copy code' }).click();
	await expect(page.getByText('Code copied')).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(tamsin.code);
});

test('offers Copy code and no Share, even where the browser has a share sheet', async ({
	page
}) => {
	await page.addInitScript(() =>
		Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} })
	);
	await page.reload();
	await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Share' })).toHaveCount(0);
});

test('reads me/player once on a fresh load', async ({ page }) => {
	const reads: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/me/player') {
			reads.push(request.url());
		}
	});
	await page.reload();
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
	expect(reads).toHaveLength(1);
});

test('has no picker: one Doubles tile, no Singles tile without a singles rating, ending with its record', async ({
	page
}) => {
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
	await expect(page.getByRole('radio')).toHaveCount(0);
	await expect(tile(page)).toHaveCount(1);
	await expect(tile(page).first()).toContainText('Doubles');
	await expect(page.getByTestId('ratings')).not.toContainText('Singles');
	for (const one of await tile(page).all()) {
		await expect(one.getByTestId('record-line')).toHaveText(
			/Played\s+\d+\s+Won\s+\d+\s+Lost\s+\d+/
		);
	}
	await expect(page.getByRole('link', { name: 'Insights' })).toHaveAttribute(
		'href',
		`/players/${tamsin.code}/insights`
	);
	// The full stats, Partners and the chart are on Insights, not Home.
	await expect(page.getByRole('region', { name: 'Stats' })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Partners' })).toHaveCount(0);
	await expect(page.getByTestId('rating-chart')).toHaveCount(0);
});

for (const width of [320, 375]) {
	test(`has no sideways scroll at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
			)
		).toBe(true);
	});
}

test('opens the match from anywhere on a recent match row on Home', async ({ page }) => {
	const row = page.getByTestId('feed-row').first();
	await expect(row).toBeVisible();
	await expect(row).toHaveAttribute('href', /^\/matches\/M-/);
	expect(await row.evaluate((element) => element.tagName)).toBe('A');
	// The names are plain text, not links of their own.
	await expect(row.getByRole('link')).toHaveCount(0);
	await row.click();
	await expect(page).toHaveURL(/\/matches\/M-/);
});

test('opens the reliability popover below its button, over the tiles, not the page title', async ({
	page
}) => {
	const button = page.getByRole('button', { name: 'What does reliability mean?' });
	await button.evaluate((element) => {
		const { bottom } = element.getBoundingClientRect();
		window.scrollBy({ top: bottom - window.innerHeight + 60, behavior: 'instant' });
	});
	await button.tap();
	const popover = page.getByRole('dialog', { name: 'What does reliability mean?' });
	await expect(popover).toHaveAttribute('data-side', 'bottom');
	const buttonBox = (await button.boundingBox())!;
	const popoverBox = (await popover.boundingBox())!;
	expect(popoverBox.y).toBeGreaterThan(buttonBox.y + buttonBox.height - 12);
	expect(popoverBox.y + popoverBox.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

for (const scheme of ['light', 'dark'] as const) {
	test(`has no WCAG 2.1 AA violations with the reliability popover open (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.getByRole('button', { name: 'What does reliability mean?' }).tap();
		const reliability = page.getByRole('dialog', { name: 'What does reliability mean?' });
		await expect(reliability).toContainText('How sure a rating is, from 0 to 100.');
		await expect(reliability).not.toContainText(/OPEN rating/i);
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
