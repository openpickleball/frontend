import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// Your age group and division in "Where you stand" (frontend#1001), on your own Insights only. Runs
// against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale: she has a percentile and
// two standings in Doubles, and neither in Singles. Made-up numbers.

const [tamsin, oren] = ['tamsin', 'oren'].map((key) => PLAYERS.find((p) => p.key === key)!);
const INSIGHTS = `/players/${tamsin.code}/insights`;
const SINGLES = `${INSIGHTS}?format=singles`;
const PATH = '/api/v1/me/insights/group-standing';

const section = (page: Page) => page.getByRole('region', { name: 'Where you stand', exact: true });
const group = (page: Page, name: string) => section(page).getByRole('group', { name, exact: true });
const bar = (page: Page) => page.getByTestId('player-standing');
const label = (page: Page) => section(page).getByRole('button', { name: /^Pilot rating/ });
const again = (page: Page) => section(page).getByRole('button', { name: 'Try again' });
const pickFormat = (page: Page, name: string) =>
	page.getByTestId('format-picker').getByRole('radio', { name }).click();
const chart = (page: Page) => page.getByTestId('player-rating-history');

const AGE = 'Your doubles rating is around or below the middle of the 30 to 39 age group.';
const DIVISION = "Your doubles rating is in the top half of the women's division.";
const NOT_SETTLED = 'You need a settled singles rating to see this.';
const FAILED = "Your age group and division didn't load.";

/** Each request for the groups, from now on. */
function readsOf(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.includes('group-standing')) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of the groups, from the next page load on, get this status. */
async function failReads(page: Page, status: number, times = Infinity) {
	await page.addInitScript(
		([path, status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.includes(path) || left-- <= 0) return real(input, init);
				return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
			};
		},
		[PATH, status, Number.isFinite(times) ? times : null] as const
	);
}

/** The reads of the groups never get an answer. */
const holdReads = (page: Page) =>
	page.addInitScript((path) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			return url.includes(path) ? new Promise<Response>(() => {}) : real(input, init);
		};
	}, PATH);

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('shows both groups under the bar and follows the format, with one read per format', async ({
	page
}) => {
	const reads = readsOf(page);
	await page.goto(INSIGHTS);
	await expect(group(page, 'In your age group')).toContainText(AGE);
	await expect(group(page, 'In your division')).toContainText(DIVISION);
	await expect(section(page).getByText('Compared with the chart of 1 Dec 2026.')).toHaveCount(2);
	await expect(section(page).getByRole('heading', { level: 3 })).toHaveText([
		'Among ranked players',
		'In your age group',
		'In your division'
	]);
	await expect(section(page).getByText(/^These compare your rating now/)).toBeVisible();
	await expect(label(page)).toHaveCount(1);

	await pickFormat(page, 'Singles');
	await expect(group(page, 'In your age group and division')).toContainText(NOT_SETTLED);
	await expect(section(page).getByRole('heading', { level: 3 })).toHaveCount(1);
	await expect(bar(page)).toHaveCount(0);
	await expect(section(page).getByRole('link', { name: 'Rankings' })).toHaveCount(0);
	await expect(label(page)).toHaveCount(0);

	await pickFormat(page, 'Doubles');
	await expect(group(page, 'In your division')).toContainText(DIVISION);
	await expect(bar(page)).toBeVisible();
	expect(reads).toEqual([`${PATH}?rating_format=doubles`, `${PATH}?rating_format=singles`]);
});

test("asks nothing on another player's Insights, in your preview, on Home or a profile", async ({
	page
}) => {
	const reads = readsOf(page);
	for (const path of [`/players/${oren.code}/insights`, `${INSIGHTS}?preview=1`]) {
		await page.goto(path);
		await expect(chart(page)).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: 'Where you stand' })).toHaveCount(0);
	}
	for (const path of ['/', `/players/${oren.code}`]) {
		await page.goto(path);
		await expect(page.getByTestId('ratings')).toBeVisible();
		await page.waitForLoadState('networkidle');
	}
	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: /^Hello/ })).toBeVisible();
	await page.waitForLoadState('networkidle');
	expect(reads).toEqual([]);
	// The same listener hears the read on your own page.
	await page.goto(INSIGHTS);
	await expect.poll(() => reads).toEqual([`${PATH}?rating_format=doubles`]);
});

test('keeps nothing of the answer in the address, the storage or the console', async ({ page }) => {
	const logged: string[] = [];
	page.on('console', (message) => {
		// The mocks log every request and answer themselves.
		if (!/^(\[MSW\]|Request |Response |Handler: )/.test(message.text()))
			logged.push(message.text());
	});
	await page.goto(INSIGHTS);
	await expect(group(page, 'In your age group')).toContainText(AGE);
	await expect(page).toHaveURL(INSIGHTS);
	const kept = await page.evaluate(async () =>
		JSON.stringify([
			{ ...localStorage },
			{ ...sessionStorage },
			history.state,
			(await indexedDB.databases()).map((one) => one.name),
			await caches.keys()
		])
	);
	for (const part of ['middle_or_below', 'group-standing', 'groupStanding', AGE]) {
		expect(kept).not.toContain(part);
		expect(logged.join('\n')).not.toContain(part);
	}
});

test('a backend without it leaves the bar as it was, and nothing on Singles', async ({ page }) => {
	await failReads(page, 404);
	await page.goto(INSIGHTS);
	await expect(bar(page)).toBeVisible();
	await expect(section(page).getByRole('status')).toHaveCount(0);
	await expect(section(page).getByRole('heading', { level: 3 })).toHaveCount(0);
	await expect(section(page).getByRole('alert')).toHaveCount(0);
	await expect(section(page).getByRole('link', { name: 'Rankings' })).toBeVisible();
	await pickFormat(page, 'Singles');
	await expect(page.getByRole('heading', { name: 'Where you stand' })).toHaveCount(0);
	await expect(page.getByText(FAILED)).toHaveCount(0);
});

test('a failure keeps the bar, and Try again by keyboard shows the groups', async ({ page }) => {
	await failReads(page, 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page).getByText(FAILED)).toBeVisible();
	await expect(bar(page)).toBeVisible();
	// Down from the numbers under the bar, as with Tab.
	await section(page).locator('summary').focus();
	await page.keyboard.press('Tab');
	await expect(again(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(group(page, 'In your division')).toContainText(DIVISION);
	await expect(section(page)).toBeFocused();
});

test('Try again on Singles that gets a 404 puts focus on the page title', async ({ page }) => {
	await page.addInitScript((path) => {
		const real = window.fetch;
		let asked = 0;
		window.fetch = async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			if (!url.includes(path)) return real(input, init);
			const status = asked++ === 0 ? 500 : 404;
			return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
		};
	}, PATH);
	await page.goto(SINGLES);
	await expect(section(page).getByText(FAILED)).toBeVisible();
	await again(page).focus();
	await page.keyboard.press('Enter');
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

// Each state, with what shows once it is there.
const STATES: [string, string, ((page: Page) => Promise<unknown>) | null, string][] = [
	['two standings', INSIGHTS, null, DIVISION],
	['one reason', SINGLES, null, NOT_SETTLED],
	['loading', INSIGHTS, holdReads, 'Loading your age group and division…'],
	['a failure', INSIGHTS, (page) => failReads(page, 500), FAILED],
	['a failure with no bar', SINGLES, (page) => failReads(page, 500), FAILED]
];

for (const [name, path, prepare, text] of STATES) {
	for (const colorScheme of ['light', 'dark'] as const) {
		test(`${name}: no accessibility problems, and fits at 200% text (${colorScheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width: 320, height: 800 });
			await prepare?.(page);
			await page.goto(path);
			await expect(section(page).getByText(text)).toBeVisible();
			await expectNoAxeViolations(page, { include: 'section:first-of-type' });
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expectNoSidewaysScroll(page);
		});
	}
}
