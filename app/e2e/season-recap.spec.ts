import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// The season recap (frontend#807) and the way in on your own Insights. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale, an adult. The mock's matches are
// all in 2026, so every test fixes the clock, or it would fail in 2027.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const INSIGHTS = `/players/${tamsin.code}/insights`;
const RECAP = `${INSIGHTS}/recap`;

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const figures = (page: Page) => page.getByTestId('recap-figures').getByRole('listitem');
const year = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const wayIn = (page: Page) => region(page, 'Season recap');
const anyShare = (page: Page) => page.getByRole('button', { name: /^Share your/ });

/** The year of each request for a recap, from now on. */
function recapReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname.endsWith('/me/insights/recap')) reads.push(url.searchParams.get('year') ?? '');
	});
	return reads;
}

const stored = (rating: number, reliability_level: string) => ({
	rating,
	reliability: 41,
	reliability_level,
	established: false,
	provisional: false,
	official: true,
	demonstration: true,
	spec_version: '1.0.0rc1',
	recorded_at: '2026-11-17T21:00:00Z'
});

/** A made-up full recap, with both formats and the widest numbers: more than the mock's fixtures have. */
const FULL = {
	state: 'ready',
	minimum: 5,
	needed: 0,
	matches_played: 123,
	days_played: 88,
	best_win_streak: 12,
	close_games: { won: 28, lost: 28 },
	partner: { matches_together: 108, doubles_matches: 118 },
	ratings: [
		{
			rating_format: 'singles',
			first_rated: true,
			before: stored(2.88, 'new'),
			after: stored(3.08, 'building')
		},
		{
			rating_format: 'doubles',
			first_rated: false,
			before: stored(3.88, 'building'),
			after: stored(3.8, 'reliable')
		}
	]
};

/** Every recap read from the next page load on gets this answer, with the year asked for. */
async function answerRecap(page: Page, answer: object) {
	await page.addInitScript((body) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (!url.pathname.endsWith('/me/insights/recap')) return real(input, init);
			return Response.json({ year: Number(url.searchParams.get('year')), ...body });
		};
	}, answer);
}

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('opens from your own Insights, and the trail goes back with the format', async ({ page }) => {
	const reads = recapReads(page);
	await page.goto(`${INSIGHTS}?format=singles`);
	await expect(wayIn(page)).toContainText('Your 2026 so far, in numbers.');
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	expect(titles.slice(-4)).toEqual([
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);
	expect(reads).toEqual(['2026']);

	await wayIn(page).getByRole('link', { name: 'See your recap' }).click();
	await expect(page).toHaveURL(`${RECAP}?year=2026&format=singles`);
	await expect(page).toHaveTitle('Season recap · Tamsin Vale · OPEN Pickleball');
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: 'Insights' })
		.click();
	await expect(page).toHaveURL(`${INSIGHTS}?format=singles`);
});

test('shows the figures and the ratings of the year', async ({ page }) => {
	await page.goto(RECAP);
	await expect(region(page, 'Your 2026 so far')).toBeVisible();
	// Her 17 counted matches: 9 in doubles and 8 in singles, as on Insights.
	await expect(figures(page)).toHaveText([
		/^\s*17\s+matches played\s*$/,
		/^\s*17\s+days played\s*$/,
		/^\s*\d+\s+wins in your best run\s*$/,
		/^\s*9 of 13\s+close games won\s*$/,
		/^\s*\d of 9\s+doubles matches with your most frequent partner\s*$/
	]);
	const ratings = region(page, 'Your ratings in 2026');
	await expect(ratings.getByRole('listitem')).toHaveCount(1);
	await expect(ratings.getByRole('term')).toHaveText(['First in 2026', 'Latest in 2026']);
	await expect(ratings.getByRole('definition')).toHaveText([
		/3\.30\s+Building/,
		/3\.41\s+Reliable/
	]);
	await expect(page.getByRole('button', { name: /^Demonstration/ })).toHaveCount(1);
});

test('the year switcher changes the page and the address, with no new history entry', async ({
	page
}) => {
	const reads = recapReads(page);
	await page.goto('/');
	await page.goto(`${RECAP}?year=2026&format=singles`);
	await expect(figures(page).first()).toBeVisible();
	await year(page, '2025').click();
	await expect(region(page, 'Your 2025')).toContainText(
		'You have no matches that count in 2025. A recap needs 5 matches.'
	);
	await expect(page).toHaveURL(`${RECAP}?year=2025&format=singles`);
	await expect(region(page, 'Your 2025').getByRole('link')).toHaveCount(0);
	expect(reads).toEqual(['2026', '2025']);

	await page.reload();
	await expect(year(page, '2025')).toBeChecked();
	await expect(region(page, 'Your 2025')).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
});

test('any other year in the address shows this year', async ({ page }) => {
	const reads = recapReads(page);
	for (const query of ['', '?year=2019', '?year=soon']) {
		await page.goto(`${RECAP}${query}`);
		await expect(year(page, '2026')).toBeChecked();
		await expect(region(page, 'Your 2026 so far')).toBeVisible();
	}
	await expect.poll(() => reads).toEqual(['2026', '2026', '2026']);
});

test("another player's page and the preview go to Insights and ask for no recap", async ({
	page
}) => {
	const reads = recapReads(page);
	for (const [from, to] of [
		[
			`/players/${oren.code}/insights/recap?format=singles`,
			`/players/${oren.code}/insights?format=singles`
		],
		[`${RECAP}?year=2025&preview=1`, `${INSIGHTS}?preview=1`]
	]) {
		await page.goto(from);
		await expect(page).toHaveURL(to);
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(page.getByTestId('rating-chart')).toBeVisible();
		await expect(wayIn(page)).toHaveCount(0);
	}
	expect(reads).toEqual([]);
	// The same player's own Insights has it, so the check above can fail.
	await page.goto(INSIGHTS);
	await expect(wayIn(page)).toBeVisible();
	expect(reads).toEqual(['2026']);
});

test('the way in goes to last year when only that one is ready, and is not there with neither', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2027-01-02T12:00:00Z'));
	const reads = recapReads(page);
	await page.goto(INSIGHTS);
	await expect(wayIn(page)).toContainText('Your 2026, in numbers.');
	await expect(wayIn(page).getByRole('link')).toHaveAttribute('href', `${RECAP}?year=2026`);
	expect(reads).toEqual(['2027', '2026']);

	await page.clock.setFixedTime(new Date('2028-01-02T12:00:00Z'));
	await page.goto(INSIGHTS);
	await expect.poll(() => reads.slice(2)).toEqual(['2028', '2027']);
	await expect(region(page, 'Community')).toBeVisible();
	await expect(wayIn(page)).toHaveCount(0);
});

test('says when it failed, or is offline, and loads on Try again with focus on the section', async ({
	page
}) => {
	await page.goto(INSIGHTS);
	await expect(wayIn(page)).toBeVisible();
	await page.evaluate(() => window.__openMock!.failNext('GET', '/api/v1/me/insights/recap', 500));
	await wayIn(page).getByRole('link').click();
	const section = region(page, 'Your 2026 so far');
	await expect(section.getByText("Your recap didn't load.")).toBeVisible();

	await page.context().setOffline(true);
	await section.getByRole('button', { name: 'Try again' }).click();
	await expect(section.getByText("You're offline.")).toBeVisible();
	await expect(section).toBeFocused();

	await page.context().setOffline(false);
	await section.getByRole('button', { name: 'Try again' }).focus();
	await page.keyboard.press('Enter');
	await expect(figures(page).first()).toBeVisible();
	await expect(section).toBeFocused();
});

/** The share sheet: none, as in most desktop browsers, or one that records what it was given. */
async function shareSheet(page: Page, there: boolean) {
	await page.addInitScript((on) => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		const share = async ({ files, text, url }: ShareData) => {
			w.__shared.push({
				files: (files ?? []).map(({ name, type }) => ({ name, type })),
				text,
				url
			});
		};
		Object.defineProperty(navigator, 'canShare', {
			configurable: true,
			value: on ? () => true : undefined
		});
		Object.defineProperty(navigator, 'share', {
			configurable: true,
			value: on ? share : undefined
		});
	}, there);
}

const PARTNER = 'Share your partner matches';
const DOUBLES = 'Share your Doubles rating in 2026';

test('saves the picture of a figure and of the ratings', async ({ page }) => {
	await shareSheet(page, false);
	await page.goto(RECAP);
	for (const [title, file] of [
		[PARTNER, 'open-2026-partner-matches.png'],
		[DOUBLES, 'open-2026-doubles-rating.png']
	]) {
		await page.getByRole('button', { name: title }).click();
		const dialog = page.getByRole('dialog', { name: title });
		const downloading = page.waitForEvent('download');
		await dialog.getByRole('button', { name: 'Save picture' }).click();
		const download = await downloading;
		expect(download.suggestedFilename()).toBe(file);
		const bytes = await readFile((await download.path())!);
		expect(bytes.subarray(1, 4).toString()).toBe('PNG');
		expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1350]);
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
	}
});

test('shares a card only on Share, with no name or code, and sends nothing to OPEN', async ({
	page
}) => {
	await shareSheet(page, true);
	await answerRecap(page, FULL);
	await page.goto(RECAP);
	await expect(anyShare(page)).toHaveCount(7);
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`);
	});
	await page.getByRole('button', { name: PARTNER }).click();
	const dialog = page.getByRole('dialog', { name: PARTNER });
	const picture = dialog.getByTestId('share-card');
	const words =
		'2026 so far. 108 of 118 doubles matches with your most frequent partner. openpb.org';
	await expect(picture).toHaveAccessibleName(words);
	const shared = () => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared);
	await expect(dialog.getByRole('button', { name: 'Save picture' })).toHaveAttribute(
		'aria-disabled',
		'false'
	);
	expect(await shared()).toEqual([]);
	await dialog.getByRole('button', { name: 'Share', exact: true }).click();
	await expect.poll(shared).toEqual([
		{
			files: [{ name: 'open-2026-partner-matches.png', type: 'image/png' }],
			text: 'I played 108 of my 118 doubles matches on OPEN in 2026 so far with my most frequent partner.',
			url: 'https://openpb.org'
		}
	]);
	expect(sent).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`fits and works by keyboard (${colorScheme}, ${width}px)`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await shareSheet(page, true);
			await answerRecap(page, FULL);
			await page.goto(RECAP);
			await expect(region(page, 'Your ratings in 2026').getByRole('listitem')).toHaveCount(2);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });

			for (const [title, words] of [
				[
					PARTNER,
					'2026 so far. 108 of 118 doubles matches with your most frequent partner. openpb.org'
				],
				[
					DOUBLES,
					'Doubles rating. Before 2026: 3.88, Reliability: Building. Latest in 2026: 3.80, Reliability: Reliable. Demonstration rating. openpb.org'
				]
			]) {
				const entry = page.getByRole('button', { name: title });
				await entry.focus();
				await page.keyboard.press('Enter');
				const dialog = page.getByRole('dialog', { name: title });
				await expect(dialog.getByTestId('share-card')).toHaveAccessibleName(words);
				await expect(dialog.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
				await expectNoSidewaysScroll(page);
				await expectNoAxeViolations(page, { settle: 'finite' });
				await page.keyboard.press('Escape');
				await expect(dialog).toHaveCount(0);
				await expect(entry).toBeFocused();
			}

			await year(page, '2026').focus();
			await page.keyboard.press('ArrowRight');
			await expect(region(page, 'Your 2025')).toBeVisible();
			await expect(year(page, '2025')).toBeFocused();
			await expect(page).toHaveURL(`${RECAP}?year=2025`);
		});
	}
}

for (const width of [320, 390]) {
	test(`a full recap does not scroll sideways at 200% text, ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await answerRecap(page, FULL);
		await page.goto(RECAP);
		await expect(region(page, 'Your ratings in 2026').getByRole('listitem')).toHaveCount(2);
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await expectNoSidewaysScroll(page);
	});
}

test.describe('the age for the share buttons', () => {
	// The recap goes by the device's year, and the boundary is on 31 December, which is already 2027 far
	// enough east.
	test.use({ timezoneId: 'UTC' });

	for (const [who, birthYear, birthMonth] of [
		['on the last day before 18', 2008, 12],
		['with no birth known', null, null]
	] as const) {
		test(`shows the recap with no share button to a player ${who}`, async ({ page }) => {
			await page.goto(RECAP);
			await expect(anyShare(page).first()).toBeVisible();
			await page.evaluate(
				([code, bornYear, bornMonth]) =>
					window.__openMock!.edit((state) => {
						const player = state.players.find((p) => p.code === code)!;
						player.birthYear = bornYear;
						player.birthMonth = bornMonth;
					}),
				[tamsin.code, birthYear, birthMonth] as const
			);
			// 18 from 31 December 2026 at UTC-12, which is 12:00 UTC that day.
			await page.clock.setFixedTime(new Date('2026-12-31T11:59:00Z'));
			await page.goto(RECAP);
			await expect(figures(page).first()).toBeVisible();
			await expect(region(page, 'Your ratings in 2026')).toBeVisible();
			await expect(anyShare(page)).toHaveCount(0);

			await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
			await page.goto(RECAP);
			await expect(figures(page).first()).toBeVisible();
			if (birthYear === null) await expect(anyShare(page)).toHaveCount(0);
			else await expect(anyShare(page).first()).toBeVisible();
		});
	}
});
