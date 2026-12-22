import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Large browser text (frontend#829): with the root font size at 200%, no page scrolls sideways
// on a 320px or 390px phone, in either theme, in the standard layout and the Simple layout.
// Runs against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const PAGES = [
	{ name: 'Insights', path: `/players/${tamsin.code}/insights`, ready: 'Rating history' },
	{ name: 'Notifications', path: '/notifications', ready: 'Mark all as read' },
	{ name: 'Profile details', path: '/profile/details', ready: 'Add a picture' }
];

async function largeText(page: Page) {
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	});
}

/** How far the page scrolls sideways, in pixels. */
const sideways = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The elements that reach past the right edge, to say what is wrong when a page scrolls. */
const offenders = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('body *')]
			.filter(
				(e) =>
					!e.closest('svg') &&
					e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5
			)
			.slice(0, 6)
			.map((e) => `${e.tagName}.${String(e.getAttribute('class')).slice(0, 40)}`)
			.join(' | ')
	);

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [320, 390]) {
			test(`no page scrolls sideways at 200% text: ${layout} layout, ${scheme}, ${width}px`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 800 });
				await page.emulateMedia({ colorScheme: scheme });
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				if (layout === 'simple') {
					await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
				}
				await largeText(page);
				// The mock's matches are in 2026, and When you play covers one year.
				await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
				for (const { name, path, ready } of PAGES) {
					await page.goto(path);
					await expect(page.getByText(ready, { exact: false }).first(), name).toBeVisible();
					if (name === 'Insights' && layout === 'standard') {
						// Where you stand (frontend#366), from the mock's percentile for her Doubles.
						await expect(page.getByRole('heading', { name: 'Where you stand' })).toBeVisible();
					}
					if (name === 'Insights') {
						// When you play (frontend#790) loads after the page, in both layouts.
						await expect(page.getByTestId('activity-note')).toBeVisible();
					}
					expect(
						await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
					).toBe('32px');
					const over = await sideways(page);
					const who = over === 0 ? '' : await offenders(page);
					expect(over, `${name} scrolls sideways: ${who}`).toBe(0);
				}
			});
		}
	}
}

for (const scheme of ['light', 'dark'] as const) {
	test(`with the rating history table open, the page does not scroll sideways at 200% text, 320px (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await largeText(page);
		await page.goto(`/players/${tamsin.code}/insights`);
		const numbers = page.getByTestId('player-rating-history').getByTestId('chart-numbers');
		await numbers.locator('summary').click();
		await expect(numbers.getByRole('table')).toBeVisible();
		const over = await sideways(page);
		const who = over === 0 ? '' : await offenders(page);
		expect(over, `Insights scrolls sideways: ${who}`).toBe(0);
		// The table's own box holds what does not fit, and scrolls.
		const box = numbers.locator('[data-slot="table-container"]');
		const overflows = await box.evaluate((element) => element.scrollWidth > element.clientWidth);
		expect(overflows, 'the table is wider than its box at 200% text').toBe(true);
	});
}

/** Relative luminance of an `rgb(...)` string, as WCAG defines it. */
function luminance(color: string) {
	const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((value) => {
		const c = Number(value) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const scheme of ['light', 'dark'] as const) {
	test(`a focused rating history point shows a ring of at least 3:1 (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(`/players/${tamsin.code}/insights`);
		const points = page.locator('a[data-testid="chart-point"]');
		await expect(points.first()).toBeAttached();
		await points.last().focus();
		const focused = page.locator('a[data-testid="chart-point"]:focus');
		await expect(focused).toHaveCount(1);
		// The ring is the circle that is drawn around a focused point.
		const ring = await focused.evaluate((link) => {
			const circle = [...link.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '9');
			if (!circle) return null;
			const style = getComputedStyle(circle);
			return {
				stroke: style.stroke,
				width: style.strokeWidth,
				page: getComputedStyle(document.body).backgroundColor
			};
		});
		expect(ring, 'a focused point draws a ring').not.toBeNull();
		expect(parseFloat(ring!.width)).toBeGreaterThanOrEqual(2);
		const [a, b] = [luminance(ring!.stroke), luminance(ring!.page)].sort((x, y) => y - x);
		expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3);
	});
}
