import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Match map" (frontend#920) on your own Insights. Runs against PUBLIC_API_MOCK=all, signed in as
// the made-up player Tamsin Vale. Made-up matches and ratings.

const [tamsin, oren] = ['tamsin', 'oren'].map((key) => PLAYERS.find((p) => p.key === key)!);
const INSIGHTS = `/players/${tamsin.code}/insights`;
const PATH = '/api/v1/me/insights/match-map';

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const section = (page: Page) => region(page, 'Match map');
const summary = (page: Page) => section(page).getByTestId('chart-summary');
const marks = (page: Page) => section(page).getByTestId('map-mark');
const spot = (page: Page) => section(page).getByRole('list', { name: '2 matches at this spot' });
const pickFormat = (page: Page, name: string) =>
	page.getByTestId('format-picker').getByRole('radio', { name }).click();

const DOUBLES = '7 Doubles matches, against teams rated 3.17 to 3.55.';
const SINGLES = '8 Singles matches, against players rated 2.45 to 3.42.';

/** Each request for the map and for the rating history, from now on. */
function readsOf(page: Page, end: string): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.endsWith(end)) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of `end`, from the next page load on, get this status. */
async function failReads(page: Page, end: string, status: number, times = Infinity) {
	await page.addInitScript(
		([end, status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.includes(end) || left-- <= 0) return real(input, init);
				return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
			};
		},
		[end, status, Number.isFinite(times) ? times : null] as const
	);
}

/** Puts the last two doubles matches on the map at one spot: the same day and other team's rating. */
const overlap = (page: Page) =>
	page.evaluate(() =>
		window.__openMock!.edit((state) => {
			const [one, other] = ['2026-10-25', '2026-10-27'].map((day) =>
				state.matches.find((match) => match.format === 'doubles' && match.playedOn === day)!
			);
			other.playedOn = one.playedOn;
			other.prediction!.opponentRating = one.prediction!.opponentRating;
		})
	);

/** Where mark `index` is in the chart. */
const placeOf = (page: Page, index: number) =>
	marks(page)
		.nth(index)
		.evaluate((mark) => {
			const target = mark.querySelector('circle[r="12"]')!;
			return { x: Number(target.getAttribute('cx')), y: Number(target.getAttribute('cy')) };
		});
const chart = (page: Page) => section(page).getByTestId('map-chart').getByRole('group');

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('comes after Highlights and follows the format, with one read per format', async ({
	page
}) => {
	const reads = readsOf(page, '/me/insights/match-map');
	const history = readsOf(page, '/rating-history');
	await page.goto(INSIGHTS);
	await expect(summary(page)).toHaveText(DOUBLES);
	await expect(marks(page)).toHaveCount(7);
	await expect(section(page).getByTestId('map-line').locator('path')).toHaveCount(1);
	await expect(
		section(page).getByTestId('chart-key').getByRole('listitem', { includeHidden: true })
	).toHaveText(['Won', 'Lost', 'Your rating']);
	await expect(section(page).getByTestId('map-left-out')).toHaveText(
		/^2 more matches that count aren't on the map\./
	);
	await expect(section(page).getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	const at = titles.indexOf('Match map');
	expect(titles.slice(at - 1, at + 2)).toEqual(['Highlights', 'Match map', 'How you play']);

	await pickFormat(page, 'Singles');
	await expect(summary(page)).toHaveText(SINGLES);
	await expect(marks(page)).toHaveCount(8);
	await pickFormat(page, 'Doubles');
	await expect(summary(page)).toHaveText(DOUBLES);
	expect(reads).toEqual([`${PATH}?format=doubles`, `${PATH}?format=singles`]);
	// The line uses the history the page has.
	expect(history).toHaveLength(1);
});

test('a mark opens its match by keyboard, from one tab stop, where marks overlap too', async ({
	page
}) => {
	await overlap(page);
	await page.goto(INSIGHTS);
	await expect(marks(page)).toHaveCount(7);
	await section(page)
		.getByRole('button', { name: /^Pilot rating/ })
		.focus();
	await page.keyboard.press('Tab');
	await expect(marks(page).last()).toBeFocused();
	await expect(marks(page).last()).toHaveAccessibleName(
		/^\d+ Oct 2026: Won, other team rated 3\.\d\d$/
	);
	await page.keyboard.press('ArrowLeft');
	await expect(marks(page).nth(5)).toBeFocused();
	await expect(section(page).getByTestId('chart-tooltip')).toContainText("other team's rating");
	const match = await marks(page).nth(5).getAttribute('href');
	await page.keyboard.press('Tab');
	await expect(section(page).locator('summary')).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(match!);
});

test('a tap on a mark that stands alone opens its match', async ({ page }) => {
	await page.goto(INSIGHTS);
	await expect(marks(page)).toHaveCount(7);
	await chart(page).scrollIntoViewIfNeeded();
	const match = await marks(page).first().getAttribute('href');
	await chart(page).tap({ position: await placeOf(page, 0) });
	await expect(page).toHaveURL(match!);
});

for (const how of ['tap', 'click'] as const) {
	test(`a ${how} where marks overlap lists the matches, each a link to its match`, async ({
		page
	}) => {
		await overlap(page);
		await page.goto(INSIGHTS);
		await expect(marks(page)).toHaveCount(7);
		await chart(page).scrollIntoViewIfNeeded();
		await chart(page)[how]({ position: await placeOf(page, 6) });
		const links = spot(page).getByRole('link');
		await expect(links).toHaveCount(2);
		await expect(page).toHaveURL(INSIGHTS);
		await expect(links.first()).toBeInViewport({ ratio: 1 });
		await expect(section(page).getByRole('status')).toHaveText('2 matches at this spot');
		for (const link of await links.all()) {
			expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		}
		await expectNoAxeViolations(page, { settle: 'finite' });

		// A format pick clears the list.
		await pickFormat(page, 'Singles');
		await expect(summary(page)).toHaveText(SINGLES);
		await expect(spot(page)).toHaveCount(0);
		await pickFormat(page, 'Doubles');
		await expect(summary(page)).toHaveText(DOUBLES.replace('3.55', '3.48'));
		await expect(spot(page)).toHaveCount(0);

		await chart(page)[how]({ position: await placeOf(page, 6) });
		const match = await links.last().getAttribute('href');
		await links.last()[how]();
		await expect(page).toHaveURL(match!);
	});
}

test('a click with a key held opens the nearest match in a new tab, where marks overlap too', async ({
	page,
	context
}) => {
	await overlap(page);
	await page.goto(INSIGHTS);
	await expect(marks(page)).toHaveCount(7);
	const opened = context.waitForEvent('page');
	await chart(page).click({ position: await placeOf(page, 6), modifiers: ['ControlOrMeta'] });
	await expect(await opened).toHaveURL(/\/matches\/M-/);
	await expect(spot(page)).toHaveCount(0);
	await expect(page).toHaveURL(INSIGHTS);
});

test('says what is missing with too few matches, and with none', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			// One of the matches kept is with an inactive player, so it is only counted.
			let kept = 0;
			for (const match of state.matches) {
				if (match.format === 'singles') delete match.prediction;
				else if (match.prediction && ++kept > 4) delete match.prediction;
			}
		})
	);
	await page.goto(INSIGHTS);
	await expect(section(page).getByTestId('chart-unlock').getByRole('paragraph')).toHaveText([
		'You have 3 Doubles matches with ratings.',
		'Your map shows here after 2 more.'
	]);
	await expect(section(page).getByTestId('map-left-out')).toHaveText(/^6 more matches that count/);
	await expect(marks(page)).toHaveCount(0);
	await pickFormat(page, 'Singles');
	await expect(section(page)).toContainText('You have no Singles matches with ratings yet.');
	await expect(section(page).getByTestId('map-left-out')).toHaveText(/^8 matches that count/);
	await expect(section(page).getByRole('button')).toHaveCount(0);
});

for (const [who, path] of [
	['the preview of your own Insights', `${INSIGHTS}?preview=1`],
	["another player's Insights", `/players/${oren.code}/insights`]
]) {
	test(`is not in ${who}, which does not ask for it`, async ({ page }) => {
		const reads = readsOf(page, '/me/insights/match-map');
		await page.goto(path);
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		expect(reads).toEqual([]);
	});
}

/** The sections around it, which load on their own. */
async function expectTheRest(page: Page) {
	for (const name of ['Highlights', 'How you play', 'When you play']) {
		await expect(region(page, name)).toBeVisible();
	}
}

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await failReads(page, '/me/insights/match-map', 404);
	await page.goto(INSIGHTS);
	await expectTheRest(page);
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText(/match map/i);
});

test('a failure leaves the rest as it was, and Try again loads the section', async ({ page }) => {
	await failReads(page, '/me/insights/match-map', 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText("Your match map didn't load.");
	await expectTheRest(page);
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(summary(page)).toHaveText(DOUBLES);
	await expect(section(page)).toBeFocused();
});

test('a failed rating history leaves only the line out', async ({ page }) => {
	await failReads(page, '/rating-history', 500);
	await page.goto(INSIGHTS);
	await expect(marks(page)).toHaveCount(7);
	await expect(section(page).getByTestId('map-line').locator('path')).toHaveCount(0);
	await expect(section(page)).not.toContainText('Your rating');
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`opens its numbers by keyboard, fits and passes axe (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(INSIGHTS);
			await expect(marks(page)).toHaveCount(7);
			const table = section(page).getByRole('table');
			await expect(table).toBeHidden();
			await section(page).locator('summary').focus();
			await page.keyboard.press('Enter');
			await expect(table.getByRole('columnheader')).toHaveText([
				'Date',
				'Result',
				"Other team's rating"
			]);
			await expect(table.getByRole('row')).toHaveCount(8);
			await expect(table.getByRole('row').nth(1)).toHaveText(/27 Oct 2026\s*Won\s*3\.55/);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
