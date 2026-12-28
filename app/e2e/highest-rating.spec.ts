import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Highest rating" (frontend#365) on any player's Insights. Runs against PUBLIC_API_MOCK=all,
// signed in as the made-up player Tamsin Vale, who has two highs in Doubles and none in Singles.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const [tamsin, oren, bea] = [byKey('tamsin'), byKey('oren'), byKey('bea')];
const insights = (code: string) => `/players/${code}/insights`;
const MINE = insights(tamsin.code);

const section = (page: Page) => page.getByRole('region', { name: 'Highest rating', exact: true });
const label = (page: Page) => section(page).getByRole('button', { name: /^Pilot rating/ });
/** Each high, as its label, rating, date and reliability. */
const highs = (page: Page) => section(page).locator('dl > div');
const pick = (page: Page, format: 'Doubles' | 'Singles') =>
	page.getByTestId('format-picker').getByRole('radio', { name: format }).click();
const titles = async (page: Page) =>
	(await page.locator('#main section h2').allTextContents()).map((title) => title.trim());

const WINDOW = /^\s*Highest in the last 12 months\s+3\.46\s+/;
const LIFETIME = /^\s*Lifetime high\s+3\.58\s+/;
const line = (start: RegExp, rest: string) => new RegExp(`${start.source}${rest}\\s*$`);
const RELIABLE_64 = 'Reliability 64 out of 100';
const RELIABLE_71 = 'Reliability 71 out of 100';

/** Each request for the highest ratings, from now on, as its path and query. */
function peakReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (!request.serviceWorker() && pathname.endsWith('/peak-ratings'))
			reads.push(pathname + search);
	});
	return reads;
}
const readOf = (code: string) => `/api/v1/players/${code}/peak-ratings`;

/** The first `times` reads of the highest ratings, from the next page load on, get this answer. */
async function answerReads(page: Page, status: number, body: object, times = Infinity) {
	await page.addInitScript(
		([status, body, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!new URL(url, location.href).pathname.endsWith('/peak-ratings') || left-- <= 0) {
					return real(input, init);
				}
				return Response.json(body, { status });
			};
		},
		[status, body, Number.isFinite(times) ? times : null] as const
	);
}
const FAILED = { code: 'failed', message: 'Failed.', errors: [] };

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('shows your two highs after Rating history, and a format pick asks for nothing more', async ({
	page
}) => {
	const reads = peakReads(page);
	await page.goto(MINE);
	await expect(highs(page)).toHaveText([
		line(WINDOW, `After a match on 4 Oct 2026\\s+${RELIABLE_64}`),
		line(LIFETIME, `After a match on 14 Jun 2025\\s+${RELIABLE_71}`)
	]);
	await expect(label(page)).toHaveCount(1);
	await expect(page.getByRole('region', { name: 'Your chance in a match' })).toBeVisible();
	const all = await titles(page);
	const at = all.indexOf('Highest rating');
	expect(all.slice(at - 1, at + 3)).toEqual([
		'Rating history',
		'Highest rating',
		'Your chance in a match',
		'Stats'
	]);

	await pick(page, 'Singles');
	await expect(section(page)).toContainText(
		'No highest Singles rating yet. It needs a match that leaves the reliability at 60 or more. A new match can take up to about a week to count here.'
	);
	await expect(highs(page)).toHaveCount(0);
	await expect(label(page)).toHaveCount(0);
	await pick(page, 'Doubles');
	await expect(highs(page)).toHaveCount(2);
	expect(reads).toEqual([readOf(tamsin.code)]);
});

test("another player's page has dates on Singles only, and no other format", async ({ page }) => {
	const reads = peakReads(page);
	await page.goto(insights(oren.code));
	await expect(highs(page)).toHaveText([
		/^\s*Highest in the last 12 months\s+3\.88\s+Reliability 86 out of 100\s*$/,
		/^\s*Lifetime high\s+3\.95\s+Reliability 82 out of 100\s*$/
	]);
	const all = await titles(page);
	const at = all.indexOf('Highest rating');
	expect(all.slice(at - 1, at + 2)).toEqual(['Rating history', 'Highest rating', 'Stats']);
	// His men's doubles highs are in the answer, and nowhere on the page.
	await expect(section(page)).not.toContainText(/3\.92|3\.99|men's/i);

	await pick(page, 'Singles');
	await expect(highs(page)).toHaveText([
		/3\.71\s+After a match on 22 Aug 2026\s+Reliability 78 out of 100\s*$/,
		/3\.84\s+After a match on 11 May 2025\s+Reliability 73 out of 100\s*$/
	]);
	expect(reads).toEqual([readOf(oren.code)]);
});

test('the preview asks with view_as and shows none of your dates, from either side', async ({
	page
}) => {
	const reads = peakReads(page);
	await page.goto(`${MINE}?preview=1`);
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	const noDates = [line(WINDOW, RELIABLE_64), line(LIFETIME, RELIABLE_71)];
	await expect(highs(page)).toHaveText(noDates);
	const all = await titles(page);
	const at = all.indexOf('Highest rating');
	expect(all.slice(at - 1, at + 2)).toEqual(['Rating history', 'Highest rating', 'Stats']);
	const previewRead = `${readOf(tamsin.code)}?view_as=signed_in`;
	expect(reads).toEqual([previewRead]);

	// To your own view and back in the app, with no new page load.
	const main = page.locator('#main');
	await page.getByTestId('own-profile-note').getByRole('link', { name: 'Home' }).click();
	await main.getByRole('link', { name: 'Insights' }).click();
	await expect(highs(page).first()).toContainText('After a match on 4 Oct 2026');
	reads.length = 0;
	await page.goBack();
	await expect(page).toHaveURL('/');
	await page.goBack();
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	await expect(highs(page)).toHaveText(noDates);
	expect(reads).toEqual([previewRead]);
});

test('one match that is both highs is one line', async ({ page }) => {
	await page.goto(`${insights(bea.code)}?format=singles`);
	await expect(highs(page)).toHaveText([
		/^\s*Lifetime high, reached in the last 12 months\s+3\.12\s+After a match on 20 Sept 2026\s+Reliability 74 out of 100\s*$/
	]);
});

test('says so when no match in the window counts', async ({ page }) => {
	await answerReads(page, 200, {
		code: tamsin.code,
		demonstration: true,
		minimum_reliability: 60,
		window_days: 365,
		window_start: '2025-11-18',
		replay: null,
		peaks: {
			doubles: {
				window_peak: null,
				lifetime_high: {
					rating: 3.58,
					reliability: 71,
					reached_on: '2025-06-14',
					official: true,
					spec_version: '1.0.0',
					demonstration: true
				}
			}
		}
	});
	await page.goto(MINE);
	await expect(highs(page)).toHaveText([
		/^\s*Highest in the last 12 months\s+No match from the last 12 months counts here yet\.\s*$/,
		line(LIFETIME, `After a match on 14 Jun 2025\\s+${RELIABLE_71}`)
	]);
	await expect(label(page)).toHaveCount(1);
});

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await answerReads(page, 404, FAILED);
	await page.goto(MINE);
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Stats', exact: true })).toBeVisible();
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText(/highest rating/i);
});

test('a failure stays in its section, and Try again by keyboard moves focus to it', async ({
	page
}) => {
	await answerReads(page, 500, FAILED, 1);
	await page.goto(MINE);
	await expect(section(page)).toContainText("Highest rating didn't load.");
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Stats', exact: true })).toBeVisible();
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(highs(page)).toHaveCount(2);
	await expect(section(page)).toBeFocused();
});

test('is nowhere but on Insights', async ({ page }) => {
	const reads = peakReads(page);
	for (const [path, ready] of [
		['/', 'ratings'],
		[`/players/${oren.code}`, 'ratings'],
		[`${MINE}/partners`, 'partner-records'],
		[`/players/${oren.code}/compare`, 'your-record']
	]) {
		await page.goto(path);
		await expect(page.getByTestId(ready)).toBeVisible();
		await expect(section(page)).toHaveCount(0);
	}
	await page.goto(`${MINE}/history`);
	await expect(page.getByRole('heading', { name: 'All changes' })).toBeVisible();
	await expect(section(page)).toHaveCount(0);

	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	for (const path of ['/', `/players/${oren.code}`]) {
		await page.goto(path);
		await expect(page.getByRole('button', { name: 'Use the standard view' })).toBeVisible();
		await expect(page.getByRole('main')).toContainText(/doubles rating/i);
		await expect(page.getByRole('main')).not.toContainText(/highest rating|out of 100/i);
	}
	expect(reads).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`fits and passes axe (${colorScheme}, ${width}px)`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(MINE);
			await expect(highs(page)).toHaveCount(2);
			await expectNoSidewaysScroll(page);
			const include = '[data-testid="highest-rating"]';
			await expectNoAxeViolations(page, { include, settle: 'finite' });
			await pick(page, 'Singles');
			await expect(highs(page)).toHaveCount(0);
			await expectNoAxeViolations(page, { include, settle: 'finite' });
		});
	}
}
