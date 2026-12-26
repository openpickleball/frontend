import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Highlights" (frontend#799) on your own Insights. Runs against PUBLIC_API_MOCK=all, signed in as
// the made-up player Tamsin Vale. Made-up matches, chances and ratings.

const [tamsin, oren] = ['tamsin', 'oren'].map((key) => PLAYERS.find((p) => p.key === key)!);
const INSIGHTS = `/players/${tamsin.code}/insights`;
const PATH = '/api/v1/me/insights/highlights';
const GAPS = 'Results by opponent strength';

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const section = (page: Page) => region(page, 'Highlights');
const group = (page: Page, name: string) => section(page).getByRole('group', { name, exact: true });
const summary = (page: Page, name: string) => group(page, name).getByTestId('chart-summary');
const upsets = (page: Page, name = 'Upsets you won') =>
	section(page).getByRole('list', { name, exact: true }).getByRole('link');
const pickFormat = (page: Page, name: string) =>
	page.getByTestId('format-picker').getByRole('radio', { name }).click();

const WON_AND_LOST = 'You won 2 upsets, and 1 went to the other team.';

/** Each request for the highlights, from now on. */
function highlightReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.endsWith('/me/insights/highlights')) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of the highlights, from the next page load on, get this status. */
async function failReads(page: Page, status: number, times = Infinity) {
	await page.addInitScript(
		([status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.includes('/me/insights/highlights') || left-- <= 0) return real(input, init);
				return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
			};
		},
		[status, Number.isFinite(times) ? times : null] as const
	);
}

/** Every doubles match compared now had a chance of 25%, so each win of hers is an upset. */
const makeUpsets = (page: Page) =>
	page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) if (match.prediction) match.prediction.winChance = 0.25;
		})
	);

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('comes after Results against your rating and follows the format, with one read per format', async ({
	page
}) => {
	const reads = highlightReads(page);
	await page.goto(INSIGHTS);
	await expect(summary(page, 'Upsets')).toHaveText(WON_AND_LOST);
	await expect(upsets(page)).toHaveText([
		/Oren Quill and Nell Brightwater\s*27 Oct 2026 · Your team's chance was 31\.4%/,
		/25 Oct 2026 · Your team's chance was 34\.2%/
	]);
	await expect(upsets(page, 'Upsets for the other team')).toHaveText([
		/9 Oct 2026 · Your team's chance was 68\.0%/
	]);
	await expect(group(page, 'Best wins').getByRole('link')).toHaveText([
		/27 Oct 2026 · Team rating 3\.55/,
		/25 Oct 2026 · Team rating 3\.48/,
		/17 Sept? 2026 · Team rating 3\.38/,
		/15 Oct 2026 · Team rating 3\.32/,
		/1 Oct 2026 · Team rating 3\.25/
	]);
	await expect(summary(page, GAPS)).toHaveText(
		'Against teams rated 0.1 to 0.3 below yours, your team won 4 of 5 matches with a winner (80.0%).'
	);
	await expect(group(page, GAPS).getByTestId('gap-bar')).toHaveCount(1);
	await expect(section(page)).toContainText("2 more matches that count aren't compared.");
	await expect(section(page).getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	const at = titles.indexOf('Highlights');
	expect(titles.slice(at - 1, at + 2)).toEqual([
		'Results against your rating',
		'Highlights',
		'How you play'
	]);

	await pickFormat(page, 'Singles');
	await expect(group(page, 'Upsets')).toContainText('No upsets in your Singles matches yet.');
	await expect(group(page, 'Best wins').getByRole('link')).toHaveCount(5);
	await expect(group(page, GAPS)).toContainText('You have 8 Singles matches we can compare.');
	await expect(group(page, GAPS).getByTestId('gap-bar')).toHaveCount(0);
	await pickFormat(page, 'Doubles');
	await expect(summary(page, 'Upsets')).toHaveText(WON_AND_LOST);
	expect(reads).toEqual([`${PATH}?format=doubles`, `${PATH}?format=singles`]);
});

test('a row opens its match by a tap, and by keyboard', async ({ page }) => {
	await page.goto(INSIGHTS);
	const best = group(page, 'Best wins').getByRole('link');
	const third = await best.nth(2).getAttribute('href');
	await best.nth(2).tap();
	await expect(page).toHaveURL(third!);

	await page.goto(INSIGHTS);
	await section(page)
		.getByRole('button', { name: /^Pilot rating/ })
		.focus();
	await page.keyboard.press('Tab');
	await expect(upsets(page).first()).toBeFocused();
	await page.keyboard.press('Tab');
	const second = await upsets(page).nth(1).getAttribute('href');
	await expect(upsets(page).nth(1)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(second!);
});

test('Show all adds the rest by keyboard, with focus on the first one it added', async ({
	page
}) => {
	await makeUpsets(page);
	await page.goto(INSIGHTS);
	await expect(summary(page, 'Upsets')).toHaveText('You won 6 upsets.');
	await expect(upsets(page)).toHaveCount(3);
	await upsets(page).last().focus();
	await page.keyboard.press('Tab');
	const button = section(page).getByRole('button', { name: 'Show all upsets you won' });
	await expect(button).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(upsets(page)).toHaveCount(6);
	await expect(upsets(page).nth(3)).toBeFocused();
	await expect(button).toHaveCount(0);
});

test('says what is missing with few matches, with none to compare and with none', async ({
	page
}) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			let kept = 0;
			for (const match of state.matches) {
				if (match.format === 'singles') delete match.prediction;
				else if (match.prediction && ++kept > 3) delete match.prediction;
			}
		})
	);
	await page.goto(INSIGHTS);
	await expect(group(page, 'Best wins')).toContainText('You have 2 Doubles wins we can compare.');
	await expect(group(page, 'Best wins')).toContainText('Your best wins show here after 1 more.');
	await expect(group(page, GAPS)).toContainText('A group gets a bar after 5 matches in it.');
	await pickFormat(page, 'Singles');
	await expect(section(page)).toContainText(
		'None of your Singles matches can be compared right now.'
	);
	await expect(section(page).getByRole('button')).toHaveCount(0);
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) match.status = 'voided';
		})
	);
	await page.reload();
	await expect(section(page)).toContainText('You have no Singles matches that count yet.');
	await expect(section(page).getByRole('button')).toHaveCount(0);
});

for (const [who, path] of [
	['the preview of your own Insights', `${INSIGHTS}?preview=1`],
	["another player's Insights", `/players/${oren.code}/insights`]
]) {
	test(`is not in ${who}, which does not ask for it`, async ({ page }) => {
		const reads = highlightReads(page);
		await page.goto(path);
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		expect(reads).toEqual([]);
	});
}

/** The sections around it, which load on their own. */
async function expectTheRest(page: Page) {
	for (const name of ['Results against your rating', 'How you play', 'When you play']) {
		await expect(region(page, name)).toBeVisible();
	}
}

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await failReads(page, 404);
	await page.goto(INSIGHTS);
	await expectTheRest(page);
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText(/highlights|upset/i);
});

test('a failure leaves the rest as it was, and Try again loads the section', async ({ page }) => {
	await failReads(page, 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText("Your highlights didn't load.");
	await expectTheRest(page);
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(summary(page, 'Upsets')).toHaveText(WON_AND_LOST);
	await expect(section(page)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`opens its numbers by keyboard, fits and passes axe (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await makeUpsets(page);
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(INSIGHTS);
			await expect(upsets(page)).toHaveCount(3);
			const table = section(page).getByRole('table');
			await expect(table).toBeHidden();
			await section(page).locator('summary').focus();
			await page.keyboard.press('Enter');
			await expect(table.getByRole('row')).toHaveText([
				/Opponents\s*Matches\s*Won\s*Lost\s*Share won/,
				/0\.3 or more above\s*1\s*1\s*0\s*-/,
				/0\.1 to 0\.3 above\s*1\s*1\s*0\s*-/,
				/Within 0\.1\s*0\s*0\s*0\s*-/,
				/0\.1 to 0\.3 below\s*5\s*4\s*1\s*80\.0%/,
				/0\.3 or more below\s*0\s*0\s*0\s*-/
			]);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
