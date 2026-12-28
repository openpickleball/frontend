import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

// After a press on Search, the line that says how it went shows between the bars (frontend#1000).
// On a small phone it is under the fold, where the tab bar covers it. Signed in as the made-up
// player Tamsin Vale, of the made-up city Zorvale.

type Answer = 'real' | 'throttled' | 'lost' | 'slow';
type Stub = { placeAnswer: Answer; letGo: () => void };

const PHONES = [
	{ width: 390, height: 664 },
	{ width: 375, height: 667 },
	{ width: 320, height: 700 }
];

const city = (page: Page) => page.getByRole('combobox', { name: 'City' });
const name = (page: Page) => page.getByRole('searchbox', { name: 'Name (optional)' });
const search = (page: Page) => page.getByRole('button', { name: 'Search', exact: true });
const status = (page: Page) => page.getByRole('search').getByRole('status').last();
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
const answerWith = (page: Page, answer: Answer) =>
	page.evaluate((next) => {
		(window as unknown as Stub).placeAnswer = next;
	}, answer);
const letGo = (page: Page) => page.evaluate(() => (window as unknown as Stub).letGo());

/** How far the line is behind the top bar or the tab bar, in px. Zero or less is clear of both. */
const behindBars = (page: Page) =>
	status(page).evaluate((line) => {
		// The side nav has a header and a nav too, with no size on a phone.
		const shown = (selector: string) =>
			[...document.querySelectorAll(selector)]
				.map((element) => element.getBoundingClientRect())
				.find((rect) => rect.height > 0)!;
		const { top, bottom } = line.getBoundingClientRect();
		const topBar = shown('[data-sticky-bar]');
		const tabBar = shown('nav.fixed');
		return Math.round(Math.max(topBar.bottom - top, bottom - tabBar.top));
	});

async function expectShown(page: Page, text: string | RegExp) {
	await expect(status(page)).toHaveText(text);
	await expect.poll(() => behindBars(page)).toBeLessThanOrEqual(0);
	await expect(search(page)).toBeFocused();
}

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		const stub = window as unknown as Stub;
		stub.placeAnswer = 'real';
		const go = new Promise<void>((resolve) => (stub.letGo = resolve));
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (!url.pathname.endsWith('/players/search') || !url.searchParams.has('region')) {
				return real(input, init);
			}
			if (stub.placeAnswer === 'lost') throw new TypeError('made-up lost connection');
			if (stub.placeAnswer === 'throttled') {
				return new Response('{}', { status: 429, headers: { 'Retry-After': '18000' } });
			}
			const answer = real(input, init);
			if (stub.placeAnswer === 'slow') await go;
			return answer;
		};
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

async function openAt(page: Page, size: { width: number; height: number }) {
	await page.setViewportSize(size);
	await page.goto('/players?by=place');
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
}

for (const size of PHONES) {
	const at = `${size.width}x${size.height}`;

	test(`the line is clear of the bars while it searches and with the count, at ${at}`, async ({
		page
	}) => {
		await openAt(page, size);
		await answerWith(page, 'slow');
		await search(page).click();
		await expectShown(page, 'Searching…');
		await letGo(page);
		await expectShown(page, '2 players found');
	});

	test(`the line is clear of the bars after a 429, at ${at}`, async ({ page }) => {
		await openAt(page, size);
		await answerWith(page, 'throttled');
		await search(page).click();
		await expectShown(page, 'Too many searches. Try again in 5 hours.');
	});

	test(`the line is clear of the bars when it takes several lines, at ${at}`, async ({ page }) => {
		await openAt(page, size);
		await answerWith(page, 'lost');
		await search(page).click();
		await expectShown(page, /^We can't reach the server\./);
		await answerWith(page, 'real');
		await name(page).fill('zzqx');
		await search(page).click();
		await expectShown(page, /^No players found for that name in Zorvale, Quenmarch\./);
	});
}

test('a screen that already shows the line does not move', async ({ page }) => {
	await openAt(page, { width: 390, height: 844 });
	await search(page).click();
	await expectShown(page, '2 players found');
	expect(await scrollY(page)).toBe(0);
});

test('an answer that comes after the player left does not scroll', async ({ page }) => {
	await openAt(page, PHONES[0]);
	await answerWith(page, 'slow');
	await search(page).click();
	await expect(status(page)).toHaveText('Searching…');
	await openFromNav(page, 'Players');
	await expect(page.getByRole('heading', { name: 'Doubles rankings · Everywhere' })).toBeVisible();
	await page.evaluate(() => window.scrollTo({ top: 40, behavior: 'instant' }));
	await letGo(page);
	await page.waitForTimeout(500);
	expect(await scrollY(page)).toBe(40);
});
