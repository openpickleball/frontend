import AxeBuilder from '@axe-core/playwright';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale). Made-up players:
// Oren shows where he plays, his ratings and his stats, and his partners and head-to-head records
// come from the counted matches in the feed. Idris keeps where he plays to himself and has no
// rating yet; his stats fixture has no counted match, while his partners and head-to-head come
// from the matches in his feed. Nell keeps her stats and gender division private, so others see
// her matches, rating history and singles and doubles ratings, which every signed-in player sees
// (backend ADR 0097), but not her stats. Saul's account is inactive. The mock service worker
// answers API calls before page.route could, so a ratings 404 with a found profile is covered by
// the browser tests of PlayerProfile instead.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const idris = byKey('idris');
const saul = byKey('saul');
const nell = byKey('nell');
const rosa = byKey('rosa');
const kit = byKey('kit');
const bea = byKey('bea');

test('a signed-out visit goes to sign in, then back to the profile', async ({ page }) => {
	await page.goto(`/players/${oren.code}`);
	await expect(page).toHaveURL(/\/account\/login\?next=/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
});

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test("shows another player's name, code, place and ratings", async ({ page }) => {
		// The code goes as typed: the backend accepts lower case and decides.
		await page.goto(`/players/${oren.code.toLowerCase()}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		await expect(page).toHaveTitle('Oren Quill · OPEN Pickleball');
		await expect(page.getByText(oren.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Zorvale, Quenmarch')).toBeVisible();
		await expect(page.getByRole('heading', { level: 2, name: 'Current rating' })).toBeVisible();
		// Row one of the picker only, opening on Doubles: his men's doubles rating is the player's
		// own breakdown.
		const picker = page.getByTestId('format-picker');
		await expect(picker.getByRole('radio')).toHaveText(['Singles', 'Doubles']);
		await expect(picker.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		const tile = page.getByTestId('ratings').getByRole('listitem');
		await expect(tile).toHaveCount(1);
		await expect(tile).toContainText('Doubles');
		await expect(tile).toContainText('3.79');
		await expect(
			tile.getByRole('img', { name: 'Reliability 88 out of 100, reliable' })
		).toBeVisible();
		await expect(page.getByTestId('ratings')).not.toContainText(/Men's doubles|Doubles breakdown/);
		// The backend shares matches played and last played on Singles and Doubles.
		await expect(tile).toContainText('48 matches');
		await expect(tile).toContainText('Last played 17 Nov 2026');
		await expect(tile.getByText('Demonstration')).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/OPEN rating/i);
	});

	test("shows another player's gender division and age group under the name", async ({ page }) => {
		await page.goto(`/players/${oren.code}`);
		await expect(page.getByTestId('player-division-age')).toHaveText(
			"Men's division · Age group 35+"
		);
	});

	test('shows only the age group when the player hides the gender division', async ({ page }) => {
		await page.goto(`/players/${bea.code}`);
		await expect(page.getByTestId('player-division-age')).toHaveText('Age group 18+');
	});

	test('shows no line when the player hides both', async ({ page }) => {
		await page.goto(`/players/${rosa.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Rosa Fenwick' })).toBeVisible();
		await expect(page.getByTestId('player-division-age')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/hidden|division|age group/i);
	});

	test('wraps the line at 320px with no sideways scroll', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await page.goto(`/players/${oren.code}`);
		await expect(page.getByTestId('player-division-age')).toBeVisible();
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
			)
		).toBe(true);
	});

	test('shows matches played and last played on singles, which the backend shares', async ({
		page
	}) => {
		await page.goto(`/players/${byKey('bea').code}`);
		await expect(page.getByText("Bea Marlowe doesn't have a Doubles rating yet.")).toBeVisible();
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		const tile = page.getByTestId('ratings').getByRole('listitem');
		await expect(tile).toContainText('Singles');
		await expect(
			tile.getByRole('img', { name: 'Reliability 72 out of 100, reliable' })
		).toBeVisible();
		await expect(tile).toContainText('31 matches');
		await expect(tile).toContainText('Last played 15 Nov 2026');
	});

	test('shows no place for a player who keeps it private, with no hint it is hidden', async ({
		page
	}) => {
		await page.goto(`/players/${idris.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Idris Coldwell' })).toBeVisible();
		await expect(page.getByText(idris.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Plinthaven')).toHaveCount(0);
		await expect(page.getByTestId('player-place')).toHaveCount(0);
		await expect(
			page.getByText(
				"Idris Coldwell doesn't have a rating yet. Ratings come from confirmed matches."
			)
		).toBeVisible();
		// "Private player" is how the match feed names an inactive account, not a hint about Idris.
		await expect(page.locator('main')).not.toContainText(/hidden|private(?! player)/i);
	});

	for (const width of [320, 1280]) {
		test(`shows another player's Singles and Doubles stats on Ratings and stats at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/players/${oren.code}/ratings`);
			const stats = page.getByRole('region', { name: 'Stats' });
			await expect(stats).toBeVisible();
			// Below the rating history, on the Ratings and stats page.
			const order = await page
				.locator('[data-testid="format-stats"], [data-testid="player-rating-history"]')
				.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
			expect(order).toEqual(['player-rating-history', 'format-stats']);
			const blocks = stats.getByRole('listitem');
			await expect(blocks).toHaveCount(1);
			await expect(blocks).toHaveAttribute('data-format', 'doubles');
			await expect(blocks).toContainText('Played');
			await expect(blocks).toContainText('48');
			await expect(blocks).toContainText('Average partner rating');
			await expect(blocks).toContainText('3.42');
			await expect(blocks.getByText('Demonstration')).toBeVisible();
			await expect(stats).not.toContainText(/Men's doubles|Doubles breakdown|Reliability/);
			await expect(page.locator('main')).not.toContainText(/OPEN rating|official/i);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true);
		});
	}

	test('shows reliability only inside the rating tiles', async ({ page }) => {
		const outside = (selector: string) =>
			page.locator('main').evaluate((main, tile) => {
				const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
				const found: string[] = [];
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const text = node.textContent ?? '';
					if (/Reliability/.test(text) && !node.parentElement?.closest(tile)) {
						found.push(text.trim());
					}
				}
				return found;
			}, selector);
		await page.goto(`/players/${oren.code}`);
		await expect(page.getByTestId('feed-row').first()).toBeVisible();
		expect(await outside('[data-testid="ratings"] li')).toEqual([]);
		// In the tile, reliability is the meter, named "Reliability N out of 100, ...".
		await expect(
			page
				.getByTestId('ratings')
				.getByRole('listitem')
				.getByRole('img', { name: /^Reliability \d+ out of 100, / })
		).toBeVisible();
		// The Ratings and stats page has no tile, so no reliability at all.
		await page.goto(`/players/${oren.code}/ratings`);
		await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
		await expect(page.getByTestId('rating-chart')).toBeVisible();
		expect(await outside('[data-testid="none"]')).toEqual([]);
	});

	test('a match opened from Ratings and stats links back to that page', async ({ page }) => {
		// Only your own Ratings and stats page has match links, in the rating history chart. Her
		// links are in Singles.
		await page.goto(`/players/${tamsin.code}/ratings`);
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		const chart = page.getByRole('region', { name: 'Rating history' }).getByTestId('rating-chart');
		await chart.getByRole('link', { name: '9 Nov 2026: 2.95, −0.05' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/matches\/M-/);
		const back = page.locator('#main').getByRole('link', { name: 'Back', exact: true });
		await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/ratings?format=singles`);
		await back.click();
		await expect(page).toHaveURL(`/players/${tamsin.code}/ratings?format=singles`);
		await expect(page.getByRole('region', { name: 'Rating history' })).toBeVisible();
	});

	test('leaves the stats out when they are kept private, and never says why', async ({ page }) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 2, name: 'Current rating' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Stats' })).toHaveCount(0);
		// "Private player" names an inactive account in her match feed, not a hint about Nell.
		await expect(page.locator('main')).not.toContainText(/private(?! player)|stats/i);
	});

	test('says when another player has no counted match yet', async ({ page }) => {
		await page.goto(`/players/${idris.code}/ratings`);
		const stats = page.getByRole('region', { name: 'Stats' });
		await expect(stats.getByText('No counted matches yet.')).toBeVisible();
	});

	test("shows the not-found page for an inactive player's code", async ({ page }) => {
		await page.goto(`/players/${saul.code}`);
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
		).toBeVisible();
		await expect(page).toHaveTitle("We couldn't find this page · OPEN Pickleball");
		await expect(page.getByText('Saul Pemberly')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();
	});

	test('shows the not-found page for an unknown or malformed code', async ({ page }) => {
		for (const code of ['P-AAAA-AAAA', 'not-a-code']) {
			await page.goto(`/players/${code}`);
			await expect(
				page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
			).toBeVisible();
		}
	});

	test('shows your own profile, with your city and ratings', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(page.getByText(tamsin.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Zorvale, Quenmarch')).toBeVisible();
		// The profile shows only Singles and Doubles, your own too, and opens on Doubles.
		const picker = page.getByTestId('format-picker');
		await expect(picker.getByRole('radio')).toHaveText(['Singles', 'Doubles']);
		await expect(picker.getByRole('group', { name: 'Division' })).toHaveCount(0);
		await expect(page.getByText("Tamsin Vale doesn't have a Doubles rating yet.")).toHaveCount(0);
		await expect(page.getByTestId('ratings').getByText('3.41', { exact: true })).toBeVisible();
		// A quick line for the picker's format, with the link to the rest.
		await expect(page.getByTestId('quick-stats')).toHaveText(
			/Played\s+\d+\s+·\s+Won\s+\d+\s+·\s+Lost\s+\d+/
		);
		await expect(page.getByRole('region', { name: 'Stats' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Ratings and stats' })).toHaveAttribute(
			'href',
			`/players/${tamsin.code}/ratings`
		);
	});

	test("lists another player's confirmed matches from their side, linking who played", async ({
		page
	}) => {
		await page.goto(`/players/${oren.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByRole('heading', { level: 2, name: 'Matches' })).toBeVisible();
		// Other players are sent Oren's confirmed matches only: 7 of his 13.
		await expect(feed.getByTestId('feed-count')).toHaveText('7 matches');
		const rows = feed.getByTestId('feed-row');
		await expect(rows).toHaveCount(7);
		await expect(feed.locator('[data-status]:not([data-status="confirmed"])')).toHaveCount(0);
		await expect(feed.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		// Tamsin and Oren beat Rosa and Idris 11-5, 11-8 (a held match: another version of it, with
		// other scores, is listed too).
		const newest = rows.filter({ has: page.getByTestId('feed-score').getByText('11-5, 11-8') });
		await expect(newest.getByTestId('feed-result')).toHaveText('Won');
		await expect(newest.getByTestId('feed-score')).toHaveText('11-5, 11-8');
		// No point difference, and no rating change on someone else's profile.
		await expect(newest).not.toContainText('points');
		await expect(feed.getByTestId('feed-rating')).toHaveCount(0);
		await expect(newest.getByTestId('feed-players')).toHaveText(
			/With\s+Tamsin Vale\s+vs\s+Rosa Fenwick\s+&\s+Idris Coldwell/
		);
		await expect(newest).toContainText('Doubles · Sat 7 Nov');
		await newest.getByRole('link', { name: 'Rosa Fenwick' }).click();
		await expect(page).toHaveURL(`/players/${rosa.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Rosa Fenwick' })).toBeVisible();
		await expect(page.getByTestId('player-matches').getByTestId('feed-row').first()).toBeVisible();
	});

	test('shows the matches of a player who once kept them private (ADR 0097)', async ({ page }) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-row').first()).toBeVisible();
		// Another player sees confirmed matches only.
		await expect(feed.locator('[data-status="pending"]')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/private(?! player)/i);
	});

	test('shows more of your own matches by keyboard, every status included', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-count')).toHaveText('28 matches');
		await expect(feed.getByTestId('feed-row')).toHaveCount(20);
		await expect(feed.getByTestId('feed-shown')).toHaveText('Showing 20 of 28');
		await expect(feed.locator('[data-status="pending"]').first()).toBeVisible();
		await feed.getByRole('button', { name: 'Show more' }).focus();
		await page.keyboard.press('Enter');
		await expect(feed.getByTestId('feed-row')).toHaveCount(28);
		await expect(feed.getByTestId('feed-row').nth(20)).toBeFocused();
		await expect(feed.getByRole('button', { name: 'Show more' })).toHaveCount(0);
	});

	test('charts your own rating history on Ratings and stats, each point linking its match', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}/ratings`);
		const history = page.getByRole('region', { name: 'Rating history' });
		const chart = history.getByTestId('rating-chart');
		// The profile charts only Singles and Doubles, your own too. It opens on Doubles, where she
		// has recounts, so pick her singles, whose rating a recount removed.
		await expect(chart).toHaveAttribute('data-format', 'doubles');
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		await expect(chart).toHaveAttribute('data-format', 'singles');
		// Above the stats.
		const order = await page
			.locator('[data-testid="format-stats"], [data-testid="player-rating-history"]')
			.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
		expect(order).toEqual(['player-rating-history', 'format-stats']);
		await expect(chart.getByRole('link')).toHaveCount(2);
		// Her singles match against Oren on 22 Oct, the first filler match.
		const match = buildCode('match', 'ZZZ00000001');
		// The point takes the pointer through the plot, so press Enter on it, as a keyboard player does.
		await chart.getByRole('link', { name: '9 Nov 2026: 2.95, −0.05' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(`/matches/${match}`);
	});

	test('shows the rating history of a player who once kept it private (ADR 0097)', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}/ratings`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/private(?! player)/i);
	});

	test('says when another player has no rating changes yet', async ({ page }) => {
		await page.goto(`/players/${idris.code}/ratings`);
		const history = page.getByRole('region', { name: 'Rating history' });
		await expect(history.getByText('No rating changes yet.')).toBeVisible();
	});

	const figures = (row: Locator) => row.locator('dd').allTextContents();

	for (const width of [320, 1280]) {
		test(`shows the player's partners and your head-to-head on Ratings and stats at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/players/${oren.code}/ratings`);
			const h2h = page.getByRole('region', { name: 'Head-to-head' });
			const partners = page.getByRole('region', { name: 'Partners' });
			await expect(partners).toBeVisible();
			// The rating history, Stats, Partners, then Head-to-head.
			const order = await page
				.locator(
					'[data-testid="format-stats"], [data-testid="head-to-head"], [data-testid="partner-records"], [data-testid="player-rating-history"]'
				)
				.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
			expect(order).toEqual([
				'player-rating-history',
				'format-stats',
				'partner-records',
				'head-to-head'
			]);
			// From Tamsin's side, Singles and Doubles only, from the counted matches in his feed below:
			// she won their singles match, and they won a doubles match each.
			const against = h2h.getByRole('group', { name: 'You against Oren Quill' });
			const rows = against.getByRole('listitem');
			await expect(rows).toHaveCount(2);
			await expect(rows.nth(0)).toContainText('Singles');
			expect(await figures(rows.nth(0))).toEqual(['1', '0', '1']);
			await expect(rows.nth(1)).toContainText('Doubles');
			expect(await figures(rows.nth(1))).toEqual(['1', '1', '2']);
			// Their held match together does not count yet.
			const together = h2h.getByRole('group', { name: 'You with Oren Quill as partner' });
			expect(await figures(together)).toEqual(['2', '0', '2']);
			// His partners, most matches first, then most wins.
			const items = partners.getByRole('listitem');
			await expect(items).toHaveCount(2);
			await expect(items.nth(0).getByRole('link', { name: 'Tamsin Vale' })).toBeVisible();
			expect(await figures(items.nth(0))).toEqual(['2', '0', '2']);
			await expect(items.nth(1).getByRole('link', { name: 'Nell Brightwater' })).toBeVisible();
			expect(await figures(items.nth(1))).toEqual(['1', '1', '2']);
			await expect(partners.getByRole('button', { name: 'Show all partners' })).toHaveCount(0);
			for (const part of [h2h, partners]) {
				await expect(part).not.toContainText(/Demonstration|Reliability|Overall|Mixed doubles/);
			}
			await expect(page.locator('main')).not.toContainText(/OPEN rating|official/i);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true);
		});
	}

	test("opens a partner's profile from the list by keyboard", async ({ page }) => {
		await page.goto(`/players/${idris.code}/ratings`);
		const partners = page.getByRole('region', { name: 'Partners' });
		// Saul's account is inactive, so he is the Private player item, last and not a link.
		await expect(partners.getByRole('listitem').last()).toContainText('Private player');
		await expect(partners.getByRole('listitem').last().getByRole('link')).toHaveCount(0);
		await partners.getByRole('link', { name: 'Kit Ashdown' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(`/players/${kit.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Kit Ashdown' })).toBeVisible();
		// The profile has no Head-to-head: it is on his Ratings and stats page.
		await expect(page.getByRole('region', { name: 'Head-to-head' })).toHaveCount(0);
		await page.getByRole('link', { name: 'Ratings and stats' }).click();
		await expect(page).toHaveURL(`/players/${kit.code}/ratings`);
		const h2h = page.getByRole('region', { name: 'Head-to-head' });
		const rows = h2h.getByRole('group', { name: 'You against Kit Ashdown' }).getByRole('listitem');
		expect(await figures(rows.nth(0))).toEqual(['1', '0', '1']);
		expect(await figures(rows.nth(1))).toEqual(['3', '0', '3']);
		const together = h2h.getByRole('group', { name: 'You with Kit Ashdown as partner' });
		expect(await figures(together)).toEqual(['1', '0', '1']);
	});

	test('leaves the partners out when they are kept private, and never says why', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}/ratings`);
		// Tamsin is one of the two, so she sees the head-to-head. Nell's partner list is hidden,
		// so the partner group is left out too.
		const h2h = page.getByRole('region', { name: 'Head-to-head' });
		const rows = h2h
			.getByRole('group', { name: 'You against Nell Brightwater' })
			.getByRole('listitem');
		await expect(rows).toHaveCount(2);
		expect(await figures(rows.nth(0))).toEqual(['1', '0', '1']);
		expect(await figures(rows.nth(1))).toEqual(['1', '1', '2']);
		await expect(page.getByRole('region', { name: 'Partners' })).toHaveCount(0);
		await expect(h2h).not.toContainText(/partner/i);
		// "Private player" names an inactive account in her match feed, not a hint about Nell.
		await expect(page.locator('main')).not.toContainText(/private(?! player)|stats/i);
	});

	test('shows your own partners, no head-to-head and Other changes on your own page', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}/ratings`);
		const partners = page.getByRole('region', { name: 'Partners' });
		// Five partners: all of them show, with no Show all.
		await expect(partners.getByRole('listitem')).toHaveCount(5);
		await expect(partners.getByRole('button', { name: 'Show all partners' })).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Head-to-head' })).toHaveCount(0);
		// Doubles has a recount, which no match made.
		await expect(page.getByTestId('other-changes')).toContainText('Recounted');
	});

	test("shows no Other changes on another player's page", async ({ page }) => {
		await page.goto(`/players/${oren.code}/ratings`);
		await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
		await expect(page.getByTestId('other-changes')).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Other changes' })).toHaveCount(0);
	});

	test("links Ratings and stats back to the player's profile, and Home on your own", async ({
		page
	}) => {
		await page.goto(`/players/${oren.code}`);
		await page.getByRole('link', { name: 'Ratings and stats' }).click();
		await expect(page).toHaveURL(`/players/${oren.code}/ratings`);
		await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		const back = page.locator('#main').getByRole('link', { name: 'Profile', exact: true });
		await expect(back).toHaveAttribute('href', `/players/${oren.code}`);
		await page.goto(`/players/${tamsin.code}/ratings`);
		const home = page.locator('#main').getByRole('link', { name: 'Home', exact: true });
		await expect(home).toHaveAttribute('href', '/');
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	});

	for (const scheme of ['light', 'dark'] as const) {
		test(`a loaded profile has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}`);
			await expect(page.getByTestId('ratings')).toBeVisible();
			await expect(page.getByTestId('quick-stats')).toBeVisible();
			await expect(page.getByTestId('feed-row').first()).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});

		test(`a loaded Ratings and stats page has no WCAG 2.1 AA violations (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}/ratings`);
			await expect(page.getByTestId('format-stats')).toBeVisible();
			await expect(page.getByTestId('head-to-head')).toBeVisible();
			await expect(page.getByTestId('partner-records').getByRole('listitem')).toHaveCount(2);
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test("charts another player's Singles and Doubles history with no match links", async ({
	page
}) => {
	await signIn(page, 'oren@example.com', MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}/ratings`);
	const history = page.getByRole('region', { name: 'Rating history', exact: true });
	const chart = history.getByTestId('rating-chart');
	// Her mixed and women's doubles are her own breakdown, so only her singles is charted, though a
	// recount removed that rating.
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	await expect(chart).toHaveAttribute('data-format', 'singles');
	await expect(history.getByTestId('chart-removed')).toHaveText(
		'All matches were counted again and this rating no longer applies.'
	);
	await expect(history.getByText('Demonstration', { exact: true })).toBeVisible();
	await expect(chart.locator('a, [tabindex]')).toHaveCount(0);
	// Points link their match only on your own profile, so the table has no links here.
	await history.getByRole('radio', { name: 'Table' }).click();
	const table = history.getByRole('table');
	await expect(table.getByRole('row')).toHaveCount(4);
	await expect(table.getByRole('link')).toHaveCount(0);
	await expect(table.getByRole('columnheader', { name: 'Reliability' })).toHaveCount(0);
	for (const part of [page.getByTestId('format-stats'), history]) {
		await expect(part).not.toContainText(/Mixed doubles|Women's doubles|Doubles breakdown/);
	}
	await expect(page.locator('main')).not.toContainText(/OPEN rating|official/i);
	// The tile is on her profile.
	await page.goto(`/players/${tamsin.code}`);
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	const ratings = page.getByRole('region', { name: 'Current rating' });
	await expect(ratings.getByText("Tamsin Vale doesn't have a Singles rating yet.")).toBeVisible();
	await expect(ratings).not.toContainText(/Mixed doubles|Women's doubles|Doubles breakdown/);
});
