import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Results against your rating" (frontend#798) on your own Insights. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale. Her mock matches are all in
// 2026 and the section covers a year, so the clock is fixed near them.

const [tamsin, oren] = ['tamsin', 'oren'].map((key) => PLAYERS.find((p) => p.key === key)!);
const INSIGHTS = `/players/${tamsin.code}/insights`;
const PATH = `/api/v1/players/${tamsin.code}/stats/performance`;

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const section = (page: Page) => region(page, 'Results against your rating');
const summary = (page: Page) => section(page).getByTestId('chart-summary');
const dots = (page: Page) => section(page).getByTestId('results-dot');
const pickFormat = (page: Page, name: string) =>
	page.getByTestId('format-picker').getByRole('radio', { name }).click();

const DOUBLES =
	'On average, your team won 1.9 more points in every 100 than the ratings predicted, over 7 Doubles matches in the last year.';
const SINGLES =
	'On average, your team won 1.2 fewer points in every 100 than the ratings predicted, over 8 Singles matches in the last year.';

/** Each request for the results, from now on. */
function performanceReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.endsWith('/stats/performance')) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of the results, from the next page load on, get this status. */
async function failReads(page: Page, status: number, times = Infinity) {
	await page.addInitScript(
		([status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.includes('/stats/performance') || left-- <= 0) return real(input, init);
				return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
			};
		},
		[status, Number.isFinite(times) ? times : null] as const
	);
}

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('comes after Stats and follows the format, with one read per format', async ({ page }) => {
	const reads = performanceReads(page);
	await page.goto(INSIGHTS);
	await expect(summary(page)).toHaveText(DOUBLES);
	await expect(dots(page)).toHaveCount(7);
	await expect(section(page).getByTestId('results-note')).toContainText(
		"2 more matches that count aren't compared."
	);
	await expect(section(page).getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	const at = titles.indexOf('Results against your rating');
	expect(titles.slice(at - 1, at + 2)).toEqual([
		'Stats',
		'Results against your rating',
		'How you play'
	]);

	await pickFormat(page, 'Singles');
	await expect(summary(page)).toHaveText(SINGLES);
	await expect(dots(page)).toHaveCount(8);
	await pickFormat(page, 'Doubles');
	await expect(summary(page)).toHaveText(DOUBLES);
	expect(reads).toEqual([`${PATH}?format=doubles`, `${PATH}?format=singles`]);
});

test('a dot opens its match by keyboard, from one tab stop', async ({ page }) => {
	await page.goto(INSIGHTS);
	await expect(dots(page)).toHaveCount(7);
	await section(page)
		.getByRole('button', { name: /^Pilot rating/ })
		.focus();
	await page.keyboard.press('Tab');
	await expect(dots(page).last()).toBeFocused();
	await expect(dots(page).last()).toHaveAccessibleName(
		/^27 Oct 2026: 6\.2 more points in every 100 than predicted, 52\.5% actual, 46\.3% predicted$/
	);
	await page.keyboard.press('Home');
	await expect(dots(page).first()).toBeFocused();
	await expect(section(page).getByTestId('chart-tooltip')).toContainText('−3.9');
	const match = await dots(page).first().getAttribute('href');
	await page.keyboard.press('Tab');
	await expect(section(page).locator('summary')).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(match!);
});

test('a tap on a dot opens its match', async ({ page }) => {
	await page.goto(INSIGHTS);
	await expect(dots(page)).toHaveCount(7);
	const figure = section(page).getByTestId('results-chart');
	await figure.scrollIntoViewIfNeeded();
	const position = await figure.evaluate((element) => {
		const box = element.querySelector('svg')!.getBoundingClientRect();
		const dot = element.querySelectorAll('a circle[r="4"]')[2].getBoundingClientRect();
		return { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	});
	const match = await dots(page).nth(2).getAttribute('href');
	await figure.getByRole('group').tap({ position });
	await expect(page).toHaveURL(match!);
});

test('says what is missing with too few matches, and with none', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			let kept = 0;
			for (const match of state.matches) {
				if (match.format === 'singles') match.status = 'voided';
				else if (match.expectedShare !== undefined && ++kept > 4) delete match.expectedShare;
			}
		})
	);
	await page.goto(INSIGHTS);
	await expect(section(page).getByTestId('chart-unlock').getByRole('paragraph')).toHaveText([
		"We've compared 3 of your Doubles matches from the last year.",
		'Your average shows here after 2 more.'
	]);
	await expect(dots(page)).toHaveCount(3);
	await expect(summary(page)).toHaveCount(0);
	await pickFormat(page, 'Singles');
	await expect(section(page)).toContainText(
		'You have no Singles matches that count in the last year.'
	);
	await expect(section(page).getByRole('button')).toHaveCount(0);
});

for (const [who, path] of [
	['the preview of your own Insights', `${INSIGHTS}?preview=1`],
	["another player's Insights", `/players/${oren.code}/insights`]
]) {
	test(`is not in ${who}, which does not ask for it`, async ({ page }) => {
		const reads = performanceReads(page);
		await page.goto(path);
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		expect(reads).toEqual([]);
	});
}

/** The sections around it, which load on their own. */
async function expectTheRest(page: Page) {
	for (const name of ['Stats', 'How you play', 'When you play', 'Community']) {
		await expect(region(page, name)).toBeVisible();
	}
}

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await failReads(page, 404);
	await page.goto(INSIGHTS);
	await expectTheRest(page);
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText('against your rating');
});

test('a failure leaves the rest as it was, and Try again loads the section', async ({ page }) => {
	await failReads(page, 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText("Your results against your rating didn't load.");
	await expectTheRest(page);
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(summary(page)).toHaveText(DOUBLES);
	await expect(section(page)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`opens its numbers by keyboard, fits and passes axe (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(INSIGHTS);
			await expect(dots(page)).toHaveCount(7);
			const table = section(page).getByRole('table');
			await expect(table).toBeHidden();
			await section(page).locator('summary').focus();
			await page.keyboard.press('Enter');
			await expect(table.getByRole('columnheader')).toHaveText([
				'Date',
				'Predicted',
				'Actual',
				'Difference'
			]);
			await expect(table.getByRole('row').nth(1)).toHaveText(
				/27 Oct 2026\s*46\.3%\s*52\.5%\s*\+6\.2/
			);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
