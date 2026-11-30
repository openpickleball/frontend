import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale). Made-up players:
// Oren shows where he plays and his ratings, Idris keeps where he plays to himself and has no
// rating yet, Nell keeps her match and rating history private, and Saul's account is inactive. Every fixture
// player is an adult, so none keeps the ratings private. The mock service worker answers API
// calls before page.route could, so a ratings 404 with a found profile is covered by the browser
// tests of PlayerProfile instead.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const idris = byKey('idris');
const saul = byKey('saul');
const nell = byKey('nell');
const rosa = byKey('rosa');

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
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		const tile = page.getByTestId('ratings').getByRole('listitem');
		await expect(tile).toContainText("Men's doubles");
		await expect(tile).toContainText('3.84');
		await expect(tile).toContainText('Reliability: 91 out of 100');
		// The backend holds matches played and last played back on a doubles category.
		await expect(tile).not.toContainText(/matches?\b/);
		await expect(tile).not.toContainText('Last played');
		await expect(tile.getByText('Demonstration')).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/OPEN rating/i);
	});

	test('shows matches played and last played on singles, which the backend shares', async ({
		page
	}) => {
		await page.goto(`/players/${byKey('bea').code}`);
		const tile = page.getByTestId('ratings').getByRole('listitem');
		await expect(tile).toContainText('Singles');
		await expect(tile).toContainText('Reliability: 72 out of 100');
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
		await expect(page.getByTestId('ratings').getByRole('listitem')).toHaveCount(2);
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
		await expect(newest.getByTestId('feed-points')).toHaveText('+9 points');
		await expect(newest.getByTestId('feed-players')).toHaveText(
			/With\s+Tamsin Vale\s+vs\s+Rosa Fenwick\s+&\s+Idris Coldwell/
		);
		await expect(newest.locator('time')).toHaveText('7 Nov 2026');
		await newest.getByRole('link', { name: 'Rosa Fenwick' }).click();
		await expect(page).toHaveURL(`/players/${rosa.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Rosa Fenwick' })).toBeVisible();
		await expect(page.getByTestId('player-matches').getByTestId('feed-row').first()).toBeVisible();
	});

	test('leaves the matches out for a private match history, and never says why', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		await expect(page.getByTestId('player-matches')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/private/i);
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

	test('charts your own rating history on your profile, each point linking its match', async ({
		page
	}) => {
		await page.goto(`/players/${tamsin.code}`);
		const history = page.getByRole('region', { name: 'Rating history' });
		const chart = history.getByTestId('rating-chart');
		// It opens on Singles, a main format. Her linked points are in mixed doubles.
		await expect(chart).toHaveAttribute('data-format', 'singles');
		await history.getByRole('radio', { name: 'Mixed doubles' }).click();
		await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');
		// Below the current ratings and above the matches.
		const order = await page
			.locator(
				'[data-testid="ratings"], [data-testid="player-rating-history"], [data-testid="player-matches"]'
			)
			.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
		expect(order).toEqual(['ratings', 'player-rating-history', 'player-matches']);
		await expect(chart.getByRole('link')).toHaveCount(2);
		// Her mixed doubles match with Oren on 15 Oct, confirmed later.
		const match = buildCode('match', 'ZZZ00000004');
		// The point takes the pointer through the plot, so press Enter on it, as a keyboard player does.
		await chart.getByRole('link', { name: '17 Nov 2026: 3.42, +0.04' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(`/matches/${match}`);
	});

	test('leaves the rating history out when it is kept private, and never says why', async ({
		page
	}) => {
		await page.goto(`/players/${nell.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Nell Brightwater' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		await expect(page.getByTestId('player-rating-history')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(/private/i);
	});

	test('says when another player has no rating changes yet', async ({ page }) => {
		await page.goto(`/players/${idris.code}`);
		const history = page.getByRole('region', { name: 'Rating history' });
		await expect(history.getByText('No rating changes yet.')).toBeVisible();
	});

	for (const scheme of ['light', 'dark'] as const) {
		test(`a loaded profile has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}`);
			await expect(page.getByTestId('ratings')).toBeVisible();
			await expect(page.getByTestId('feed-row').first()).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test("charts another player's rating history with no match links", async ({ page }) => {
	await signIn(page, 'oren@example.com', MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}`);
	const history = page.getByRole('region', { name: 'Rating history' });
	const chart = history.getByTestId('rating-chart');
	// It opens on Singles, a main format, for another player too.
	await expect(chart).toHaveAttribute('data-format', 'singles');
	await expect(history.getByText('Demonstration', { exact: true })).toBeVisible();
	await expect(chart.locator('a, [tabindex]')).toHaveCount(0);
	// The backend names a singles match to others, but its page is only for its players.
	await history.getByRole('radio', { name: "Women's doubles" }).click();
	await expect(chart).toHaveAttribute('data-format', 'doubles_women');
	await history.getByRole('button', { name: 'Show as table' }).click();
	const table = history.getByRole('table');
	await expect(table.getByRole('row')).toHaveCount(3);
	await expect(table.getByRole('link')).toHaveCount(0);
	await expect(page.locator('main')).not.toContainText(/OPEN rating/i);
});
