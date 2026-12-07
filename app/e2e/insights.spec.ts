import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Your own Insights page (frontend#477), reached from Home's "Insights" link, and
// the old /ratings/history address, which redirects to it. Runs against PUBLIC_API_MOCK=all,
// signed in as Tamsin Vale (player@example.com). Her made-up changes: Doubles has four live
// updates and a recount, Mixed doubles two live updates and a recount, Singles a removal and two
// live updates. The page offers Singles and Doubles only.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const PAGE = `/players/${tamsin.code}/insights`;

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

const picker = (page: Page) => page.getByTestId('format-picker');
const stats = (page: Page) => page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');
const every = (page: Page) => page.getByTestId('every-change').getByRole('listitem');

test('Home links to Insights, which opens on Doubles, and back goes to Home', async ({ page }) => {
	const link = page.getByRole('link', { name: 'Insights' });
	await expect(link).toHaveAttribute('href', PAGE);
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
	await expect(page.getByTestId('record-line')).toHaveCount(2);
	await expect(page.getByRole('link', { name: 'Every change' })).toHaveCount(0);
	await link.click();
	await expect(page).toHaveURL(/\/insights$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');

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

test('the old Rating history address goes to your Insights page, keeping the format', async ({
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

test('the chart has no Chart or Table switch, then an Every change link, then Stats', async ({
	page
}) => {
	await page.goto(PAGE);
	await expect(chart(page)).toBeVisible();
	await expect(page.getByRole('radio', { name: 'Table' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Other changes' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Partners' })).toHaveCount(0);
	const order = await page
		.locator('#main')
		.locator('[data-testid="player-rating-history"], [data-testid="format-stats"]')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
	expect(order).toEqual(['player-rating-history', 'format-stats']);
	// The picker names the format, so Stats has no format heading.
	const statsRegion = page.getByRole('region', { name: 'Stats' });
	await expect(statsRegion.getByRole('heading', { level: 3 })).toHaveCount(0);
	const link = page.getByRole('link', { name: 'Every change' });
	await expect(link).toHaveAttribute('href', `${PAGE}/history`);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(link).toHaveAttribute('href', `${PAGE}/history?format=singles`);
});

test('the old Ratings and stats address goes to Insights, keeping the format', async ({ page }) => {
	await page.goto(`/players/${tamsin.code}/ratings?format=singles`);
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await page.goto(`/players/${tamsin.code}/ratings`);
	await expect(page).toHaveURL(PAGE);
});

test('Every change lists each change in the picked format, with the change as sent', async ({
	page
}) => {
	await page.goto(PAGE);
	await page.getByRole('link', { name: 'Every change' }).click();
	await expect(page).toHaveURL(`${PAGE}/history`);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	// Doubles: four live updates and a recount, the recount among them.
	await expect(every(page)).toHaveCount(5);
	await expect(page.getByTestId('every-change').getByText('Recounted')).toBeVisible();
	await expect(page.getByTestId('history-delta').first()).toHaveText(/^[+−]\d\.\d\d$/);
	await expect(page.getByTestId('every-change')).toContainText(/Rating [+−]\d\.\d\d/);
	// Each row shows the change only: no rating after it and no reliability line.
	await expect(page.getByTestId('every-change')).not.toContainText(/Rating after|Reliability: \d/);
	await expect(page.getByRole('main')).not.toContainText(/OPEN rating|replay|engine/i);
	// A match update opens its match on your own page, and a recount does not link.
	await expect(page.getByTestId('history-match-link').first()).toHaveAttribute(
		'href',
		/\/matches\/M-/
	);
	await expect(every(page).filter({ hasText: 'Recounted' }).getByRole('link')).toHaveCount(0);
	// Singles: the rating a recount took away.
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(page).toHaveURL(`${PAGE}/history?format=singles`);
	await expect(every(page).filter({ hasText: 'Removed' })).toHaveCount(1);
	await expect(every(page).first().getByTestId('row-icon')).toHaveAttribute('data-kind', 'removed');
	// Back to Insights keeps the format.
	const back = page.locator('#main').getByRole('link', { name: 'Insights', exact: true });
	await expect(back).toHaveAttribute('href', `${PAGE}?format=singles`);
	await back.click();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
});

test('a match opened from Every change links back to that page, keeping the format', async ({
	page
}) => {
	await page.goto(`${PAGE}/history?format=singles`);
	await page.getByTestId('history-match-link').first().click();
	await expect(page).toHaveURL(/\/matches\/M-/);
	const back = page.locator('#main').getByRole('link', { name: 'Back', exact: true });
	await expect(back).toHaveAttribute('href', `${PAGE}/history?format=singles`);
});

test('a match opened from Insights links back to that page, keeping the format', async ({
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
	test(`fits Insights at ${width}px with the picker on one line and no sideways scroll`, async ({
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

// Who you play well with (frontend#486): Insights links to the partner list, which goes back to Insights.
test('Insights links to the partner list, and its back link returns to Insights', async ({
	page
}) => {
	await page.goto(PAGE);
	const link = page.getByRole('link', { name: 'Who you play well with' });
	await expect(link).toHaveAttribute('href', `${PAGE}/partners`);
	await link.click();
	await expect(page).toHaveURL(`${PAGE}/partners`);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
	const partners = page.getByRole('region', { name: 'Partners' });
	await expect(partners).toBeVisible();
	await expect(
		partners.getByText('Your record with each partner you have played doubles with.')
	).toBeVisible();
	await expect(partners.getByRole('link', { name: oren.displayName })).toHaveAttribute(
		'href',
		`/players/${oren.code}`
	);
	await expect(
		page.locator('#main').getByRole('link', { name: 'Insights', exact: true })
	).toHaveAttribute('href', PAGE);
	await page.locator('#main').getByRole('link', { name: 'Insights', exact: true }).click();
	await expect(page).toHaveURL(PAGE);
});

test("another player's Insights page links to their partners as Who they play well with", async ({
	page
}) => {
	await page.goto(`/players/${oren.code}/insights`);
	await expect(page.getByRole('link', { name: 'Who they play well with' })).toHaveAttribute(
		'href',
		`/players/${oren.code}/insights/partners`
	);
	await expect(page.getByRole('link', { name: 'Who you play well with' })).toHaveCount(0);
});
