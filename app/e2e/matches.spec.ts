import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import {
	CLUB_MATCH,
	COUNTED_EVENT_MATCH,
	EVENT_MATCH,
	MATCHES,
	MOCK_PASSWORD,
	PLAYERS,
	SENDING_APP,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { clientNav, expectNoAxeViolations, signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all (see playwright.config.ts), signed in as player@example.com
// (Tamsin Vale), who has 28 matches: 20 on the first page, 8 on the second. Every test gets a new
// browser context, so the mock backend starts from its seed data each time.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const matchCode = (random: string) => buildCode('match', random);

// Seed matches waiting on Tamsin (the two the other side confirmed) and one she confirmed herself.
const WAITING_ON_ME = matchCode('7QK2H9WD3NF');
const WAITING_ON_ME_TOO = matchCode('3FTB8ZRMK6P');
const ALREADY_CONFIRMED_BY_ME = matchCode('X4NC2GHJ9VQ');

// Disputed matches. Tamsin disputed the oldest one alone, so she can withdraw it. She withdrew
// her dispute of R5GK9WBD2XF, and Bea's dispute keeps it disputed. Two more are disputed by
// another player: the Event match and the Club-only match.
const MY_DISPUTE = matchCode(
	MATCHES.find(
		(m) =>
			m.status === 'disputed' &&
			m.decisions.every((d) => d.player === 'tamsin' && d.decision === 'dispute')
	)!.random
);
const STILL_DISPUTED = matchCode('R5GK9WBD2XF');
const EVENT_DISPUTE = matchCode(EVENT_MATCH);
const CLUB_DISPUTE = matchCode(CLUB_MATCH);

// Held matches, both confirmed. Rosa's team and the other match vouched for the first, so
// Tamsin's vouch ends its hold. Tamsin vouched for the second already.
const HELD = matchCode('H2ZA6TQN4CJ');
const HELD_VOUCHED = matchCode('6YEM3HNV8QT');

// A confirmed match between Oren and Bea. Tamsin is not in it, so she cannot read it.
const NOT_HERS = matchCode('C4VD8RME2TX');

// The oldest match she is in: past the first page of her history, and still one request by URL.
const oldest = MATCHES.filter((m) => [...m.teamA, ...m.teamB].includes('tamsin')).reduce((a, b) =>
	a.playedOn <= b.playedOn ? a : b
);

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

/** The status panel's action buttons. The info button by its title is not one. */
function actionButtons(panel: Locator) {
	return panel.locator('button:not([data-slot="info-button"])');
}

/** The filter pills on Matches, in order. */
const PILLS = ['Needs you', 'Waiting', 'On hold', 'Disputed', 'Confirmed', 'Voided'] as const;

/** Opens the Filter popover, where the pills are. Does nothing when it is already open. */
async function openFilter(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Filter matches' });
	if (await dialog.isVisible()) return;
	await page.getByRole('button', { name: 'Filter' }).click();
	await expect(dialog).toBeVisible();
}

/** A status pill in the Filter popover (open it first with `openFilter`). Needs you carries its count, as in "Needs you, 3". */
function pill(page: Page, name: (typeof PILLS)[number]) {
	return page.getByRole('group', { name: 'Status' }).getByRole('button', {
		name: name === 'Needs you' ? /^Needs you(, \d+)?$/ : new RegExp(`^${name}$`)
	});
}

/** How many seed matches she played in. */
const HERS = MATCHES.filter((m) => [...m.teamA, ...m.teamB].includes('tamsin')).length;

/** Her seed matches with a status, by code. */
const hersWith = (status: string) =>
	MATCHES.filter((m) => m.status === status && [...m.teamA, ...m.teamB].includes('tamsin')).map(
		(m) => matchCode(m.random)
	);

/** The tags of a row, or of the match page, as drawn. */
async function tagsIn(container: Locator): Promise<string[]> {
	const tags = container.getByTestId('match-tags').first();
	await expect(tags).toBeVisible();
	const texts = await tags.locator('[data-slot="badge"]').allTextContents();
	return texts.map((tag) => tag.trim());
}

function rowFor(page: Page, code: string) {
	return page.locator(`a[href$="/matches/${code}"]`);
}

test.describe('home', () => {
	test('is her own profile: name, code with Copy, links, ratings, stats and recent matches', async ({
		page
	}) => {
		await expect(page).toHaveTitle('Tamsin Vale · OPEN Pickleball');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tamsin Vale');
		// The same sections, in the same order, as her public profile. Made-up fixture data.
		const sections = page.getByRole('heading', { level: 2 });
		await expect(sections.first()).toHaveText('Current ratings');
		await expect(sections.last()).toHaveText('Recent matches');
		await expect(page.getByRole('heading', { level: 2, name: 'Needs you' })).toHaveCount(0);

		// The code with Copy. The link to the public profile moved to Profile visibility, and the
		// account menu holds Settings only.
		await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
		await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'See your public profile' })).toHaveCount(0);
		await expect(page.locator('#main').getByRole('link', { name: 'Edit details' })).toHaveCount(0);
	});

	test('shows her 5 most recent matches, and All matches', async ({ page }) => {
		const recent = page.getByTestId('player-matches');
		await expect(recent.getByTestId('feed-row')).toHaveCount(5);
		// Each opens its match page, where she confirms, disputes or vouches: the whole row is the
		// link.
		for (const row of await recent.getByTestId('feed-row').all()) {
			expect(await row.evaluate((element) => element.tagName)).toBe('A');
		}
		// No Show more on Home: All matches has the rest.
		await expect(recent.getByRole('button', { name: 'Show more' })).toHaveCount(0);
		await expect(recent.getByRole('link', { name: 'All matches' })).toHaveAttribute(
			'href',
			`/players/${tamsin.code}/matches`
		);
		// Record a match is in the nav, not on Home.
		await expect(page.getByRole('main').getByRole('link', { name: 'Record a match' })).toHaveCount(
			0
		);
		await recent.getByRole('link', { name: 'All matches' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
	});

	test('shows each recent match as a scoreboard, her team first, and a rating line on each', async ({
		page
	}) => {
		const recent = page.getByTestId('player-matches');
		const rows = recent.getByTestId('feed-row');
		// Newest first. Made-up fixture data: the 8 Nov match counted and cost her 0.03.
		const teams = rows.first().getByTestId('feed-team');
		await expect(teams.first().getByTestId('feed-names')).toHaveText(
			/Tamsin Vale\s*and\s*Oren Quill/
		);
		await expect(teams.nth(1).getByTestId('feed-names')).toHaveText(
			/Bea Marlowe\s*and\s*Kit Ashdown/
		);
		await expect(rows.first().getByTestId('feed-top')).toContainText('Doubles · Sat 14 Nov');
		const counted = rows.filter({ hasText: 'Doubles · Sun 8 Nov' });
		await expect(counted.getByTestId('feed-rating')).toHaveText('Rating \u22120.03');
		await expect(counted.getByTestId('feed-result')).toHaveText('Lost');
		// A pending match is not rated, and no row shows a point difference.
		await expect(rows.first().getByTestId('feed-rating')).toHaveText('Not rated');
		await expect(recent.getByTestId('feed-rating')).toHaveCount(await rows.count());
		await expect(recent).not.toContainText('points');
		// The whole row opens the match page, and the names are plain text, not links.
		await expect(counted).toHaveAttribute('href', `/matches/${matchCode('D9PW5KXE7RM')}`);
		await expect(rows.first().getByRole('link', { name: 'Oren Quill' })).toHaveCount(0);
	});

	for (const width of [320, 1280]) {
		test(`does not scroll sideways at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			await page.reload();
			await expect(page.getByTestId('player-matches')).toBeVisible();
			const scroll = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(scroll).toBe(0);
		});
	}

	test('has no WCAG 2.1 AA violations, in either theme', async ({ page }) => {
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/');
			await expect(page.getByTestId('player-matches')).toBeVisible();
			await expectNoAxeViolations(page);
		}
	});
});

test.describe('home needs you count', () => {
	const bell = (page: Page) => page.getByTestId('notifications-bell').filter({ visible: true });

	test('shows the same count on the bell and in the Needs you filter', async ({ page }) => {
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, 3 need you/);
		await expect(bell(page).getByTestId('needs-you-badge')).toHaveText('3');

		await page.goto('/matches?show=needs-you');
		await openFilter(page);
		await expect(page.getByTestId('range')).toHaveText('1–3 of 3');
		await expect(pill(page, 'Needs you')).toHaveAccessibleName('Needs you, 3');
		expect(await tagsIn(page.getByTestId('match-row').first())).toEqual(['Needs your vouch']);

		// The side nav's logo row from 1024px carries the same bell, and Home has no badge.
		await page.setViewportSize({ width: 1280, height: 800 });
		await expect(bell(page).getByTestId('needs-you-badge')).toHaveText('3');
		const side = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
		await expect(side.getByTestId('needs-you-badge')).toHaveCount(0);
	});

	test('drops the count when she confirms a match, and clears it when nothing is left', async ({
		page
	}) => {
		await expect(bell(page).getByTestId('needs-you-badge')).toHaveText('3');

		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME_TOO).click();
		await page.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, 2 need you/);

		await page.goto(`/matches/${WAITING_ON_ME}`);
		await page.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
		await expect(bell(page)).toHaveAccessibleName(/^Notifications, 1 needs you/);

		await page.goto(`/matches/${HELD}`);
		await page.getByRole('button', { name: 'This match really happened' }).click();
		await page
			.getByRole('alertdialog', { name: 'Vouch for this match?' })
			.getByRole('button', { name: 'Vouch for match' })
			.click();
		await expect(page.getByText(/^Vouched\./)).toBeVisible();
		await expect(bell(page).getByTestId('needs-you-badge')).toHaveCount(0);

		// The Needs you pill drops to 0 with the badge, and keeps its room.
		await page.goto('/matches');
		await openFilter(page);
		await expect(pill(page, 'Needs you')).toHaveAccessibleName('Needs you, 0');
	});
});

test.describe('match history', () => {
	test('says matches always show to signed-in players, with no switch to hide them', async ({
		page
	}) => {
		await page.goto('/profile/privacy');
		const row = page.getByTestId('privacy-history-fixed');
		await expect(row).toContainText('Matches and ratings');
		await expect(row).toContainText(
			"Your confirmed matches, rating history and singles and doubles ratings. Always shown to signed-in players. Your mixed, men's and women's doubles ratings follow Gender above."
		);
		await expect(page.getByRole('switch', { name: 'Match history' })).toHaveCount(0);
	});

	test('has a Home breadcrumb above the profile header, like other pages', async ({ page }) => {
		await page.goto('/matches');
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		const back = page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Home', exact: true });
		await expect(back).toHaveAttribute('href', '/');
		await back.click();
		await expect(page).toHaveURL(/\/$/);
	});

	test('pages forward and back', async ({ page }) => {
		await page.goto('/matches');
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
		await expect(page.getByTestId('match-row')).toHaveCount(20);
		await expect(page.getByRole('link', { name: 'Newer' })).toHaveAttribute(
			'aria-disabled',
			'true'
		);

		await page.getByRole('link', { name: 'Older' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?page=2$/);
		await expect(page.getByTestId('range')).toHaveText('21–28 of 28');
		await expect(page.getByTestId('match-row')).toHaveCount(8);
		await expect(page.getByRole('link', { name: 'Older' })).toHaveAttribute(
			'aria-disabled',
			'true'
		);

		await page.getByRole('link', { name: 'Newer' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
	});

	test('leads each row with the players, with the Event and the rating change under the date', async ({
		page
	}) => {
		await page.goto('/matches');
		const rows = page.getByTestId('match-row');
		await expect(rows.first().getByTestId('row-players')).toHaveText(
			'With Oren Quill vs Bea Marlowe & Kit Ashdown'
		);
		await expect(rows.first()).toContainText('Doubles · Sat 14 Nov');
		// Made-up fixture data: a counted match under an Event, and one with no Event.
		const withEvent = rows.filter({ hasText: 'Doubles · Sun 25 Oct' });
		await expect(withEvent.getByTestId('row-event')).toHaveText('Larkspur Winter League');
		await expect(withEvent.getByTestId('row-rating')).toHaveText('Rating +0.02');
		const noEvent = rows.filter({ hasText: 'Doubles · Tue 27 Oct' });
		await expect(noEvent.getByTestId('row-event')).toHaveCount(0);
		await expect(noEvent.getByTestId('row-rating')).toHaveText('Rating +0.04');
		// Every row says what it did to her rating, in its link's name too. No point difference.
		await expect(rows.first().getByTestId('row-rating')).toHaveText('Not rated');
		await expect(rows.first()).toHaveAccessibleName(/\. Not rated\.$/);
		await expect(noEvent).toHaveAccessibleName(/ Confirmed\. Rating \+0\.04\.$/);
		await expect(page.getByTestId('row-rating')).toHaveCount(await rows.count());
		await expect(page.getByRole('main')).not.toContainText(/\d points?\b/);
	});

	test('shows a page past the end as empty, with a way back', async ({ page }) => {
		await page.goto('/matches?page=9');
		await expect(
			page.getByRole('heading', { name: 'There are no matches on this page' })
		).toBeVisible();
		await page.getByRole('link', { name: 'Back to the newest' }).click();
		await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
	});

	test('has no WCAG 2.1 AA violations', async ({ page }) => {
		await page.goto('/matches');
		await expect(page.getByTestId('range')).toBeVisible();
		await expectNoAxeViolations(page);
	});
});

test.describe('matches filter', () => {
	test('has a Filter button in the list header, and the pills inside its popover', async ({
		page
	}) => {
		await page.goto('/matches');
		await expect(page.getByRole('heading', { level: 2, name: 'Your matches' })).toBeVisible();
		await expect(page.getByRole('group', { name: 'Status' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Filter' }).click();
		await expect(page.getByRole('dialog', { name: 'Filter matches' })).toBeVisible();
		await expect(page.getByRole('group', { name: 'Status' })).toBeVisible();
		// The pills name nothing in the section title until one is on.
		await pill(page, 'Disputed').click();
		await expect(page.getByRole('heading', { level: 2, name: 'Matches · Disputed' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: 'Filter matches' })).toHaveCount(0);
		// The pick shows without the popover open.
		await expect(page.getByRole('heading', { level: 2, name: 'Matches · Disputed' })).toBeVisible();
	});

	test("lands on the Needs you pick from the bell's Needs you link", async ({ page }) => {
		await page.goto('/');
		await page.getByTestId('notifications-bell').filter({ visible: true }).click();
		await expect(page).toHaveURL('/notifications');
		await page.getByTestId('needs-you-row').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?show=needs-you$/);
		await expect(
			page.getByRole('heading', { level: 2, name: 'Matches · Needs you' })
		).toBeVisible();
		await expect(page.getByTestId('range')).toHaveText('1–3 of 3');
		await openFilter(page);
		await expect(pill(page, 'Needs you')).toHaveAttribute('aria-pressed', 'true');
	});

	test('has six pills in the popover, Needs you with its count, none pressed', async ({ page }) => {
		await page.goto('/matches');
		await openFilter(page);
		const buttons = page.getByRole('group', { name: 'Status' }).getByRole('button');
		await expect(buttons).toHaveCount(PILLS.length);
		for (const [index, name] of PILLS.entries()) {
			await expect(buttons.nth(index)).toHaveAccessibleName(
				name === 'Needs you' ? 'Needs you, 3' : name
			);
			await expect(buttons.nth(index)).toHaveAttribute('aria-pressed', 'false');
		}
		await expect(pill(page, 'Needs you').getByTestId('pill-count')).toHaveText('3');
		// The old All matches and Needs you switch is gone: the only radios are the Format control's.
		await expect(page.getByRole('group', { name: 'Status' }).getByRole('radio')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
		await expect(page.getByTestId('range')).toHaveText(`1–20 of ${HERS}`);
	});

	test('filters by Format, kept in the address, with Clear resetting it', async ({ page }) => {
		const hers = MATCHES.filter((m) => [...m.teamA, ...m.teamB].includes('tamsin'));
		const doubles = hers.filter((m) => m.format === 'doubles').length;
		const singles = hers.filter((m) => m.format === 'singles').length;
		expect(singles).toBeGreaterThan(0);
		const radio = (name: string) =>
			page.getByRole('group', { name: 'Format' }).getByRole('radio', { name, exact: true });

		await page.goto('/matches');
		await openFilter(page);
		await expect(radio('All')).toBeChecked();
		await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);

		await radio('Singles').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?format=singles$/);
		await expect(page.getByRole('heading', { level: 2, name: 'Matches · Singles' })).toBeVisible();
		await expect(page.getByTestId('range')).toHaveText(`1–${singles} of ${singles}`);
		await expect(page).toHaveTitle('Matches, Singles, page 1 of 1 · OPEN Pickleball');
		// The Needs you count is the bell's, in every format.
		await expect(pill(page, 'Needs you')).toHaveAccessibleName('Needs you, 3');

		await pill(page, 'Confirmed').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?format=singles&show=confirmed$/);
		await expect(
			page.getByRole('heading', { level: 2, name: 'Matches · Singles · Confirmed' })
		).toBeVisible();

		// A reload keeps both.
		await page.reload();
		await openFilter(page);
		await expect(radio('Singles')).toBeChecked();
		await expect(pill(page, 'Confirmed')).toHaveAttribute('aria-pressed', 'true');

		await page.getByRole('button', { name: 'Clear filters' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		await expect(radio('All')).toBeChecked();
		await expect(page.getByTestId('range')).toHaveText(`1–20 of ${HERS}`);

		await radio('Doubles').click();
		await expect(page.getByTestId('range')).toHaveText(`1–${Math.min(20, doubles)} of ${doubles}`);
		await radio('All').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
	});

	test('opens Needs you from an old link, and a reload keeps it', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await openFilter(page);
		await expect(pill(page, 'Needs you')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('range')).toHaveText('1–3 of 3');
		await expect(page).toHaveTitle('Matches, Needs you, page 1 of 1 · OPEN Pickleball');
		// To confirm, and the held match her team has not vouched for.
		for (const code of [WAITING_ON_ME, WAITING_ON_ME_TOO, HELD]) {
			await expect(rowFor(page, code)).toBeVisible();
		}
		expect(await tagsIn(rowFor(page, HELD))).toEqual(['Needs your vouch']);
		expect(await tagsIn(rowFor(page, WAITING_ON_ME))).toEqual(['Needs your confirmation']);

		await page.reload();
		await openFilter(page);
		await expect(pill(page, 'Needs you')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('range')).toHaveText('1–3 of 3');
	});

	test('turns on the Disputed pill for an old ?show=disputed link, with only her disputed matches', async ({
		page
	}) => {
		const disputed = hersWith('disputed');
		await page.goto('/matches?show=disputed');
		await openFilter(page);
		await expect(pill(page, 'Disputed')).toHaveAttribute('aria-pressed', 'true');
		await expect(pill(page, 'On hold')).toHaveAttribute('aria-pressed', 'false');
		await expect(page.getByTestId('range')).toHaveText(
			`1–${disputed.length} of ${disputed.length}`
		);
		await expect(page).toHaveTitle('Matches, Disputed, page 1 of 1 · OPEN Pickleball');
		const list = page.getByRole('list', { name: 'Matches · Disputed' });
		await expect(list.getByTestId('match-row')).toHaveCount(disputed.length);
		for (const code of [MY_DISPUTE, STILL_DISPUTED, EVENT_DISPUTE, CLUB_DISPUTE]) {
			expect(await tagsIn(rowFor(page, code))).toEqual(['Disputed']);
		}
		await expect(rowFor(page, HELD)).toHaveCount(0);
	});

	test('lists only the matches tagged On hold for an old ?show=on-hold link', async ({ page }) => {
		await page.goto('/matches?show=on-hold');
		await openFilter(page);
		await expect(pill(page, 'On hold')).toHaveAttribute('aria-pressed', 'true');
		// The held match she still has to vouch for is tagged Needs your vouch, so it is not here.
		await expect(page.getByTestId('range')).toHaveText('1–1 of 1');
		expect(await tagsIn(rowFor(page, HELD_VOUCHED))).toEqual(['On hold']);
		await expect(rowFor(page, HELD)).toHaveCount(0);
	});

	test('lists only the matches with the tag of one pill', async ({ page }) => {
		await page.goto('/matches?page=2');
		await openFilter(page);
		await expect(page.getByTestId('range')).toHaveText(`21–${HERS} of ${HERS}`);

		// Waiting: pending, and her team confirmed.
		await pill(page, 'Waiting').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?show=waiting$/);
		await expect(pill(page, 'Waiting')).toHaveAttribute('aria-pressed', 'true');
		await expect(pill(page, 'Waiting')).toBeFocused();
		await expect(page.getByTestId('range')).toHaveText('1–1 of 1');
		expect(await tagsIn(rowFor(page, ALREADY_CONFIRMED_BY_ME))).toEqual([
			'Waiting for the other team'
		]);
		await expect(rowFor(page, WAITING_ON_ME)).toHaveCount(0);
		await pill(page, 'Waiting').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);

		// A held confirmed match is On hold or Needs your vouch, not Confirmed.
		const confirmed = hersWith('confirmed').filter(
			(code) => code !== HELD && code !== HELD_VOUCHED
		);
		for (const [name, codes] of [
			['Confirmed', confirmed],
			['Voided', hersWith('voided')]
		] as const) {
			await pill(page, name).click();
			await expect(page).toHaveURL(
				new RegExp(`/players/[^/]+/matches\\?show=${name.toLowerCase()}$`)
			);
			await expect(page.getByTestId('range')).toHaveText(`1–${codes.length} of ${codes.length}`);
			for (const code of codes) {
				expect(await tagsIn(rowFor(page, code))).toEqual([name]);
			}
			await expect(rowFor(page, HELD)).toHaveCount(0);
			await expect(rowFor(page, HELD_VOUCHED)).toHaveCount(0);
			await expect(rowFor(page, NOT_HERS)).toHaveCount(0);
			await pill(page, name).click();
			await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		}
	});

	test('lists the matches in any pill that is on, and Clear turns them all off', async ({
		page
	}) => {
		await page.goto('/matches');
		await openFilter(page);
		await pill(page, 'Waiting').click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?show=waiting$/);

		// The keyboard: arrows move along the pills, Space presses one.
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await expect(pill(page, 'Disputed')).toBeFocused();
		await page.keyboard.press('Space');
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches\?show=waiting&show=disputed$/);
		await expect(pill(page, 'Disputed')).toHaveAttribute('aria-pressed', 'true');
		const both = 1 + hersWith('disputed').length;
		await expect(page.getByTestId('range')).toHaveText(`1–${both} of ${both}`);
		await expect(rowFor(page, ALREADY_CONFIRMED_BY_ME)).toBeVisible();
		await expect(rowFor(page, STILL_DISPUTED)).toBeVisible();
		await expect(page).toHaveTitle('Matches, Waiting or Disputed, page 1 of 1 · OPEN Pickleball');

		// A reload keeps both.
		await page.reload();
		await openFilter(page);
		await expect(pill(page, 'Waiting')).toHaveAttribute('aria-pressed', 'true');
		await expect(pill(page, 'Disputed')).toHaveAttribute('aria-pressed', 'true');

		// Clear turns every pill off, shows every match and puts focus on the first pill.
		await page.getByRole('button', { name: 'Clear filters' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		await expect(page.getByTestId('range')).toHaveText(`1–20 of ${HERS}`);
		await expect(pill(page, 'Waiting')).toHaveAttribute('aria-pressed', 'false');
		await expect(pill(page, 'Needs you')).toBeFocused();
		await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
	});

	test('lists every match with every pill on, each once', async ({ page }) => {
		const every = ['needs-you', 'waiting', 'on-hold', 'disputed', 'confirmed', 'voided'];
		await page.goto(`/matches?${every.map((state) => `show=${state}`).join('&')}`);
		await openFilter(page);
		for (const name of PILLS) {
			await expect(pill(page, name)).toHaveAttribute('aria-pressed', 'true');
		}
		await expect(page.getByTestId('range')).toHaveText(`1–20 of ${HERS}`);
		await expect(page).toHaveTitle(/^Matches, page 1 of 2 · /);
		const hrefs = await page
			.getByTestId('match-row')
			.evaluateAll((rows) => rows.map((row) => row.getAttribute('href')));
		expect(new Set(hrefs).size).toBe(hrefs.length);
	});

	test('lists each match under the one pill its tag belongs to, and every match once', async ({
		page
	}) => {
		// The pill's address value, and the tags a row listed under it may carry.
		const tagsOf = {
			'needs-you': ['Needs your confirmation', 'Needs your vouch'],
			waiting: ['Waiting for the other team'],
			'on-hold': ['On hold'],
			disputed: ['Disputed'],
			confirmed: ['Confirmed'],
			voided: ['Voided']
		} as const;
		const bell = page.getByTestId('notifications-bell').filter({ visible: true });
		await expect(bell.getByTestId('needs-you-badge')).toHaveText('3');
		const listed: string[] = [];
		for (const [state, tags] of Object.entries(tagsOf)) {
			const mine: string[] = [];
			for (let number = 1; ; number++) {
				await page.goto(`/matches?show=${state}${number > 1 ? `&page=${number}` : ''}`);
				const range = page.getByTestId('range');
				await expect(range.or(page.getByText('See all matches'))).toBeVisible();
				if ((await range.count()) === 0) break;
				const rows = page.getByTestId('match-row');
				for (const row of await rows.all()) {
					expect(tags).toContain((await tagsIn(row)).join());
					mine.push((await row.getAttribute('href')) ?? '');
				}
				const [, last, total] = /–(\d+) of (\d+)$/.exec((await range.textContent()) ?? '') ?? [];
				if (last === total) break;
			}
			if (state === 'needs-you') {
				// The pill, the bell's badge and the list agree.
				expect(mine).toHaveLength(3);
				await openFilter(page);
				await expect(pill(page, 'Needs you')).toHaveAccessibleName('Needs you, 3');
			}
			listed.push(...mine);
		}
		expect(listed).toHaveLength(HERS);
		expect(new Set(listed).size).toBe(HERS);
	});

	test('keeps the pills when the browser goes back from a match', async ({ page }) => {
		await page.goto('/matches?show=confirmed&show=disputed');
		await rowFor(page, STILL_DISPUTED).click();
		await expect(page).toHaveURL(new RegExp(`/matches/${STILL_DISPUTED}$`));
		await page.goBack();
		await openFilter(page);
		await expect(pill(page, 'Disputed')).toHaveAttribute('aria-pressed', 'true');
		await expect(pill(page, 'Confirmed')).toHaveAttribute('aria-pressed', 'true');
	});

	test('shows every match for an unknown filter', async ({ page }) => {
		await page.goto('/matches?show=held');
		await openFilter(page);
		for (const name of PILLS) {
			await expect(pill(page, name)).toHaveAttribute('aria-pressed', 'false');
		}
		await expect(page.getByTestId('range')).toHaveText(`1–20 of ${HERS}`);
	});

	// One test for each address, because 16 accessibility checks in one are slow (frontend#962).
	for (const [picked, path] of [
		['no pill', '/matches'],
		['Needs you', '/matches?show=needs-you'],
		['Waiting', '/matches?show=waiting'],
		['On hold', '/matches?show=on-hold'],
		['Disputed', '/matches?show=disputed'],
		['Confirmed', '/matches?show=confirmed'],
		['Voided', '/matches?show=voided'],
		['Disputed and On hold', '/matches?show=disputed&show=on-hold']
	]) {
		test(`has no WCAG 2.1 AA violations with ${picked}, in either theme`, async ({ page }) => {
			for (const scheme of ['dark', 'light'] as const) {
				await page.emulateMedia({ colorScheme: scheme });
				await page.goto(path);
				await expect(page.getByTestId('range')).toBeVisible();
				await expectNoAxeViolations(page);
			}
		});
	}

	for (const width of [320, 375]) {
		test(`wraps the pills at ${width}px, each 44px tall, with no sideways scroll`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 740 });
			await page.goto('/matches?show=disputed&show=on-hold');
			await openFilter(page);
			await expect(page.getByTestId('range')).toBeVisible();
			const group = page.getByRole('group', { name: 'Status' });
			const box = (await group.boundingBox())!;
			expect(box.x + box.width).toBeLessThanOrEqual(width);
			const tops = new Set<number>();
			for (const control of await group.getByRole('button').all()) {
				const inner = (await control.boundingBox())!;
				expect(Math.round(inner.height)).toBeGreaterThanOrEqual(44);
				expect(inner.x + inner.width).toBeLessThanOrEqual(width);
				tops.add(Math.round(inner.y));
			}
			expect(tops.size).toBeGreaterThan(1);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
				)
			).toBe(true);
			await expectNoAxeViolations(page);

			// Clear is in the popover, and the arrow keys move along the pills.
			await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();
			await group.getByRole('button').first().focus();
			await page.keyboard.press('ArrowRight');
			await expect(pill(page, 'Waiting')).toBeFocused();
		});
	}

	for (const width of [320, 375]) {
		test(`wraps the tags inside each row with no sideways scroll at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 740 });
			for (const path of ['/matches', '/matches?show=waiting']) {
				await page.goto(path);
				const rows = page.getByTestId('match-row');
				await expect(rows.first()).toBeVisible();
				const fits = await rows.evaluateAll((items) =>
					items.map((row) => {
						const box = row.getBoundingClientRect();
						return [...row.querySelectorAll('[data-slot="badge"], p')].every((child) => {
							const inner = child.getBoundingClientRect();
							return inner.left >= box.left - 0.5 && inner.right <= box.right + 0.5;
						});
					})
				);
				expect(fits.every(Boolean)).toBe(true);
				expect(
					await page.evaluate(
						() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
					)
				).toBe(true);
			}
			// Each row carries one tag.
			await page.goto('/matches?show=needs-you');
			await openFilter(page);
			await expect(rowFor(page, HELD).locator('[data-slot="badge"]')).toHaveCount(1);
		});
	}
});

test.describe('match detail', () => {
	test('confirms a match and shows the new status', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME_TOO).click();
		await expect(page).toHaveURL(new RegExp(`/matches/${WAITING_ON_ME_TOO}$`));
		await expect(
			page.getByRole('heading', { level: 1, name: /^(Singles|Doubles) · \w{3} \d{1,2} \w{3}$/ })
		).toBeVisible();
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Needs your confirmation']);
		await expect(page.getByRole('heading', { name: 'Is this the right score?' })).toBeVisible();

		await page.getByRole('button', { name: 'Confirm score' }).click();

		// Rosa had confirmed already, so Tamsin's confirmation makes it count.
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
		// A confirmed match with nothing else to say drops the panel. The tag says it, and the
		// page title takes focus.
		await expect(page.getByTestId('status-panel')).toHaveCount(0);
		await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
		await expect(page.getByRole('button', { name: 'Confirm score' })).toHaveCount(0);
		// She can still dispute it, from its own section under Details.
		await expect(
			page
				.getByRole('region', { name: 'Something wrong?' })
				.getByRole('button', { name: 'Dispute', exact: true })
		).toBeVisible();

		// The Needs you list no longer asks for it.
		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('match-row')).toHaveCount(2);
		await clientNav(page, '/matches');
		await expect(
			rowFor(page, WAITING_ON_ME_TOO).getByText('Confirmed', { exact: true })
		).toBeVisible();
	});

	test('confirms a match the other team has not, then waits for the other team', async ({
		page
	}) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME).click();
		// Bea's team confirmed it, Tamsin's has not.
		await expect(page.getByText(/The other team confirmed this score/)).toBeVisible();
		await page.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
	});

	test('says it is waiting for the other team when her team already confirmed', async ({
		page
	}) => {
		await page.goto('/matches');
		await rowFor(page, ALREADY_CONFIRMED_BY_ME).click();
		// The API says her team confirmed, so there is nothing to press.
		await expect(page.getByRole('heading', { name: 'Waiting for the other team' })).toBeVisible();
		await expect(page.getByText(/^You confirmed this score,/)).toBeVisible();
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'pending');
		await expect(page.getByRole('button', { name: 'Confirm score' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Dispute' })).toHaveCount(0);
	});

	test('shows her own decision after a dispute', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME).click();
		await page.getByRole('button', { name: "Didn't happen or wrong players" }).click();
		await page
			.getByRole('alertdialog', { name: 'Is this match wrong?' })
			.getByRole('button', { name: 'Dispute match' })
			.click();
		await expect(page.getByText(/You disputed this match/)).toBeVisible();
		// It leaves "Needs you".
		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('match-row')).toHaveCount(2);
	});

	test('disputes a match through the dialog, with Cancel focused first', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME).click();
		await page.getByRole('button', { name: "Didn't happen or wrong players" }).click();

		const dialog = page.getByRole('alertdialog', { name: 'Is this match wrong?' });
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
		await expectNoAxeViolations(page);

		// Cancel changes nothing.
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toBeHidden();
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'pending');

		await page.getByRole('button', { name: "Didn't happen or wrong players" }).click();
		await dialog.getByRole('button', { name: 'Dispute match' }).click();
		await expect(page.getByText('Match disputed')).toBeVisible();
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'disputed');
		await expect(page.getByRole('heading', { name: 'Disputed' })).toBeFocused();
		await expect(page.getByRole('button', { name: 'Confirm score' })).toHaveCount(0);
	});

	test('tabs through the match in reading order and returns focus to Dispute after Cancel', async ({
		page
	}) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		// Wait for the whole page, so a late read can't replace the trail and drop focus.
		await expect(page.getByRole('button', { name: 'Confirm score' })).toBeVisible();
		const back = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', {
			name: 'Matches',
			exact: true
		});
		await back.focus();
		await expect(back).toBeFocused();
		// Confirm, Correct and Dispute come right after the header, before the scoreboard.
		// The header's title and badges have no stop of their own.
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Confirm score' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: 'Correct the score' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(
			page.getByRole('button', { name: "Didn't happen or wrong players" })
		).toBeFocused();

		await page.keyboard.press('Enter');
		const dialog = page.getByRole('alertdialog', { name: 'Is this match wrong?' });
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
		// Tab stays inside the dialog.
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('button', { name: 'Dispute match' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(
			page.getByRole('button', { name: "Didn't happen or wrong players" })
		).toBeFocused();
	});

	test('opens a match from its URL on a fresh page load, with nothing cached', async ({ page }) => {
		const code = matchCode(oldest.random);
		await page.goto(`/matches/${code}`);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(/^(Singles|Doubles) · /);
		await expect(page.getByRole('region', { name: 'Details' }).getByText(code)).toBeVisible();
		await expect(page.getByRole('table', { name: 'Score by game' })).toBeAttached();
		await expectNoAxeViolations(page);
	});

	test('opens a match with the status panel from a link in any status', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'pending');
		await expect(page.getByRole('button', { name: 'Confirm score' })).toBeVisible();
	});

	test('says the same for a match she did not play in as for an unknown code', async ({ page }) => {
		await page.goto(`/matches/${NOT_HERS}`);
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this match" })
		).toBeVisible();
		await expect(page.getByText(/Only the players in a match can see it/)).toBeVisible();
		await expect(page.getByTestId('status-panel')).toHaveCount(0);
		await expectNoAxeViolations(page);
	});

	test('reads the score once, as one table the eye and a screen reader share', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const table = page.getByRole('table', { name: 'Score by game' });
		await expect(table).toBeVisible();
		await expect(table.getByRole('row')).toHaveCount(3);
		await expect(table.getByRole('rowheader').first()).toContainText('Tamsin Vale (you)');
		// Nothing on the page repeats the board for screen readers.
		const score = page.getByRole('region', { name: 'Score', exact: true });
		await expect(score.getByRole('table')).toHaveCount(1);
		await expect(score.locator('[aria-hidden="true"]')).toHaveCount(
			await score.locator('[role="columnheader"] [aria-hidden="true"]').count()
		);
	});

	test('links each named player on the scoreboard to their profile', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const score = page.getByRole('region', { name: 'Score', exact: true });
		const links = score.getByRole('link');
		await expect(links.first()).toHaveAttribute('href', /^\/players\/P-/);
		expect(await links.count()).toBeGreaterThanOrEqual(2);
		await links.first().click();
		await expect(page).toHaveURL(/\/players\/P-/);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});

	test('says so when the code is not one of her matches', async ({ page }) => {
		await page.goto(`/matches/${matchCode('00000000000')}`);
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this match" })
		).toBeVisible();
		await expectNoAxeViolations(page);
		await page.locator('#main').getByRole('link', { name: 'Back to your matches' }).click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
	});

	test('says so when the code is not a match code at all', async ({ page }) => {
		await page.goto('/matches/not-a-code');
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this match" })
		).toBeVisible();
	});

	test('has no WCAG 2.1 AA violations in either theme', async ({ page }) => {
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/matches/${WAITING_ON_ME}`);
			await expect(page.getByTestId('status-panel')).toBeVisible();
			await expectNoAxeViolations(page);
		}
	});
});

test.describe('disputing a confirmed match', () => {
	const COUNTED_EVENT = matchCode(COUNTED_EVENT_MATCH);
	const CONFIRMED = matchCode('D9PW5KXE7RM');
	// No event, no club and no hidden player, so a correction may follow a dispute.
	const CORRECTABLE = matchCode('N3QH7DFR5KZ');
	const something = (page: Page) => page.getByRole('region', { name: 'Something wrong?' });
	const open = (page: Page) =>
		something(page).getByRole('button', { name: 'Dispute', exact: true });
	const confirmDispute = (page: Page) =>
		page
			.getByRole('alertdialog', { name: 'Dispute this match?' })
			.getByRole('button', { name: 'Dispute match' });

	test('disputes a confirmed match from under Details, then withdraws', async ({ page }) => {
		await page.goto(`/matches/${CORRECTABLE}`);
		await expect(something(page)).toContainText('may then be able to correct the score');
		await expect(page.getByTestId('status-panel')).toHaveCount(0);
		await open(page).click();
		await confirmDispute(page).click();

		const panel = page.getByTestId('status-panel');
		await expect(panel).toHaveAttribute('data-status', 'disputed');
		await expect(page.getByRole('heading', { name: 'Disputed' })).toBeFocused();
		await expect(page.getByRole('link', { name: 'Correct the score' })).toBeVisible();
		await expect(something(page)).toHaveCount(0);

		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		await page.getByRole('button', { name: 'Withdraw dispute' }).click();
		await expect(page.getByText('Dispute withdrawn. The match counts again.')).toBeVisible();
		// Her one dispute is used, so the section stays away.
		await expect(page.getByTestId('status-panel')).toHaveCount(0);
		await expect(something(page)).toHaveCount(0);
	});

	test("says some event matches are settled by the event's organizer, and nothing of correcting", async ({
		page
	}) => {
		await page.goto(`/matches/${COUNTED_EVENT}`);
		await expect(something(page)).toContainText("the event's organizer can settle");
		await expect(something(page)).not.toContainText('correct');
	});

	test('offers no second dispute after she disputed, withdrew and confirmed', async ({ page }) => {
		const panel = page.getByTestId('status-panel');
		const neither = page.getByRole('button', {
			name: /^(Dispute|Didn't happen or wrong players|Withdraw my dispute)$/
		});
		await page.goto(`/matches/${WAITING_ON_ME}`);
		await page.getByRole('button', { name: "Didn't happen or wrong players" }).click();
		await page.getByRole('button', { name: 'Dispute match' }).click();
		await expect(panel).toHaveAttribute('data-status', 'disputed');

		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		await page.getByRole('button', { name: 'Withdraw dispute' }).click();
		await expect(panel).toHaveAttribute('data-status', 'pending');
		await expect(neither).toHaveCount(0);

		// Her latest decision is the confirm now, and her one dispute is still used.
		await page.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
		await expect(panel).toHaveCount(0);
		await expect(neither).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
		await expect(something(page)).toHaveCount(0);
		await expect(neither).toHaveCount(0);
	});

	test('fits a 320px phone, and has no WCAG 2.1 AA violations in either theme', async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 740 });
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			for (const code of [CONFIRMED, COUNTED_EVENT, WAITING_ON_ME]) {
				await page.goto(`/matches/${code}`);
				const button = page.locator('#dispute-button');
				await expect(button).toBeVisible();
				const box = (await button.boundingBox())!;
				const around = (await button.locator('xpath=ancestor::section[1]').boundingBox())!;
				expect(box.x + box.width).toBeLessThanOrEqual(around.x + around.width);
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					320
				);
				await expectNoAxeViolations(page);
			}
		}
	});
});

test.describe('disputes', () => {
	test('shows her disputed matches in All, each tagged Disputed, and not under Needs you', async ({
		page
	}) => {
		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('match-row')).toHaveCount(3);
		for (const code of [MY_DISPUTE, STILL_DISPUTED, EVENT_DISPUTE, CLUB_DISPUTE]) {
			await expect(rowFor(page, code)).toHaveCount(0);
		}
		await page.goto('/matches');
		const list = page.getByRole('list', { name: 'Your matches' });
		expect(await tagsIn(list.locator(`a[href$="/matches/${STILL_DISPUTED}"]`))).toEqual([
			'Disputed'
		]);
		// The one she can withdraw is older, on the second page.
		await page.goto('/matches?page=2');
		expect(await tagsIn(rowFor(page, MY_DISPUTE))).toEqual(['Disputed']);
	});

	test('withdraws her dispute, then offers Confirm and no second dispute', async ({ page }) => {
		await page.goto(`/matches/${MY_DISPUTE}`);
		const panel = page.getByTestId('status-panel');
		await expect(panel).toHaveAttribute('data-status', 'disputed');
		await expect(panel.getByText(/You disputed this match/)).toBeVisible();
		await expect(page.getByText(/moderator/i)).toHaveCount(0);

		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		const dialog = page.getByRole('alertdialog', { name: 'Withdraw your dispute?' });
		await expect(dialog.getByText(/can't dispute this match again/)).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
		await dialog.getByRole('button', { name: 'Withdraw dispute' }).click();

		// No one else disputed it and it was pending before, so it waits for confirmation again.
		await expect(page.getByText('Dispute withdrawn.', { exact: true })).toBeVisible();
		await expect(panel).toHaveAttribute('data-status', 'pending');
		await expect(page.getByRole('heading', { name: 'Is this the right score?' })).toBeFocused();
		await expect(panel.getByText(/can't dispute this match again/)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Confirm score' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Dispute', exact: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toHaveCount(0);

		// The tag at the top asks for her confirmation now, as the row does.
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Needs your confirmation']);

		// Needs you: it now needs her confirmation.
		await page.goto('/matches?show=needs-you');
		const row = rowFor(page, MY_DISPUTE);
		await expect(row).toBeVisible();
		expect(await tagsIn(row)).toEqual(['Needs your confirmation']);
	});

	test('keeps Withdraw away when she already withdrew and another player still disputes', async ({
		page
	}) => {
		await page.goto(`/matches/${STILL_DISPUTED}`);
		const panel = page.getByTestId('status-panel');
		await expect(panel).toHaveAttribute('data-status', 'disputed');
		await expect(
			panel.getByText(/You withdrew your dispute, but another player still disputes this match/)
		).toBeVisible();
		await expect(actionButtons(panel)).toHaveCount(0);
	});

	test('has no WCAG 2.1 AA violations on home, a disputed match and the dialog, in either theme', async ({
		page
	}) => {
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/matches');
			await expect(rowFor(page, STILL_DISPUTED)).toBeVisible();
			await expectNoAxeViolations(page);

			await page.goto(`/matches/${MY_DISPUTE}`);
			await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toBeVisible();
			await expectNoAxeViolations(page);

			await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
			const dialog = page.getByRole('alertdialog', { name: 'Withdraw your dispute?' });
			await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
			// Axe reads colors mid fade-in otherwise.
			await page.waitForFunction(() =>
				document.getAnimations().every((animation) => animation.playState !== 'running')
			);
			await expectNoAxeViolations(page);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toBeFocused();
		}
	});
});

test.describe('a match reported as another one of the same teams', () => {
	test('says so above Confirm, with a link to the earlier match, and not once she confirmed', async ({
		page
	}) => {
		const earlier = await page.evaluate((code) => {
			let copy = '';
			window.__openMock!.edit((state) => {
				const match = state.matches.find((m) => m.code === code)!;
				const other = state.matches.find((m) => m !== match && m.status === 'voided')!;
				// The voided one becomes an earlier report of the same teams on that day.
				const { teamA, teamB, playedOn, format, gameTarget, scoringType } = match;
				Object.assign(other, { teamA, teamB, playedOn, format, gameTarget, scoringType });
				Object.assign(other, { status: 'pending', games: [{ a: 11, b: 3 }], decisions: [] });
				delete other.event;
				delete other.club;
				other.createdAt = `${playedOn}T08:00:00Z`;
				match.createdAt = `${playedOn}T09:00:00Z`;
				match.anotherMatch = true;
				copy = other.code;
			});
			return copy;
		}, WAITING_ON_ME);
		await page.setViewportSize({ width: 320, height: 700 });
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const panel = page.getByTestId('status-panel');
		const note = panel.getByText(
			'Reported as another match between these teams on this day, not the same one sent twice.'
		);
		await expect(note).toBeVisible();
		await expect(panel.getByRole('link', { name: /^Earlier match: \d+-\d+$/ })).toHaveAttribute(
			'href',
			`/matches/${earlier}`
		);
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await expectNoAxeViolations(page, { settle: 'running' });
		}
		await panel.getByRole('button', { name: 'Confirm score' }).click();
		await expect(note).toHaveCount(0);
	});
});

test.describe('a report an organizer or an app confirmed', () => {
	test('asks her team to confirm it, then shows it as Confirmed and lowers the bell count', async ({
		page
	}) => {
		await page.waitForFunction(() => '__openMock' in window);
		await page.evaluate(
			(code) =>
				(
					window as unknown as { __openMock: { confirmReport: (code: string) => void } }
				).__openMock.confirmReport(code),
			WAITING_ON_ME
		);
		const bell = page.getByTestId('notifications-bell').filter({ visible: true });

		// It is confirmed now, and still one of the three that need her.
		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('range')).toHaveText('1–3 of 3');
		await expect(bell.getByTestId('needs-you-badge')).toHaveText('3');
		expect(await tagsIn(rowFor(page, WAITING_ON_ME))).toEqual(['Needs your confirmation']);
		await rowFor(page, WAITING_ON_ME).click();

		const panel = page.getByTestId('status-panel');
		await expect(panel.getByRole('heading', { name: 'Is this the right score?' })).toBeVisible();
		await expect(
			panel.getByText(
				'The other team confirmed this score, and the match is rated once your team does too.'
			)
		).toBeVisible();
		await expect(actionButtons(panel)).toHaveText(['Confirm score']);
		// Dispute keeps its place under Details, as on every confirmed match.
		await expect(page.getByRole('region', { name: 'Something wrong?' })).toBeVisible();
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await expectNoAxeViolations(page, { settle: 'running' });
		}

		await panel.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByText('Confirmed. The match now counts.')).toBeVisible();
		await expect(panel).toHaveCount(0);
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Confirmed']);
		await expect(bell.getByTestId('needs-you-badge')).toHaveText('2');

		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('range')).toHaveText('1–2 of 2');
		await expect(rowFor(page, WAITING_ON_ME)).toHaveCount(0);
	});
});

test.describe('holds', () => {
	test('lists the held match she can vouch for under Needs you, and tags both holds in All', async ({
		page
	}) => {
		await page.goto('/matches?show=needs-you');
		const needsList = page.getByRole('main');
		const heldRow = needsList.locator(`a[href$="/matches/${HELD}"]`);
		// A held match keeps its status and asks for her vouch.
		expect(await tagsIn(heldRow)).toEqual(['Needs your vouch']);
		// Her team vouched for the other one, so it doesn't need her.
		await expect(needsList.locator(`a[href$="/matches/${HELD_VOUCHED}"]`)).toHaveCount(0);

		await page.goto('/matches');
		const list = page.getByRole('list', { name: 'Your matches' });
		expect(await tagsIn(list.locator(`a[href$="/matches/${HELD}"]`))).toEqual(['Needs your vouch']);
		expect(await tagsIn(list.locator(`a[href$="/matches/${HELD_VOUCHED}"]`))).toEqual(['On hold']);
	});

	test('vouches for a held match through the dialog, and the hold ends', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, HELD).click();
		await expect(page).toHaveURL(new RegExp(`/matches/${HELD}$`));
		const panel = page.getByTestId('status-panel');
		await expect(panel).toHaveAttribute('data-held', 'true');
		await expect(panel.getByRole('heading', { name: 'On hold' })).toBeVisible();
		await expect(panel.getByText(/Another match has the same teams and date/)).toBeVisible();
		await expect(page.getByText(/moderator/i)).toHaveCount(0);

		await page.getByRole('button', { name: 'This match really happened' }).click();
		const dialog = page.getByRole('alertdialog', { name: 'Vouch for this match?' });
		await expect(dialog.getByText(/You can't undo a vouch/)).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
		await dialog.getByRole('button', { name: 'Vouch for match' }).click();

		// Rosa's team and the other match had vouched, so hers was the last vouch.
		await expect(
			page.getByText('Vouched. The hold has ended and the match now counts.')
		).toBeVisible();
		// It is confirmed and no longer held, so the panel goes and the page title takes focus.
		await expect(panel).toHaveCount(0);
		await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
		await expect(page.getByRole('button', { name: 'This match really happened' })).toHaveCount(0);

		// The tags at the top say Confirmed alone now.
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Confirmed']);

		// It left Needs you.
		await page.goto('/matches?show=needs-you');
		await expect(page.getByTestId('match-row')).toHaveCount(2);
		await expect(rowFor(page, HELD)).toHaveCount(0);
	});

	test('says her team vouched already and offers nothing, from a link with nothing cached', async ({
		page
	}) => {
		await page.goto(`/matches/${HELD_VOUCHED}`);
		const panel = page.getByTestId('status-panel');
		await expect(panel.getByRole('heading', { name: 'On hold' })).toBeVisible();
		await expect(panel.getByText(/Your team vouched for this match/)).toBeVisible();
		await expect(actionButtons(panel)).toHaveCount(0);
	});

	test('has no WCAG 2.1 AA violations on Needs you, a held match and the dialog, in either theme', async ({
		page
	}) => {
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/matches?show=needs-you');
			await expect(page.getByTestId('match-row').first()).toBeVisible();
			await expectNoAxeViolations(page);

			await page.goto(`/matches/${HELD}`);
			const vouch = page.getByRole('button', { name: 'This match really happened' });
			await expect(vouch).toBeVisible();
			await expectNoAxeViolations(page);

			await vouch.click();
			const dialog = page.getByRole('alertdialog', { name: 'Vouch for this match?' });
			await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
			// Axe reads colors mid fade-in otherwise.
			await page.waitForFunction(() =>
				document.getAnimations().every((animation) => animation.playState !== 'running')
			);
			await expectNoAxeViolations(page);
			await page.keyboard.press('Escape');
			await expect(vouch).toBeFocused();
		}
	});
});

test.describe('a match an app sent', () => {
	const SENT = matchCode(MATCHES.find((m) => m.sentByApp !== undefined)!.random);
	const rosa = PLAYERS.find((p) => p.key === 'rosa')!;

	/** Give the app another name in the mock state, which a reload keeps. */
	async function renameApp(page: Page, name: string) {
		await page.evaluate(
			([code, name]) =>
				window.__openMock!.edit((state) => {
					state.matches.find((m) => m.code === code)!.sentByApp = { name };
				}),
			[SENT, name] as const
		);
		await page.reload();
	}

	test('names the app in its row and in Details, and offers no correction', async ({ page }) => {
		await page.goto('/matches');
		const row = rowFor(page, SENT);
		await expect(row.getByTestId('row-app')).toHaveText(`Sent by ${SENDING_APP}`);
		await expect(page.getByTestId('row-app')).toHaveCount(1);
		await row.click();

		const details = page.getByRole('region', { name: 'Details' });
		await expect(details.getByText('Sent by', { exact: true })).toBeVisible();
		await expect(details.getByText(SENDING_APP, { exact: true })).toBeVisible();
		await expect(page.getByRole('main')).not.toContainText(/organize/i);
		const wrong = page.getByRole('region', { name: 'Something wrong?' });
		await expect(wrong).not.toContainText('correct');

		// Disputed, it still offers no correction, and the correction page says why.
		await wrong.getByRole('button', { name: 'Dispute', exact: true }).click();
		await page.getByRole('button', { name: 'Dispute match' }).click();
		await expect(page.getByRole('button', { name: 'Withdraw my dispute' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Correct the score' })).toHaveCount(0);
		await page.goto(`/matches/${SENT}/correct`);
		await expect(page.getByTestId('cannot-correct')).toContainText(
			"A match an app sent can't be corrected by its players."
		);
	});

	test('cuts a long name short at 320px, on every page that shows it', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 740 });
		await page.goto('/matches');
		await expect(rowFor(page, SENT)).toBeVisible();
		for (const name of [
			'Northfenwickshireandoxleymeadows'.repeat(8),
			'Oxley Meadows Match Desk '.repeat(10).trim()
		]) {
			await page.goto('/matches');
			await expect(rowFor(page, SENT)).toBeVisible();
			await renameApp(page, name);
			for (const [path, shown] of [
				['/matches', page.getByTestId('row-app')],
				[`/players/${rosa.code}`, page.getByTestId('feed-app')],
				[
					`/matches/${SENT}`,
					page.getByRole('region', { name: 'Details' }).getByText(name, { exact: true })
				]
			] as const) {
				await page.goto(path);
				await expect(shown).toBeVisible();
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth),
					`${path} scrolls sideways`
				).toBeLessThanOrEqual(320);
			}
			await expectNoAxeViolations(page);
		}
	});

	test('says Sent by an app when the app has no name', async ({ page }) => {
		await page.goto('/matches');
		await expect(rowFor(page, SENT)).toBeVisible();
		await renameApp(page, '');
		await expect(page.getByTestId('row-app')).toHaveText('Sent by an app');
		await rowFor(page, SENT).click();
		await expect(
			page.getByRole('region', { name: 'Details' }).getByText('An app', { exact: true })
		).toBeVisible();
	});
});

test.describe('corrections', () => {
	test('corrects a pending match, opens the correction, and links the old match to it', async ({
		page
	}) => {
		await page.goto(`/matches/${WAITING_ON_ME_TOO}`);
		await page.getByRole('link', { name: 'Correct the score' }).click();
		await expect(page).toHaveURL(new RegExp(`/matches/${WAITING_ON_ME_TOO}/correct$`));
		await expect(page.getByRole('heading', { level: 1, name: 'Correct the score' })).toBeVisible();
		await expect(page.getByTestId('fixed-format')).toHaveText('Singles');
		await expect(page.getByText('Rosa Fenwick', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: /^Remove Rosa/ })).toHaveCount(0);
		await expect(page.getByLabel("Game 3, your team's points")).toHaveValue('12');

		await page.getByLabel("Game 3, your team's points").fill('11');
		await page.getByLabel("Game 3, opponents' points").fill('8');
		await page.getByRole('button', { name: 'Save the correction' }).click();

		await expect(page.getByText('Correction saved', { exact: true })).toBeVisible();
		await expect(page).toHaveURL(/\/matches\/M-FXD/);
		const corrected = new URL(page.url()).pathname;
		const panel = page.getByTestId('status-panel');
		await expect(panel).toHaveAttribute('data-status', 'pending');
		await expect(panel.getByText(/You just corrected this match/)).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Waiting for the other team' })).toBeVisible();
		const yours = page
			.getByRole('table', { name: 'Score by game' })
			.getByRole('row')
			.filter({ hasText: 'Tamsin Vale' });
		await expect(yours.getByRole('cell')).toHaveText(['8', '11', '11']);

		// Back to the old match within the visit: it is voided and links to the correction.
		await page.getByRole('link', { name: 'Matches', exact: true }).first().click();
		await rowFor(page, WAITING_ON_ME_TOO).first().click();
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'voided');
		await expect(page.getByRole('link', { name: 'See the corrected match' })).toHaveAttribute(
			'href',
			corrected
		);
	});

	test('corrects a disputed match, and the correction waits on the other team', async ({
		page
	}) => {
		await page.goto(`/matches/${MY_DISPUTE}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'disputed');
		await page.getByRole('link', { name: 'Correct the score' }).click();
		await page.getByLabel("Game 3, your team's points").fill('11');
		await page.getByLabel("Game 3, opponents' points").fill('9');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect(page).toHaveURL(/\/matches\/M-FXD/);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'pending');

		// The tag at the top says the correction waits on the other team.
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Waiting for the other team']);
	});

	test('says the old match is voided when its correction page is opened again', async ({
		page
	}) => {
		await page.goto(`/matches/${WAITING_ON_ME_TOO}/correct`);
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect(page).toHaveURL(/\/matches\/M-FXD/);
		await page.goto(`/matches/${WAITING_ON_ME_TOO}/correct`);
		await expect(page.getByText(/was voided, so there is nothing to correct/)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Save the correction' })).toHaveCount(0);
	});

	test('shows a score the rules refuse on its field', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME_TOO}/correct`);
		await page.getByLabel("Game 1, your team's points").fill('11');
		await page.getByLabel("Game 1, opponents' points").fill('11');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect(page.getByText(/to save this correction/)).toBeVisible();
		await expect(page.getByLabel("Game 1, your team's points")).toHaveAttribute(
			'aria-invalid',
			'true'
		);
	});

	test('the first click on Save works straight after editing a game score', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME_TOO}/correct`);
		await page.getByLabel("Game 1, your team's points").fill('11');
		await page.getByLabel("Game 1, opponents' points").fill('11');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect(
			page.getByRole('alert').filter({ hasText: 'to save this correction' })
		).toBeFocused();
	});

	test('offers no correction on a confirmed match, or one with a hidden player', async ({
		page
	}) => {
		await page.goto(`/matches/${HELD_VOUCHED}`);
		await expect(page.getByTestId('status-panel')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Correct the score' })).toHaveCount(0);
		await page.goto(`/matches/${STILL_DISPUTED}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'disputed');
		await expect(page.getByRole('link', { name: 'Correct the score' })).toHaveCount(0);
	});

	test("names an event match's Event and Club, offers no correction, and says who settles it", async ({
		page
	}) => {
		await page.goto(`/matches/${EVENT_DISPUTE}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'disputed');
		const details = page.getByRole('region', { name: 'Details' });
		await expect(details.getByText('Larkspur Winter League', { exact: true })).toBeVisible();
		await expect(details.getByText('Juniper Court Club', { exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Correct the score' })).toHaveCount(0);
		await page.getByRole('button', { name: 'What does disputed mean?' }).click();
		await expect(
			page.getByRole('dialog', { name: 'What does disputed mean?' }).getByText(/organizer/)
		).toBeVisible();

		// Opened directly, the correction page says why instead of showing the form.
		await page.goto(`/matches/${EVENT_DISPUTE}/correct`);
		await expect(page.getByTestId('cannot-correct')).toContainText("event's organizer");
		await expect(page.getByRole('button', { name: 'Save the correction' })).toHaveCount(0);
	});

	test('names a Club-only match its Club, offers no correction, and leaves organizers out', async ({
		page
	}) => {
		await page.goto(`/matches/${CLUB_DISPUTE}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-status', 'disputed');
		const details = page.getByRole('region', { name: 'Details' });
		await expect(details.getByText('Marshwalk Racquet Club', { exact: true })).toBeVisible();
		await expect(details.getByText('Event', { exact: true })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Correct the score' })).toHaveCount(0);
		await page.getByRole('button', { name: 'What does disputed mean?' }).click();
		const popover = page.getByRole('dialog', { name: 'What does disputed mean?' });
		await expect(popover.getByText(/every player who disputed/)).toBeVisible();
		await expect(popover.getByText(/organizer/)).toHaveCount(0);

		await page.goto(`/matches/${CLUB_DISPUTE}/correct`);
		await expect(page.getByTestId('cannot-correct')).toContainText(
			"can't be corrected by its players"
		);
		// Already disputed, so it isn't told to dispute it.
		await expect(page.getByTestId('cannot-correct')).not.toContainText('dispute the match instead');
		await expect(page.getByRole('button', { name: 'Save the correction' })).toHaveCount(0);
	});

	// Details has two columns on a phone. A cell that sits alone in its line must fill it, or the
	// grid leaves an empty cell next to it. Pixel 7 is a phone width.
	test('leaves no empty cell in Details on a phone, with or without an Event or Club', async ({
		page
	}) => {
		for (const code of [EVENT_DISPUTE, CLUB_DISPUTE, WAITING_ON_ME]) {
			await page.goto(`/matches/${code}`);
			const list = page.getByRole('region', { name: 'Details' }).locator('dl');
			await expect(list.getByText('Match code', { exact: true })).toBeVisible();
			const lonely = await list.evaluate((dl) => {
				const width = dl.getBoundingClientRect().width;
				const cells = [...dl.children].map((cell) => cell.getBoundingClientRect());
				return cells.filter(
					(cell, index) =>
						Math.abs(cell.width - width) >= 1 &&
						!cells.some((other, i) => i !== index && Math.abs(other.top - cell.top) < 1)
				).length;
			});
			expect(lonely, `${code} has a cell alone in its line`).toBe(0);
		}
	});

	test('wraps a long Event or Club name inside Details on a phone', async ({ page }) => {
		await page.goto(`/matches/${EVENT_DISPUTE}`);
		const list = page.getByRole('region', { name: 'Details' }).locator('dl');
		await expect(list.getByText('Larkspur Winter League')).toBeVisible();
		// The fixture names are short, so the test lengthens them in place to one long word.
		const overflow = await list.evaluate((dl) => {
			const long = 'Northfenwickshireandoxleymeadowspickleballassociationwinterleague';
			for (const name of ['Larkspur Winter League', 'Juniper Court Club']) {
				const value = [...dl.querySelectorAll('dd')].find((dd) => dd.textContent === name)!;
				value.textContent = long;
			}
			return [...dl.querySelectorAll('dd'), dl].some((el) => el.scrollWidth > el.clientWidth);
		});
		expect(overflow).toBe(false);
	});

	test('has no WCAG 2.1 AA violations on a pending match and its correction, in either theme', async ({
		page
	}) => {
		for (const scheme of ['dark', 'light'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/matches/${WAITING_ON_ME_TOO}`);
			await expect(page.getByRole('link', { name: 'Correct the score' })).toBeVisible();
			await expectNoAxeViolations(page);

			await page.goto(`/matches/${WAITING_ON_ME_TOO}/correct`);
			await expect(page.getByRole('button', { name: 'Save the correction' })).toBeVisible();
			await expectNoAxeViolations(page);

			await page.getByLabel("Game 1, opponents' points").fill('');
			await page.getByRole('button', { name: 'Save the correction' }).click();
			await expect(page.getByText(/to save this correction/)).toBeVisible();
			await page.waitForFunction(() =>
				document.getAnimations().every((animation) => animation.playState !== 'running')
			);
			await expectNoAxeViolations(page);
		}
	});
});

test.describe('match page status panel', () => {
	/** True when the status panel comes before the scoreboard in the page. */
	async function panelBeforeScore(page: Page): Promise<boolean> {
		const panel = page.getByTestId('status-panel');
		const board = page.getByRole('region', { name: 'Score', exact: true });
		await expect(panel).toBeVisible();
		await expect(board).toBeVisible();
		return panel.evaluate(
			(el, other) => !!(el.compareDocumentPosition(other!) & Node.DOCUMENT_POSITION_FOLLOWING),
			await board.elementHandle()
		);
	}

	test('sits above the scoreboard when she has to confirm', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		await expect(page.getByRole('button', { name: 'Confirm score' })).toBeVisible();
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-tone', 'action');
		expect(await panelBeforeScore(page)).toBe(true);
	});

	test('sits above the scoreboard on a disputed match with nothing for her to do', async ({
		page
	}) => {
		await page.goto(`/matches/${STILL_DISPUTED}`);
		await expect(actionButtons(page.getByTestId('status-panel'))).toHaveCount(0);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-tone', 'disputed');
		expect(await panelBeforeScore(page)).toBe(true);
	});

	test('sits above the scoreboard on a held match, with the warning edge', async ({ page }) => {
		await page.goto(`/matches/${HELD_VOUCHED}`);
		await expect(page.getByTestId('status-panel')).toHaveAttribute('data-tone', 'held');
		expect(await panelBeforeScore(page)).toBe(true);
	});
});

test.describe('event organizer report', () => {
	// Keyboard only, at 360px wide. The mock keeps the report across the reload, as the backend
	// does, so the second report gets its 409.
	test("reports an event's organizer with the keyboard, then gets the open-report answer after a reload", async ({
		page
	}) => {
		await page.setViewportSize({ width: 360, height: 740 });
		await page.goto(`/matches/${EVENT_DISPUTE}`);
		const section = page.getByRole('region', { name: 'Event organizer' });
		const open = section.getByRole('button', { name: 'Report this organizer' });
		await expect(open).toBeVisible();
		await open.focus();
		await page.keyboard.press('Enter');
		const dialog = page.getByRole('dialog', { name: "Report this event's organizer" });
		await expect(dialog.getByText('Larkspur Winter League')).toBeVisible();
		// The organizer is never named, and its code is never shown.
		await expect(dialog.getByText('Larkspur Paddle League')).toHaveCount(0);
		await expect(dialog.getByRole('radio', { name: 'It records wrong results' })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Space');
		await expect(dialog.getByRole('radio', { name: 'It ignores disputes' })).toBeChecked();
		await page.keyboard.press('Tab');
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('button', { name: 'Send report' })).toBeFocused();
		await page.keyboard.press('Enter');

		await expect(dialog).toHaveCount(0);
		const sent = section.getByText(
			"You reported this event's organizer. OPEN Moderators will review it."
		);
		await expect(sent).toBeFocused();
		await expect(open).toHaveCount(0);
		await expect(page.getByText('Report sent to OPEN Moderators.')).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			360
		);

		await page.reload();
		await section.getByRole('button', { name: 'Report this organizer' }).click();
		await dialog.getByRole('radio', { name: 'Something else' }).click();
		await dialog.getByRole('button', { name: 'Send report' }).click();
		await expect(dialog).toHaveCount(0);
		await expect(
			section.getByText(
				'You already have an open report on this organizer. OPEN Moderators will review it.'
			)
		).toBeFocused();
	});

	test('offers no organizer report on a match without an Event', async ({ page }) => {
		for (const code of [CLUB_DISPUTE, WAITING_ON_ME]) {
			await page.goto(`/matches/${code}`);
			await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
			await expect(page.getByRole('region', { name: 'Event organizer' })).toHaveCount(0);
			await expect(page.getByRole('button', { name: 'Report this organizer' })).toHaveCount(0);
		}
	});
});

test.describe('match page header', () => {
	test('is the format and date with the tags, and names the tab the same way', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const title = page.getByRole('heading', { level: 1 });
		await expect(title).toHaveText(/^(Singles|Doubles) · \w{3} \d{1,2} \w{3}$/);
		const [format, date] = (await title.innerText()).split(' · ');
		await expect(page).toHaveTitle(
			`${format}, ${date.split(' ').slice(1).join(' ')} · OPEN Pickleball`
		);
		await expect(title.locator('..')).not.toContainText(/ (beat|lost to) /);
		// The same tags as the match's row on Matches.
		expect(await tagsIn(page.getByRole('main'))).toEqual(['Needs your confirmation']);
		await page.goto('/matches?show=needs-you');
		expect(await tagsIn(rowFor(page, WAITING_ON_ME))).toEqual(['Needs your confirmation']);
	});

	test('copies the match code from Details', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const details = page.getByRole('region', { name: 'Details' });
		await expect(details.getByText(WAITING_ON_ME, { exact: true })).toBeVisible();
		await details.getByRole('button', { name: 'Copy match code' }).click();
		await expect(page.getByText('Match code copied')).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(WAITING_ON_ME);
	});

	test('shows names on the scoreboard with no player codes', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const score = page.getByRole('region', { name: 'Score', exact: true });
		await expect(score.getByText(`${tamsin.displayName} (you)`, { exact: true })).toBeVisible();
		await expect(score.getByText(/^P-/)).toHaveCount(0);
		await expect(score.getByTestId('scoreboard-result')).toHaveCount(0);
	});
});

test.describe('match page breadcrumb', () => {
	/** The Matches step of the trail above the match page's title. */
	function backLink(page: Page) {
		return page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Matches', exact: true });
	}

	test('always goes to Matches, with no filter, whatever page opened the match', async ({
		page
	}) => {
		// From Home.
		const first = page.getByTestId('player-matches').getByTestId('feed-row').first();
		await first.click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		await expect(backLink(page)).toHaveAttribute('href', `/players/${tamsin.code}/matches`);

		// From a filtered Matches page.
		await page.goto('/matches?show=needs-you&page=1');
		await rowFor(page, HELD).click();
		const back = backLink(page);
		await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
		await back.click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	});

	test('goes to Matches from a shared link', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		await expect(backLink(page)).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
	});

	test('still goes to Matches after a correction', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await rowFor(page, WAITING_ON_ME_TOO).click();
		await page.getByRole('link', { name: 'Correct the score' }).click();

		// The correction page's trail goes to the match, and the match goes to Matches.
		const toMatch = page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Match', exact: true });
		await expect(toMatch).toHaveAttribute('href', `/matches/${WAITING_ON_ME_TOO}`);
		await toMatch.click();
		await expect(page).toHaveURL(new RegExp(`/matches/${WAITING_ON_ME_TOO}$`));
		await expect(backLink(page)).toHaveAttribute('href', `/players/${tamsin.code}/matches`);

		await page.getByRole('link', { name: 'Correct the score' }).click();
		await page.getByLabel("Game 3, your team's points").fill('11');
		await page.getByLabel("Game 3, opponents' points").fill('8');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect(page.getByText('Correction saved', { exact: true })).toBeVisible();
		await expect(page).toHaveURL(/\/matches\/M-FXD/);

		const back = backLink(page);
		await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
		await back.click();
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
	});
});

test.describe('scroll position on the way back', () => {
	// The restored position can be a few pixels off, where a row's height rounds.
	const TOLERANCE = 8;

	function tab(page: Page, name: 'Home' | 'Matches') {
		return page
			.getByRole('navigation', { name: 'Main' })
			.filter({ visible: true })
			.getByRole('link', { name: new RegExp(`^${name}`) });
	}

	const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

	/** Scroll down to the last row and open it. Returns where the page was scrolled to. */
	async function openLastRow(page: Page, rows: Locator): Promise<number> {
		const last = rows.last();
		await last.scrollIntoViewIfNeeded();
		await page.evaluate(() => window.scrollBy(0, 200));
		const y = await scrollY(page);
		await last.click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		return y;
	}

	async function expectScrolledTo(page: Page, y: number) {
		await expect.poll(() => scrollY(page)).toBeGreaterThan(y - TOLERANCE);
		expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(TOLERANCE);
	}

	for (const [where, path, range] of [
		['Matches', '/matches', '1–20 of 28'],
		['the second page of Matches', '/matches?page=2', '21–28 of 28'],
		['a filter on Matches', '/matches?show=needs-you', '1–3 of 3']
	] as const) {
		test(`returns to the same place on ${where}, by the back button`, async ({ page }) => {
			await page.goto(path);
			await expect(page.getByTestId('range')).toHaveText(range);
			const rows = page.getByTestId('match-row');

			const y = await openLastRow(page, rows);
			expect(y).toBeGreaterThan(0);
			await page.goBack();
			await expect(page.getByTestId('range')).toHaveText(range);
			await expectScrolledTo(page, y);

			const again = await openLastRow(page, rows);
			await page.goBack();
			await expect(page.getByTestId('range')).toHaveText(range);
			await expectScrolledTo(page, again);
		});
	}

	test('returns to the same place on Home, by the back button', async ({ page }) => {
		const rows = page.getByTestId('player-matches').getByTestId('feed-row');
		await expect(rows.first()).toBeVisible();

		const y = await openLastRow(page, rows);
		expect(y).toBeGreaterThan(0);
		await page.goBack();
		await expect(rows.first()).toBeVisible();
		await expectScrolledTo(page, y);

		const again = await openLastRow(page, rows);
		await page.goBack();
		await expect(rows.first()).toBeVisible();
		await expectScrolledTo(page, again);
	});

	test.describe('on a desktop', () => {
		test.use({ viewport: { width: 1280, height: 800 } });

		test('returns to the same place on Matches by the back button', async ({ page }) => {
			await page.goto('/matches');
			await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
			const y = await openLastRow(page, page.getByTestId('match-row'));
			expect(y).toBeGreaterThan(0);
			await page.goBack();
			await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
			await expectScrolledTo(page, y);
		});
	});

	test('starts at the top after a tap on the nav', async ({ page }) => {
		await page.goto('/matches');
		await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
		expect(await openLastRow(page, page.getByTestId('match-row'))).toBeGreaterThan(0);
		await clientNav(page, '/matches');
		await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
		await expect(page.getByTestId('range')).toHaveText('1–20 of 28');
		expect(await scrollY(page)).toBe(0);

		await page.goto('/');
		const rows = page.getByTestId('player-matches').getByTestId('feed-row');
		await expect(rows.first()).toBeVisible();
		expect(await openLastRow(page, rows)).toBeGreaterThan(0);
		await tab(page, 'Home').click();
		await expect(page).toHaveURL(/\/$/);
		await expect(rows.first()).toBeVisible();
		expect(await scrollY(page)).toBe(0);
	});
});

test.describe('Your rating on a match page', () => {
	const NO_CHANGE = "We don't have a rating change to show for this match.";
	// Made-up fixture data: counted matches with a change, and a pending one with none. A player in
	// the second has an inactive account, so the backend can't explain that change.
	for (const [random, label, text, why] of [
		[
			'N3QH7DFR5KZ',
			'gain',
			'Rating +0.04',
			'Your team won 53% of the points. From the ratings before the match, OPEN expected about ' +
				'46%. You did better than expected, so your rating went up. Matches that players report ' +
				'themselves move ratings less than league or tournament matches. When the same two teams ' +
				'report several within 90 days, each one counts less than the one before.'
		],
		['D9PW5KXE7RM', 'loss', 'Rating −0.03', "We can't explain this change."]
	] as const) {
		test(`shows a ${label} between Score and Details, the same as on its row`, async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 740 });
			await page.goto(`/matches/${matchCode(random)}`);
			const section = page.getByRole('region', { name: 'Your rating' });
			await expect(section.getByTestId('match-rating')).toHaveText(text);
			await expect(section.getByTestId('match-rating-why')).toHaveText(why);
			await expect(
				section.getByRole('button', { name: 'Pilot rating, what this means' })
			).toBeVisible();
			const order = await page.locator('main section h2').allTextContents();
			expect(order.indexOf('Your rating')).toBe(order.indexOf('Score') + 1);
			expect(order.indexOf('Details')).toBe(order.indexOf('Your rating') + 1);
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
				true
			);
		});
	}

	test('says Not rated on a pending match, with no Pilot rating label', async ({ page }) => {
		await page.goto(`/matches/${WAITING_ON_ME}`);
		const section = page.getByRole('region', { name: 'Your rating' });
		await expect(section.getByTestId('match-rating')).toHaveText('Not rated');
		await expect(section.getByTestId('match-rating-why')).toHaveCount(0);
		await expect(section.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(0);
	});

	/** Set the made-up change a match made to her rating, or none, for the next page load. */
	async function setChange(page: Page, code: string, delta: number | undefined) {
		await page.evaluate(
			([of, change]) =>
				window.__openMock!.edit((state) => {
					state.matches.find((match) => match.code === of)!.ratingDelta = change;
				}),
			[code, delta] as const
		);
	}

	// With no change, the match page has the backend's own words for it.
	for (const [delta, text, onPage] of [
		[0, 'No rating change', { id: 'match-rating', text: 'No rating change' }],
		[0.004, 'Rating change under 0.01', { id: 'match-rating', text: 'Rating change under 0.01' }],
		[undefined, 'Rating change not available', { id: 'match-rating-why', text: NO_CHANGE }]
	] as const) {
		test(`says "${text}" on Home and Matches, and "${onPage.text}" on the match page`, async ({
			page
		}) => {
			const code = matchCode('D9PW5KXE7RM');
			await setChange(page, code, delta);
			await page.goto('/');
			await expect(rowFor(page, code).getByTestId('feed-rating')).toHaveText(text);
			await page.goto('/matches');
			await expect(rowFor(page, code).getByTestId('row-rating')).toHaveText(text);
			await expect(page.getByTestId('match-rating-why')).toHaveCount(0);
			await page.goto(`/matches/${code}`);
			await expect(page.getByTestId(onPage.id)).toHaveText(onPage.text);
			await expect(page.getByTestId('match-rating')).toHaveCount(delta === undefined ? 0 : 1);
		});
	}

	test('shows the change and the text about it after Confirm score, without a reload', async ({
		page
	}) => {
		await setChange(page, WAITING_ON_ME, 0.05);
		await page.goto(`/matches/${WAITING_ON_ME}`);
		await expect(page.getByTestId('match-rating')).toHaveText('Not rated');
		await page.getByRole('button', { name: 'Confirm score' }).click();
		await expect(page.getByTestId('match-rating')).toHaveText('Rating +0.05');
		// This made-up match has no expected share.
		await expect(page.getByTestId('match-rating-why')).toHaveText("We can't explain this change.");
	});
});
