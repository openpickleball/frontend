import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { clientNav, openFromNav, savePlayer, signIn, signOut, submitSignIn } from './helpers';

const kit = PLAYERS.find((p) => p.key === 'kit')!;

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale, who plays in
// Zorvale, Quenmarch). The rankings are made-up players from the mock fixtures: Doubles runs past
// the depth of 100, Singles has a few. Quenmarch has enough players to rank; Zorvale has too few.
// Format and Area are in the Filter popover, opened by `openFilter`. Area is always a select there.

type Format = 'Singles' | 'Doubles';
const named = (format: Format, area?: string) => `${format} rankings · ${area ?? 'Everywhere'}`;
const list = (page: Page, format: Format, area?: string) =>
	page.getByRole('list', { name: named(format, area), exact: true });
const rows = (page: Page, format: Format, area?: string) =>
	list(page, format, area).getByRole('listitem');
const title = (page: Page, format: Format, area?: string) =>
	page.getByRole('heading', { level: 2, name: named(format, area), exact: true });
const areaPicker = (page: Page) => page.getByRole('combobox', { name: 'Area' });

/** Opens the Filter popover, which holds Format and Area. Does nothing when it is open. */
async function openFilter(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Filter rankings' });
	if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Filter' }).click();
	await expect(dialog).toBeVisible();
}

/** Closes the Filter popover with Escape, so a tap on a row opens it instead of dismissing the popover. */
async function closeFilter(page: Page) {
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog', { name: 'Filter rankings' })).toHaveCount(0);
}

/** The region and city the next `GET rankings` asks for, as sent. */
function nextRankingArea(page: Page) {
	return page
		.waitForRequest((request) => new URL(request.url()).pathname === '/api/v1/rankings')
		.then((request) => {
			const params = new URL(request.url()).searchParams;
			return { region: params.get('region'), city: params.get('city') };
		});
}

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('opens on Doubles, as demonstration figures, under the one Players title', async ({
		page
	}) => {
		await page.goto('/players');
		await expect(page).toHaveURL(/\/players$/);
		await expect(page).toHaveTitle('Players · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Players');
		await expect(page.getByRole('radio', { name: 'Search' })).toHaveCount(0);
		await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toBeVisible();
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await expect(rows(page, 'Doubles').first()).toContainText(/^\s*1\b/);
		// Her own places to pick from, never a place to type.
		await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
		await openFilter(page);
		await expect(areaPicker(page)).toHaveValue('everywhere');
		// No date of the last replay (owner decision).
		await expect(page.locator('main')).not.toContainText('Updated');
		await expect(
			page.getByRole('button', { name: 'Demonstration, what this means' })
		).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/OPEN (ranking|rating)/i);
		await expect(page.getByRole('link', { name: 'Privacy settings' })).toHaveAttribute(
			'href',
			'/profile/privacy'
		);
	});

	test('shows the search box over the rankings, with no Search | Rankings switch', async ({
		page
	}) => {
		await page.goto('/players');
		await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
		await expect(page.getByRole('radio', { name: 'Search' })).toHaveCount(0);
		await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toBeVisible();
		await expect(title(page, 'Doubles')).toBeVisible();
	});

	test('3 characters replace the rankings with results, and clearing restores the same picks', async ({
		page
	}) => {
		await page.goto('/players');
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await expect(title(page, 'Singles')).toBeVisible();

		const box = page.getByRole('searchbox', { name: 'Name or OPEN Code' });
		// Two characters is not a search: the rankings stay.
		await box.fill('as');
		await expect(title(page, 'Singles')).toBeVisible();
		await box.fill('ashd');
		await expect(page.getByRole('main').getByRole('link', { name: kit.displayName })).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Singles' })).toHaveCount(0);
		await expect(title(page, 'Singles')).toHaveCount(0);
		await expect(page).toHaveURL(/\/players\?format=singles&q=ashd$/);

		await box.fill('');
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test('typing replaces the history entry, and a reload keeps the search', async ({ page }) => {
		await page.goto('/players?format=singles');
		const before = await page.evaluate(() => history.length);
		const box = page.getByRole('searchbox', { name: 'Name or OPEN Code' });
		await box.pressSequentially('ashdown');
		await expect(page).toHaveURL(/\/players\?format=singles&q=ashdown$/);
		expect(await page.evaluate(() => history.length)).toBe(before);
		await page.reload();
		await expect(box).toHaveValue('ashdown');
		await expect(page.getByRole('main').getByRole('link', { name: kit.displayName })).toBeVisible();
	});

	test('Back from a profile opens the same search', async ({ page }) => {
		await page.goto('/players');
		await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill('ashd');
		await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
		await expect(page).toHaveURL(/\/players\/P-/);
		await page.goBack();
		await expect(page).toHaveURL(/\/players\?q=ashd$/);
		await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toHaveValue('ashd');
		await expect(page.getByRole('main').getByRole('link', { name: kit.displayName })).toBeVisible();
	});

	test('/rankings opens Players, keeping the format and area', async ({ page }) => {
		await page.goto('/rankings?format=singles');
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test('the old ?view=rankings address opens Players and drops the view', async ({ page }) => {
		await page.goto('/players?view=rankings&format=singles');
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toBeVisible();
	});

	test('switches to Singles and back, keeping the format in the address', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(rows(page, 'Singles').first()).toBeVisible();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeFocused();
		await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await expect(page).toHaveURL(/\/players$/);
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('pages with Show more to the end of the ranking', async ({ page }) => {
		await page.goto('/players');
		const more = page.getByRole('button', { name: 'Show more' });
		for (const count of [50, 75, 100]) {
			await more.click();
			await expect(rows(page, 'Doubles')).toHaveCount(count);
			await expect(
				rows(page, 'Doubles')
					.nth(count - 25)
					.getByRole('link')
			).toBeFocused();
		}
		await expect(more).toHaveCount(0);
		await expect(page.getByText('Rankings list at most the top 100 players.')).toBeVisible();
	});

	test('Back from a profile keeps a pick made on the page', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await closeFilter(page);
		await rows(page, 'Singles').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		await page.goBack();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test("the profile's back link goes to Players, and the back button keeps the format", async ({
		page
	}) => {
		await page.goto('/players');
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await closeFilter(page);
		await rows(page, 'Singles').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		const back = page.locator('main').getByRole('link', { name: 'Players', exact: true });
		await expect(back).toHaveAttribute('href', '/players');
		await page.goBack();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
	});

	test('opens a profile from Doubles, and Back keeps the list', async ({ page }) => {
		await page.goto('/players');
		const first = rows(page, 'Doubles').first();
		const name = (await first.locator('[data-slot=item-title]').textContent())!.trim();
		const meter = await first
			.getByRole('img', { name: /^Reliability: / })
			.getAttribute('aria-label');
		await first.getByRole('link').click();
		await expect(page).toHaveURL(/\/players\/P-/);
		// A made-up ranking player's profile opens, with the reliability the row showed.
		await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
		await expect(page.getByRole('img', { name: meter! }).first()).toBeVisible();
		await expect(page.getByText("We couldn't find this page")).toHaveCount(0);
		await page.goBack();
		await expect(page).toHaveURL(/\/players$/);
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('follows the address when the nav opens Rankings again', async ({ page }) => {
		await page.goto('/players');
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles$/);

		await page.goto('/players');
		await expect(page).toHaveURL(/\/players$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
		await expect(rows(page, 'Doubles')).toHaveCount(25);

		// Back and Forward move the page with the address.
		await page.goBack();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(title(page, 'Singles')).toBeVisible();
		await page.goForward();
		await expect(page).toHaveURL(/\/players$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
	});

	test('picks her own region, then her own city, sending each as the backend holds it', async ({
		page
	}) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await openFilter(page);
		const area = areaPicker(page);
		await expect(area.getByRole('option')).toHaveText(['Everywhere', 'Quenmarch', 'Zorvale']);

		let asked = nextRankingArea(page);
		await area.selectOption({ label: 'Quenmarch' });
		expect(await asked).toEqual({ region: 'Quenmarch', city: null });
		await expect(page).toHaveURL(/\/players\?area=region$/);
		await expect(title(page, 'Doubles', 'Quenmarch')).toBeVisible();
		await expect(rows(page, 'Doubles', 'Quenmarch').first()).toBeVisible();

		asked = nextRankingArea(page);
		await area.selectOption({ label: 'Zorvale' });
		expect(await asked).toEqual({ region: 'Quenmarch', city: 'Zorvale' });
		await expect(page).toHaveURL(/\/players\?area=city$/);
		await expect(title(page, 'Doubles', 'Zorvale')).toBeVisible();
	});

	test('says when her city has too few players, and goes back to everywhere', async ({ page }) => {
		await page.goto('/players?area=city');
		await expect(title(page, 'Doubles', 'Zorvale')).toBeVisible();
		await expect(page.getByText('Too few players in this area to rank them.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Demonstration, what this means' })).toHaveCount(
			0
		);
		await page.getByRole('button', { name: 'Show everywhere' }).click();
		await expect(page).toHaveURL(/\/players$/);
		await openFilter(page);
		await expect(areaPicker(page)).toHaveValue('everywhere');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('picks the area by keyboard', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Doubles' }).focus();
		await page.keyboard.press('Tab');
		await openFilter(page);
		await expect(areaPicker(page)).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(page).toHaveURL(/\/players\?area=region$/);
		await expect(title(page, 'Doubles', 'Quenmarch')).toBeVisible();
		await openFilter(page);
		await expect(areaPicker(page)).toBeFocused();
	});

	test('Back from a profile keeps the format and area', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await openFilter(page);
		await areaPicker(page).selectOption({ label: 'Quenmarch' });
		await expect(page).toHaveURL(/\/players\?area=region$/);
		await closeFilter(page);
		await rows(page, 'Doubles', 'Quenmarch').first().getByRole('link').click();
		await expect(page).toHaveURL(/\/players\//);
		await page.goBack();
		await expect(page).toHaveURL(/\/players\?area=region$/);
		await openFilter(page);
		await expect(areaPicker(page)).toHaveValue('region');
		await expect(title(page, 'Doubles', 'Quenmarch')).toBeVisible();

		// A reload keeps it too, and Singles keeps the area.
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/\/players\?format=singles&area=region$/);
		await page.reload();
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await openFilter(page);
		await expect(areaPicker(page)).toHaveValue('region');
		await expect(title(page, 'Singles', 'Quenmarch')).toBeVisible();
	});

	test('offers the place she saves on Profile details', async ({ page }) => {
		await page.goto('/profile/details');
		const city = page.getByRole('combobox', { name: 'City' });
		await city.fill('Riv');
		await page.getByRole('option', { name: 'Riverbend, Ohio, United States' }).click();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Saved')).toBeVisible();
		await page.goto('/players');
		await openFilter(page);
		await expect(areaPicker(page).getByRole('option')).toHaveText([
			'Everywhere',
			'Ohio',
			'Riverbend'
		]);
	});

	test('an old link with an area shows the format everywhere', async ({ page }) => {
		await page.goto('/players?format=singles&region=Quenmarch&city=Zorvale');
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(rows(page, 'Singles').first()).toBeVisible();
	});

	test('reloads on the pick in the address', async ({ page }) => {
		await page.goto('/players');
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(page).toHaveURL(/format=singles$/);
		await page.reload();
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect(rows(page, 'Singles').first()).toBeVisible();
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`the lists and a too-small area have no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/players');
			await expect(rows(page, 'Doubles')).toHaveCount(25);
			const axe = () =>
				new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
			expect((await axe()).violations).toEqual([]);
			await page.goto('/players?format=singles');
			await expect(rows(page, 'Singles').first()).toBeVisible();
			expect((await axe()).violations).toEqual([]);
			await page.goto('/players?area=region');
			await expect(rows(page, 'Doubles', 'Quenmarch').first()).toBeVisible();
			expect((await axe()).violations).toEqual([]);
			await page.goto('/players?area=city');
			await expect(page.getByText('Too few players in this area to rank them.')).toBeVisible();
			expect((await axe()).violations).toEqual([]);
		});
	}
});

test.describe('at 320px', () => {
	test.use({ viewport: { width: 320, height: 720 } });
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('keeps each reliability meter on one line inside its row', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		const meters = list(page, 'Doubles').getByRole('img', { name: /^Reliability: / });
		await expect(meters.filter({ hasText: 'Building' }).first()).toBeVisible();
		const boxes = await meters.evaluateAll((all) =>
			all.map((meter) => {
				const box = meter.getBoundingClientRect();
				const row = meter.closest('li')!.getBoundingClientRect();
				return { height: box.height, right: box.right, rowRight: row.right };
			})
		);
		for (const box of boxes) {
			// One line of text-sm: "Building" never wraps under the ring.
			expect(box.height).toBeLessThanOrEqual(24);
			expect(box.right).toBeLessThanOrEqual(box.rowRight);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});

	for (const scheme of ['dark', 'light'] as const) {
		test(`fits the Area select, an area list and a too-small area (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			const fits = async () => {
				await openFilter(page);
				const box = await areaPicker(page).boundingBox();
				expect(box!.x + box!.width).toBeLessThanOrEqual(320);
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					320
				);
			};
			await page.goto('/players?area=region');
			await expect(rows(page, 'Doubles', 'Quenmarch').first()).toBeVisible();
			await fits();
			await page.goto('/players?area=city');
			await expect(page.getByText('Too few players in this area to rank them.')).toBeVisible();
			await fits();
		});
	}
});

test.describe('a player with no region', () => {
	// Nell Brightwater plays in Brindlequay but gave no region, so there is no area to pick.
	test.beforeEach(({ page }) => signIn(page, 'nell@example.com', MOCK_PASSWORD));

	test('has no Area picker, and reads an area in the address as everywhere', async ({ page }) => {
		const asked = nextRankingArea(page);
		await page.goto('/players?format=singles&area=city');
		await expect(page).toHaveURL(/\/players\?format=singles$/);
		expect(await asked).toEqual({ region: null, city: null });
		await expect(title(page, 'Singles')).toBeVisible();
		await expect(rows(page, 'Singles').first()).toBeVisible();
		await openFilter(page);
		await expect(page.getByTestId('area-picker')).toHaveCount(0);
	});
});

test.describe('at 1280px', () => {
	test.use({ viewport: { width: 1280, height: 800 } });
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('the side nav link opens Doubles from a pick', async ({ page }) => {
		await page.goto('/players?format=singles');
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await page.goto('/players');
		await expect(page).toHaveURL(/\/players$/);
		await openFilter(page);
		await expect(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(title(page, 'Doubles')).toBeVisible();
	});
});

// frontend#861.
test.describe('returning from a player', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

	/** The restored position can be a few pixels off, where a row's height rounds. */
	async function expectScrolledTo(page: Page, y: number) {
		await expect.poll(async () => Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(8);
	}

	/** Counts the reads of the rankings from now on. */
	function countReads(page: Page) {
		let reads = 0;
		page.on('request', (request) => {
			if (new URL(request.url()).pathname === '/api/v1/rankings') reads++;
		});
		return () => reads;
	}

	/** Loads 50 rows and opens row 41. Returns where the page was scrolled to. */
	async function openRow41(page: Page) {
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect(rows(page, 'Doubles')).toHaveCount(50);
		const row = rows(page, 'Doubles').nth(40);
		await row.evaluate((element) => element.scrollIntoView({ block: 'center' }));
		const y = await scrollY(page);
		expect(y).toBeGreaterThan(1000);
		await row.click();
		await expect(page).toHaveURL(/\/players\/P-/);
		return y;
	}

	test('Back and Forward show the same rows at the same place, with no new read', async ({
		page
	}) => {
		await openFromNav(page, 'Players');
		const y = await openRow41(page);
		const reads = countReads(page);

		await page.goBack();
		await expect(rows(page, 'Doubles')).toHaveCount(50);
		await expectScrolledTo(page, y);
		expect(reads()).toBe(0);

		// Forward to the rankings, from the page before them.
		await page.goBack();
		await expect(page).toHaveURL(/\/$/);
		await page.goForward();
		await expect(rows(page, 'Doubles')).toHaveCount(50);
		await expectScrolledTo(page, y);
		expect(reads()).toBe(0);
	});

	test('each entry comes back with its own rows, and the nav starts at the top', async ({
		page
	}) => {
		await page.goto('/players');
		const y = await openRow41(page);
		await clientNav(page, '/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		expect(await scrollY(page)).toBe(0);

		// Back to the profile, then to the first visit.
		await page.goBack();
		await expect(page).toHaveURL(/\/players\/P-/);
		await page.goBack();
		await expect(rows(page, 'Doubles')).toHaveCount(50);
		await expectScrolledTo(page, y);
	});

	test('another format starts at the top, on its first page', async ({ page }) => {
		await page.goto('/players');
		await openRow41(page);
		await page.goBack();
		await expect(rows(page, 'Doubles')).toHaveCount(50);
		await openFilter(page);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect(title(page, 'Singles')).toBeInViewport();
		await openFilter(page);
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await expect(title(page, 'Doubles')).toBeInViewport();
	});

	test('a reload reads the first page again', async ({ page }) => {
		await page.goto('/players');
		await openRow41(page);
		await page.reload();
		await page.goBack();
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('keeps no player in the browser storage', async ({ page }) => {
		await page.goto('/players');
		const name = (await rows(page, 'Doubles').first().getByRole('link').textContent())!;
		await openRow41(page);
		// A reload writes what SvelteKit keeps for each entry to session storage.
		await page.reload();
		const stored = await page.evaluate(() =>
			JSON.stringify(sessionStorage.getItem('sveltekit:navigation-snapshot'))
		);
		expect(stored).toContain('rankings');
		const code = await page.evaluate(() => location.pathname.split('/').pop()!);
		expect(stored).not.toContain(code);
		expect(stored).not.toContain(name.trim());
	});

	test('a change on Profile visibility reads the rankings again', async ({ page }) => {
		await page.goto('/players');
		await expect(rows(page, 'Doubles')).toHaveCount(25);
		await page.getByRole('link', { name: 'Privacy settings' }).click();
		const main = page.getByRole('switch', { name: 'Appear in rankings', exact: true });
		await savePlayer(page, () => main.click());
		const read = nextRankingArea(page);
		await page.goBack();
		await read;
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('after a sign out, the kept rows are gone', async ({ page }) => {
		await page.goto('/players');
		await openRow41(page);
		await signOut(page);
		await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached();
		const read = nextRankingArea(page);
		await openFromNav(page, 'Players');
		await read;
		await expect(rows(page, 'Doubles')).toHaveCount(25);
	});

	test('search results come back at the same place', async ({ page }) => {
		// The made-up ranking players start out of the search. Let it find them, for a long list.
		await page.evaluate(() =>
			window.__openMock!.edit((state) => {
				for (const player of state.players) player.privacy.search_visibility = 'signed_in';
			})
		);
		await page.goto('/players?q=wren');
		const results = page.getByRole('main').getByRole('listitem');
		await expect(results.first()).toBeVisible();
		await results.last().evaluate((element) => element.scrollIntoView({ block: 'center' }));
		const y = await scrollY(page);
		// Further than the page scrolls before the results are back.
		expect(y).toBeGreaterThan(300);
		await results.last().click();
		await expect(page).toHaveURL(/\/players\/P-/);
		await page.goBack();
		await expect(results.first()).toBeVisible();
		await expectScrolledTo(page, y);
	});
});

test('a signed-out visit goes to sign in', async ({ page }) => {
	await page.goto('/players?format=singles');
	await expect(page).toHaveURL(/\/account\/login\?next=/);
});
