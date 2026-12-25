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
	// Exact: the rating tiles have their own Share buttons, named "Share your Doubles rating".
	await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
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

test('has no picker: one Doubles tile, no Singles tile without a singles rating, holding only the rating and its reliability', async ({
	page
}) => {
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
	await expect(page.getByRole('radio')).toHaveCount(0);
	await expect(tile(page)).toHaveCount(1);
	await expect(tile(page).first()).toContainText('Doubles');
	await expect(page.getByTestId('ratings')).not.toContainText('Singles');
	await expect(tile(page).first()).toHaveText(/^\s*Doubles\s+3\.41\s+(New|Building|Reliable)\s*$/);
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
	const button = page.getByRole('button', { name: 'About these ratings' });
	await button.evaluate((element) => {
		const { bottom } = element.getBoundingClientRect();
		window.scrollBy({ top: bottom - window.innerHeight + 60, behavior: 'instant' });
	});
	await button.tap();
	const popover = page.getByRole('dialog', { name: 'About these ratings' });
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
		await page.getByRole('button', { name: 'About these ratings' }).tap();
		const reliability = page.getByRole('dialog', { name: 'About these ratings' });
		await expect(reliability).toContainText('New: only a few matches so far.');
		await expect(reliability).toContainText('Last played 16 Nov 2026.');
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

test('explains reliability in four terms and links to how it is calculated at the engine version', async ({
	page
}) => {
	await page.getByRole('button', { name: 'About these ratings' }).tap();
	const popover = page.getByRole('dialog', { name: 'About these ratings' });
	await expect(popover.locator('dt')).toHaveText([
		'Reliability',
		'What raises reliability',
		'What lowers reliability',
		'What reliability is not',
		'Doubles'
	]);
	const link = popover.getByRole('link', {
		name: 'See exactly how it is calculated (opens in a new tab)'
	});
	await expect(link).toHaveAttribute(
		'href',
		'https://github.com/openpickleball/engine/blob/v1.0.0/docs/model.md#reliability'
	);
	await expect(link).toHaveAttribute('target', '_blank');
	await expect(link).toHaveAttribute('rel', 'noopener');
});

test('says what would bring a rating to Reliable, on your own Home only', async ({ page }) => {
	const oren = PLAYERS.find((p) => p.key === 'oren')!;
	// Neither Doubles rating is Reliable, and the mocks send a path with both.
	await page.evaluate(
		(codes) => {
			window.__openMock!.edit((state) => {
				for (const code of codes) {
					const doubles = state.ratings[code].doubles!;
					doubles.reliability = 45;
					doubles.reliability_level = 'building';
					doubles.established = false;
					const path = doubles.reliability_path!;
					path.matches_needed_new_contacts = 8;
					path.matches_needed_same_contacts = 15;
					path.verified_matches_needed = 3;
				}
			});
		},
		[tamsin.code, oren.code]
	);
	const popover = page.getByRole('dialog', { name: 'About these ratings' });
	const open = async (address: string) => {
		await page.goto(address);
		await expect(tile(page).first()).toContainText('Building');
		await page.getByRole('button', { name: 'About these ratings' }).tap();
		await expect(popover).toContainText('matches. Last played');
	};

	await open('/');
	await expect(popover.locator('dt').last()).toHaveText('Next step for Doubles');
	await expect(popover.locator('dd').last()).toHaveText(
		'About 8 more matches with new partners and opponents to reach Reliable, or about 15 with the same people. Of those, at least 3 must be from a tournament, a league or verified recreational play. This is an estimate for league matches, best of 3 games to 11. Other matches can count for more or less.'
	);

	// The preview of your own profile, then another player's.
	for (const code of [tamsin.code, oren.code]) {
		await open(`/players/${code}`);
		await expect(popover).not.toContainText('Next step');
	}
});
