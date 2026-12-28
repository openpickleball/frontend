import AxeBuilder from '@axe-core/playwright';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import {
	MANY_MATCHES_PLAYER,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { shownAge } from '../src/lib/mocks/player-rules';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale). Made-up players:
// Oren shows where he plays, his ratings and his stats, and his partners and his record with you
// come from the counted matches in the feed. Idris keeps where he plays to himself and has no
// rating yet; his stats fixture has no counted match, while his partners and his record with you come
// from the matches in his feed. Nell keeps her stats and gender private, so others see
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
	// The welcome comes first (frontend#897).
	await page.getByRole('main').getByRole('link', { name: 'Sign in', exact: true }).click();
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
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		// No picker: a Doubles tile, then a Singles tile because he has a singles rating. His
		// men's doubles rating is the player's own breakdown.
		await expect(page.getByTestId('format-picker')).toHaveCount(0);
		const tiles = page.getByTestId('ratings').getByRole('listitem');
		await expect(tiles).toHaveCount(2);
		await expect(tiles.nth(1)).toContainText('Singles');
		await expect(tiles.nth(1)).toContainText('3.62');
		const tile = tiles.first();
		await expect(tile).toContainText('Doubles');
		await expect(tile).toContainText('3.79');
		await expect(tile.getByRole('img', { name: 'Reliability: Reliable' })).toBeVisible();
		await expect(page.getByTestId('ratings')).not.toContainText(/Men's doubles|Doubles breakdown/);
		// The record is on Insights, and last played is in the info popover, by format.
		await expect(page.getByTestId('ratings')).not.toContainText(/Played|Won|Lost|Last played/);
		await page.getByRole('button', { name: 'About these ratings' }).tap();
		const about = page.getByRole('dialog', { name: 'About these ratings' });
		await expect(about.locator('dt', { hasText: 'Doubles' }).locator('..')).toContainText(
			'Last played 17 Nov 2026.'
		);
		await expect(about.locator('dt', { hasText: 'Singles' }).locator('..')).toContainText(
			'Last played 12 Nov 2026.'
		);
		await page.keyboard.press('Escape');
		await expect(about).toHaveCount(0);
		// One for the ratings, and one for the matches that say what they did to them.
		for (const section of ['Current ratings', 'Matches']) {
			const label = page
				.getByRole('region', { name: section, exact: true })
				.getByRole('button', { name: 'Pilot rating, what this means' });
			await expect(label).toHaveCount(1);
		}
		await expect(page.getByRole('button', { name: 'Pilot rating, what this means' })).toHaveCount(
			2
		);
		await expect(tile).not.toContainText('Pilot rating');
		await expect(page.locator('main')).not.toContainText(/OPEN rating/i);
	});

	test("shows another player's gender and age under the name", async ({ page }) => {
		await page.goto(`/players/${oren.code}`);
		await expect(page.getByTestId('player-division-age')).toHaveText(
			`Man · Age ${shownAge(oren.birthYear, oren.birthMonth)}`
		);
	});

	test('shows only the age when the player hides the gender', async ({ page }) => {
		await page.goto(`/players/${bea.code}`);
		await expect(page.getByTestId('player-division-age')).toHaveText(
			`Age ${shownAge(bea.birthYear, bea.birthMonth)}`
		);
	});

	test('shows no line when the player hides both', async ({ page }) => {
		await page.goto(`/players/${rosa.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Rosa Fenwick' })).toBeVisible();
		await expect(page.getByTestId('player-division-age')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/hidden|division|age group|\bage \d/i);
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

	test('shows an empty Doubles tile first, then Singles, when only singles is rated', async ({
		page
	}) => {
		await page.goto(`/players/${byKey('bea').code}`);
		const tiles = page.getByTestId('ratings').getByRole('listitem');
		await expect(tiles).toHaveCount(2);
		const tile = tiles.nth(1);
		await expect(tile).toContainText('Singles');
		await expect(tile.getByRole('img', { name: 'Reliability: Reliable' })).toBeVisible();
		await expect(tile).not.toContainText('Last played');
		await expect(tiles.first()).toContainText('Doubles');
		await expect(tiles.first()).toContainText('No Doubles rating yet');
	});

	test('shows no place for a player who keeps it private, with no hint it is hidden', async ({
		page
	}) => {
		await page.goto(`/players/${idris.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Idris Coldwell' })).toBeVisible();
		await expect(page.getByText(idris.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Plinthaven')).toHaveCount(0);
		await expect(page.getByTestId('player-place')).toHaveCount(0);
		await expect(page.getByText('No Singles rating yet')).toHaveCount(0);
		await expect(page.getByText('No Doubles rating yet')).toBeVisible();
		await expect(
			page.getByText(
				"Idris Coldwell doesn't have a rating yet. Ratings come from matches that count."
			)
		).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/hidden|private/i);
	});

	for (const width of [320, 1280]) {
		test(`shows another player's Singles and Doubles stats on Insights at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/players/${oren.code}/insights`);
			const stats = page.getByRole('region', { name: 'Stats' });
			await expect(stats).toBeVisible();
			// Below the rating history, on the Insights page.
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
			// The picker names the format, so no format heading; the Pilot rating label is by the Stats title.
			await expect(stats.getByRole('heading', { level: 3 })).toHaveCount(0);
			await expect(stats.getByText('Pilot rating', { exact: true })).toBeVisible();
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
		// In the tile, reliability is the meter, named "Reliability: Reliable", "Building" or "New".
		await expect(
			page
				.getByTestId('ratings')
				.getByRole('listitem')
				.getByRole('img', { name: /^Reliability: (New|Building|Reliable)$/ })
				.first()
		).toBeVisible();
		// The Insights page has no tile: its only reliability is the chart's level, in the strip
		// and the caption (frontend#791), with no number, and the number in Highest rating
		// (frontend#365), the one place that has it.
		await page.goto(`/players/${oren.code}/insights`);
		await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
		await expect(page.getByTestId('rating-chart')).toBeVisible();
		expect(
			await outside(
				'[data-testid="rating-chart"], [data-testid="chart-numbers"], [data-testid="highest-rating"]'
			)
		).toEqual([]);
		await expect(page.getByTestId('chart-strip')).not.toContainText(/\d/);
		// The table behind See the numbers (frontend#787) has a Reliability column of levels only.
		const levels = await page
			.getByTestId('chart-numbers')
			.locator('tbody tr > :nth-child(4)')
			.evaluateAll((cells) => cells.map((cell) => cell.textContent?.trim() ?? ''));
		expect(levels.length).toBeGreaterThan(0);
		for (const level of levels) expect(level).toMatch(/^(New|Building|Reliable|)$/);
	});

	test('a match opened from Insights links back to Matches', async ({ page }) => {
		// Only your own Insights page has match links, in the rating history chart. Her
		// links are in Singles.
		await page.goto(`/players/${tamsin.code}/insights`);
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		const chart = page.getByRole('region', { name: 'Rating history' }).getByTestId('rating-chart');
		await chart.getByRole('link', { name: '9 Nov 2026: 2.95, −0.05, Reliability New' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/matches\/M-/);
		const back = page.locator('#main').getByRole('link', { name: 'Matches', exact: true });
		await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
		await page.goBack();
		await expect(page).toHaveURL(`/players/${tamsin.code}/insights?format=singles`);
		await expect(page.getByRole('region', { name: 'Rating history' })).toBeVisible();
	});

	test('leaves the stats out when they are kept private, and never says why', async ({ page }) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Stats' })).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/private|stats/i);
	});

	test('says when another player has no counted match yet', async ({ page }) => {
		await page.goto(`/players/${idris.code}/insights`);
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

	test('says your public profile is your profile as others see it, and only there', async ({
		page
	}) => {
		const callout = page.getByTestId('own-profile-note');
		await page.goto(`/players/${tamsin.code}`);
		await expect(callout).toContainText('This is your profile as other players see it.');
		await expect(callout.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
		await expect(callout.getByRole('link', { name: 'Profile visibility' })).toHaveAttribute(
			'href',
			'/profile/privacy'
		);
		await page.goto(`/players/${oren.code}`);
		await expect(page.getByRole('heading', { level: 1, name: oren.displayName })).toBeVisible();
		await expect(callout).toHaveCount(0);
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(callout).toHaveCount(0);
	});

	test('shows your own profile, with your city and ratings', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(page.getByText(tamsin.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Zorvale, Quenmarch')).toBeVisible();
		// The profile shows only the Doubles tile (she has no singles rating), your own too, with no picker.
		await expect(page.getByTestId('format-picker')).toHaveCount(0);
		await expect(page.getByTestId('ratings-main').getByRole('listitem')).toHaveCount(1);
		await expect(page.getByTestId('ratings').getByText('3.41', { exact: true })).toBeVisible();
		// The tile has no record: a link leads to it and the rest.
		await expect(page.getByTestId('ratings')).not.toContainText(/Played|Won|Lost/);
		await expect(page.getByRole('region', { name: 'Stats' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Insights' })).toHaveAttribute(
			'href',
			`/players/${tamsin.code}/insights?preview=1`
		);
	});

	test("lists another player's confirmed matches from their side, with plain names and no links", async ({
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
		// His team comes first, so its scores read 11, 11 and theirs 5, 8. A team block is the first
		// or the last child of the teams, with the net between them.
		const team = (place: 'first' | 'last', scores: string) =>
			page.locator(`[data-testid="feed-team"]:${place}-child`).getByText(scores, { exact: true });
		const newest = rows
			.filter({ has: team('first', '11, 11') })
			.filter({ has: team('last', '5, 8') });
		await expect(newest.getByTestId('feed-result')).toHaveText('Won');
		const teams = newest.getByTestId('feed-team');
		await expect(teams.first()).toHaveAttribute('data-won', 'true');
		await expect(teams.first().getByText('11, 11', { exact: true })).toBeAttached();
		await expect(teams.nth(1).getByText('5, 8', { exact: true })).toBeAttached();
		// No point difference, and no rating change while the match is on hold.
		await expect(newest).not.toContainText('points');
		await expect(newest.getByTestId('feed-rating')).toHaveText('Rating change not available');
		await expect(teams.first().getByTestId('feed-names')).toHaveText(
			/Tamsin Vale\s*and\s*Oren Quill/
		);
		await expect(teams.nth(1).getByTestId('feed-names')).toHaveText(
			/Rosa Fenwick\s*and\s*Idris Coldwell/
		);
		await expect(newest).toContainText('Doubles · Sat 7 Nov');
		// Names are plain text, and a row on a public profile is not a link.
		await expect(feed.getByRole('link')).toHaveCount(0);
		await expect(newest.first().evaluate((row) => row.tagName)).resolves.toBe('ARTICLE');
	});

	test("says what each match did to that player's rating, with one Pilot rating label", async ({
		page
	}) => {
		await page.goto(`/players/${oren.code}`);
		const feed = page.getByTestId('player-matches');
		const lines = feed.getByTestId('feed-rating');
		// Newest first: a rise, one on hold, one with none, a fall, one under 0.01, a 0, and none.
		await expect(lines).toHaveText([
			'Rating +0.03',
			'Rating change not available',
			'Rating \u22120.02',
			'Rating change not available',
			'Rating change under 0.01',
			'No rating change',
			'Rating change not available'
		]);
		await expect(feed.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	});

	test("shows each player's own change on a match both played in", async ({ page }) => {
		// Tamsin and Bea beat Oren and Nell 21-19, on 27 October.
		const shared = page.getByTestId('feed-row').filter({ hasText: 'Tue 27 Oct' });
		await page.goto(`/players/${oren.code}`);
		await expect(shared.getByTestId('feed-rating')).toHaveText('Rating \u22120.02');
		await page.goto(`/players/${tamsin.code}`);
		await expect(shared.getByTestId('feed-rating')).toHaveText('Rating +0.04');
	});

	test('shows no rating line and no label while the backend sends no change', async ({ page }) => {
		// The mock's worker answers before page.route could, so the page's own fetch drops the field.
		await page.addInitScript(() => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const answer = await real(input, init);
				const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
				if (!/^\/api\/v1\/players\/[^/]+\/matches$/.test(pathname)) return answer;
				const body = await answer.json();
				for (const match of body.items) delete match.rating_change;
				return Response.json(body, { status: answer.status });
			};
		});
		await page.goto(`/players/${oren.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-row')).toHaveCount(7);
		await expect(feed.getByTestId('feed-rating')).toHaveCount(0);
		await expect(feed.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(0);
	});

	test('shows the matches of a player who once kept them private (ADR 0097)', async ({ page }) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-row').first()).toBeVisible();
		// Another player sees confirmed matches only.
		await expect(feed.locator('[data-status="pending"]')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/private/i);
	});

	// Your own list, with every status, is on Matches (`matches.spec.ts`).
	test('lists only your confirmed matches on your own profile, as others see it', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-count')).toHaveText('19 matches');
		await expect(feed.getByTestId('feed-row')).toHaveCount(19);
		await expect(feed.locator('[data-status="confirmed"]')).toHaveCount(19);
		await expect(feed.locator('[data-status]:not([data-status="confirmed"])')).toHaveCount(0);
		await expect(feed.getByRole('button', { name: 'Show more' })).toHaveCount(0);
	});

	test("shows more of a player's matches by keyboard", async ({ page }) => {
		await page.goto(`/players/${MANY_MATCHES_PLAYER.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-count')).toHaveText('25 matches');
		await expect(feed.getByTestId('feed-row')).toHaveCount(20);
		await expect(feed.getByTestId('feed-shown')).toHaveText('Showing 20 of 25');
		await feed.getByRole('button', { name: 'Show more' }).focus();
		await page.keyboard.press('Enter');
		await expect(feed.getByTestId('feed-row')).toHaveCount(25);
		await expect(feed.getByTestId('feed-row').nth(20)).toBeFocused();
		await expect(feed.getByRole('button', { name: 'Show more' })).toHaveCount(0);
	});

	test('charts your own rating history on Insights, each point linking its match', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}/insights`);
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
		await chart.getByRole('link', { name: '9 Nov 2026: 2.95, −0.05, Reliability New' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(`/matches/${match}`);
	});

	test('shows the rating history of a player who once kept it private (ADR 0097)', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}/insights`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/private/i);
	});

	test('says when another player has no rating changes yet', async ({ page }) => {
		await page.goto(`/players/${idris.code}/insights`);
		const history = page.getByRole('region', { name: 'Rating history' });
		await expect(history.getByText('No rating changes yet.')).toBeVisible();
	});

	const figures = (row: Locator) => row.locator('dd').allTextContents();

	for (const width of [320, 1280]) {
		test(`shows your record on the compare page in the picked format at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/players/${oren.code}/compare`);
			const h2h = page.getByRole('region', { name: 'Your record' });
			await expect(h2h).toBeVisible();
			// The page is the picker and your record: no rating history, Stats or Partners.
			const order = await page
				.locator(
					'[data-testid="format-stats"], [data-testid="your-record"], [data-testid="partner-records"], [data-testid="player-rating-history"]'
				)
				.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
			expect(order).toEqual(['your-record']);
			await expect(page.getByRole('region', { name: 'Partners' })).toHaveCount(0);
			await expect(page.getByText('Compare', { exact: true })).toBeVisible();
			// From Tamsin's side, in Doubles first: they won a doubles match each, with no heading
			// that repeats the picker.
			const against = h2h.getByRole('group', { name: 'You against Oren Quill' });
			const rows = against.getByRole('listitem');
			await expect(rows).toHaveCount(1);
			await expect(rows.nth(0)).not.toContainText(/Singles|Doubles/);
			expect(await figures(rows.nth(0))).toEqual(['1', '1', '2']);
			// Their held match together does not count yet.
			const together = h2h.getByRole('group', { name: 'You with Oren Quill as partner' });
			expect(await figures(together)).toEqual(['2', '0', '2']);
			// Singles: she won their singles match, and there is no partner group.
			await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
			await expect(rows).toHaveCount(1);
			expect(await figures(rows.nth(0))).toEqual(['1', '0', '1']);
			await expect(h2h.getByRole('group', { name: 'You with Oren Quill as partner' })).toHaveCount(
				0
			);
			await expect(h2h).not.toContainText(/Pilot rating|Reliability|Overall|Mixed doubles/);
			await expect(page.locator('main')).not.toContainText(/OPEN rating|official/i);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true);
		});
	}

	test('opens the compare page from a profile, and Insights has no record with you', async ({
		page
	}) => {
		await page.goto(`/players/${kit.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Kit Ashdown' })).toBeVisible();
		// The profile has no record with you: "Compare with you" opens it on its own page.
		await expect(page.getByRole('region', { name: 'Your record' })).toHaveCount(0);
		// Kit has no rating and no counted match, so the profile has no Insights link (frontend#550).
		await expect(page.getByRole('link', { name: 'Insights' })).toHaveCount(0);
		await page.goto(`/players/${kit.code}/insights`);
		await expect(page.getByTestId('format-picker')).toBeVisible();
		await expect(page.getByRole('region', { name: 'Your record' })).toHaveCount(0);
		await page.goBack();
		await page.getByRole('link', { name: 'Compare with you' }).click();
		await expect(page).toHaveURL(`/players/${kit.code}/compare`);
		await expect(page.getByRole('heading', { level: 1, name: 'Kit Ashdown' })).toBeVisible();
		const h2h = page.getByRole('region', { name: 'Your record' });
		const rows = h2h.getByRole('group', { name: 'You against Kit Ashdown' }).getByRole('listitem');
		// Wait for the section to load before reading the figures.
		await expect(rows.nth(0)).toBeVisible();
		expect(await figures(rows.nth(0))).toEqual(['3', '0', '3']);
		const together = h2h.getByRole('group', { name: 'You with Kit Ashdown as partner' });
		await expect(together).toBeVisible();
		expect(await figures(together)).toEqual(['1', '0', '1']);
	});

	test('leaves the partner group out when the partners are kept private, and never says why', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}/compare`);
		// Tamsin is one of the two, so she sees the record. Nell's partner list is hidden,
		// so the partner group is left out too.
		const h2h = page.getByRole('region', { name: 'Your record' });
		const rows = h2h
			.getByRole('group', { name: 'You against Nell Brightwater' })
			.getByRole('listitem');
		await expect(rows).toHaveCount(1);
		expect(await figures(rows.nth(0))).toEqual(['1', '1', '2']);
		await expect(page.getByRole('region', { name: 'Partners' })).toHaveCount(0);
		await expect(h2h).not.toContainText(/partner/i);
		await expect(page.locator('main')).not.toContainText(/private|stats/i);
	});

	test('shows no Partners, no record and no Other changes on your own page', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Compare with you' })).toHaveCount(0);
		await page.goto(`/players/${tamsin.code}/insights`);
		await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Partners' })).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Your record' })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Other changes' })).toHaveCount(0);
	});

	test('sends your own compare page to your own Insights page, replacing the address', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await page.goto(`/players/${tamsin.code}/compare`);
		await expect(page).toHaveURL(`/players/${tamsin.code}/insights`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		// The address was replaced, so Back does not land on the compare page again.
		await page.goBack();
		await expect(page).not.toHaveURL(/\/compare$/);
	});

	test("links Insights up to the player's profile, and Home on your own", async ({ page }) => {
		await page.goto(`/players/${oren.code}`);
		await page.getByRole('link', { name: 'Insights' }).click();
		await expect(page).toHaveURL(`/players/${oren.code}/insights`);
		await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
		await expect(trail.getByRole('link', { name: 'Oren Quill' })).toHaveAttribute(
			'href',
			`/players/${oren.code}`
		);
		await page.goto(`/players/${tamsin.code}/insights`);
		const home = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', {
			name: 'Home',
			exact: true
		});
		await expect(home).toHaveAttribute('href', '/');
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	});

	for (const scheme of ['light', 'dark'] as const) {
		test(`a loaded profile has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}`);
			await expect(page.getByTestId('ratings')).toBeVisible();
			await expect(page.getByTestId('ratings').getByRole('img').first()).toBeVisible();
			await expect(page.getByTestId('feed-row').first()).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});

		test(`a loaded Insights page has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}/insights`);
			await expect(page.getByTestId('format-stats')).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});

		test(`a loaded compare page has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}/compare`);
			await expect(page.getByTestId('your-record')).toBeVisible();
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
	await page.goto(`/players/${tamsin.code}/insights`);
	const history = page.getByRole('region', { name: 'Rating history', exact: true });
	const chart = history.getByTestId('rating-chart');
	// Her mixed and women's doubles are her own breakdown, so only her singles is charted, though a
	// recount removed that rating.
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	await expect(chart).toHaveAttribute('data-format', 'singles');
	await expect(history.getByTestId('chart-removed')).toHaveText(
		'All matches were counted again and this rating no longer applies.'
	);
	await expect(history.getByText('Pilot rating', { exact: true })).toBeVisible();
	await expect(chart.locator('a, [tabindex]')).toHaveCount(0);
	// No Chart or Table switch: the table sits behind See the numbers, under the chart.
	await expect(history.getByRole('radio', { name: 'Table' })).toHaveCount(0);
	for (const part of [page.getByTestId('format-stats'), history]) {
		await expect(part).not.toContainText(/Mixed doubles|Women's doubles|Doubles breakdown/);
	}
	await expect(page.locator('main')).not.toContainText(/OPEN rating|official/i);
	// The tile is on her profile.
	await page.goto(`/players/${tamsin.code}`);
	const ratings = page.getByRole('region', { name: 'Current ratings' });
	await expect(ratings.getByText('No Singles rating yet')).toHaveCount(0);
	await expect(ratings).not.toContainText(/Mixed doubles|Women's doubles|Doubles breakdown/);
});
