import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// What the Ratings tab and the Profile page held, now on Home, which is the player's own profile
// (frontend#430). Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

const picker = (page: Page) => page.getByTestId('format-picker');
const stats = (page: Page) => page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(picker(page)).toBeVisible();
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

test('opens on Doubles, and moves Stats and the chart with the keyboard', async ({ page }) => {
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await picker(page).getByRole('radio', { name: 'Doubles' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await page.keyboard.press('ArrowRight');
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
});

for (const width of [320, 375]) {
	test(`keeps the picker on one line with no sideways scroll at ${width}px`, async ({ page }) => {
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

test('a tap on a linked chart point opens its match', async ({ page }) => {
	await chart(page).scrollIntoViewIfNeeded();
	const position = await chart(page).evaluate((figure) => {
		const svg = figure.querySelector('svg')!;
		const box = svg.getBoundingClientRect();
		const dots = svg.querySelectorAll('circle[r="4"]');
		const dot = dots[dots.length - 1].getBoundingClientRect();
		return { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	});
	await chart(page).getByRole('group').tap({ position });
	await expect(page).toHaveURL(/\/matches\/M-/);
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
