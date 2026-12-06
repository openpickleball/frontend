import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Your own Ratings and stats page (frontend#477), reached from Home's "Ratings and stats" link, and
// the old /ratings/history address, which redirects to it. Runs against PUBLIC_API_MOCK=all,
// signed in as Tamsin Vale (player@example.com). Her made-up changes: Doubles has four live
// updates and a recount, Mixed doubles two live updates and a recount, Singles a removal and two
// live updates. The page offers Singles and Doubles only.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const PAGE = `/players/${tamsin.code}/ratings`;

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

const picker = (page: Page) => page.getByTestId('format-picker');
const stats = (page: Page) => page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');
const other = (page: Page) => page.getByTestId('other-changes').getByRole('listitem');

test('Home links to Ratings and stats, keeping the picked format, and back goes to Home', async ({
	page
}) => {
	const link = page.getByRole('link', { name: 'Ratings and stats' });
	await expect(link).toHaveAttribute('href', PAGE);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(link).toHaveAttribute('href', `${PAGE}?format=singles`);
	await expect(page.getByTestId('quick-stats')).toHaveText(
		/Played\s+\d+\s+·\s+Won\s+\d+\s+·\s+Lost\s+\d+/
	);
	await expect(page.getByRole('link', { name: 'Every change' })).toHaveCount(0);
	await link.click();
	await expect(page).toHaveURL(/\/ratings\?format=singles$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');

	// Home is current in the nav, and the back link goes Home.
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })
	).toHaveAttribute('aria-current', 'page');
	const back = page.locator('#main').getByRole('link', { name: 'Home', exact: true });
	await expect(back).toHaveAttribute('href', '/');
	await back.click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
});

test('the old Rating history address goes to your Ratings and stats page, keeping the format', async ({
	page
}) => {
	await page.goto('/ratings/history?format=singles');
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await page.goto('/ratings/history');
	await expect(page).toHaveURL(PAGE);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
});

test('opens on Doubles, and moves Stats and the chart with the keyboard, keeping the pick in the address', async ({
	page
}) => {
	await page.goto(PAGE);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await picker(page).getByRole('radio', { name: 'Doubles' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await page.keyboard.press('ArrowRight');
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
	await expect(page).toHaveURL(PAGE);
});

test('lists the changes no match made as Other changes, in the picked format', async ({ page }) => {
	await page.goto(PAGE);
	// Doubles: four live updates and a recount, so only the recount is here.
	await expect(other(page)).toHaveCount(1);
	const recount = other(page).first();
	await expect(recount.getByTestId('history-plain-row')).toBeVisible();
	await expect(recount).toContainText(/^\s*Recounted\s*Demonstration\s*16 Nov 2026/);
	await expect(recount).not.toContainText('Doubles');
	await expect(recount.getByTestId('row-icon')).toHaveAttribute('data-kind', 'replay');
	await expect(recount.getByRole('link')).toHaveCount(0);
	// Singles: the rating a recount took away.
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(other(page)).toHaveCount(1);
	await expect(other(page).first()).toContainText(/^\s*Removed\s*Demonstration\s*16 Nov 2026/);
	await expect(other(page).first()).toContainText('this rating no longer applies');
	await expect(other(page).first().getByTestId('row-icon')).toHaveAttribute('data-kind', 'removed');
	await expect(page.getByRole('main')).not.toContainText(/OPEN rating|replay|engine/i);
});

test('a match opened from Ratings and stats links back to that page, keeping the format', async ({
	page
}) => {
	await page.goto(`${PAGE}?format=singles`);
	await chart(page).getByRole('link', { name: '9 Nov 2026: 2.95, −0.05' }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-/);
	const back = page.locator('#main').getByRole('link', { name: 'Back', exact: true });
	await expect(back).toHaveAttribute('href', `${PAGE}?format=singles`);
	await back.click();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	// A plain click goes back in history, so there is no extra entry.
	await page.goBack();
	await expect(page).not.toHaveURL(/\/matches\/M-/);
});

test('a tap on a linked chart point opens its match', async ({ page }) => {
	await page.goto(PAGE);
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

for (const width of [320, 375]) {
	test(`fits Ratings and stats at ${width}px with the picker on one line and no sideways scroll`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(PAGE);
		await expect(stats(page)).toBeVisible();
		for (const group of await picker(page).getByRole('radiogroup').all()) {
			const tops = await group
				.getByRole('radio')
				.evaluateAll((radios) => radios.map((r) => Math.round(r.getBoundingClientRect().top)));
			expect(new Set(tops).size).toBe(1);
		}
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});
}
