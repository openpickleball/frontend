import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// Check your chance (frontend#804), against PUBLIC_API_MOCK=all, signed in as Tamsin Vale. Every
// answer has the mock's fixed, made-up 62%. Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const kit = byKey('kit');
/** Two players with a Doubles rating, whom only their codes find. */
const [first, second] = RANKING_PLAYERS;
/** A well-formed code that no player has. */
const NOBODY = buildCode('player', 'QQQQQQQ');

const INSIGHTS = `/players/${tamsin.code}/insights`;
const CHANCE = `${INSIGHTS}/chance`;

const PARTNER = 'Your partner: name or OPEN Code';
const FIRST = 'First opponent: name or OPEN Code';
const SECOND = 'Second opponent: name or OPEN Code';
const OPPONENT = 'Your opponent: name or OPEN Code';

const check = (page: Page) => page.getByRole('button', { name: 'Check your chance' });
const answer = (page: Page) => page.getByRole('region', { name: 'Your estimated chance' });
const wayIn = (page: Page) => page.getByRole('region', { name: 'Your chance in a match' });
const badge = (page: Page) => page.getByRole('button', { name: 'Pilot rating, what this means' });

/** Every question this page sends to the backend, from now on. */
function questions(page: Page): string[] {
	const asked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/me/match-prediction') asked.push(url.search);
	});
	return asked;
}

async function addCode(page: Page, label: string, code: string, name = code) {
	await page.getByLabel(label).fill(code);
	await page.getByLabel(label).press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
}

async function addDoubles(page: Page) {
	await page.getByLabel(PARTNER).fill('quill');
	await page.getByRole('option', { name: oren.displayName }).click();
	await addCode(page, FIRST, first.code, first.displayName);
	await addCode(page, SECOND, second.code, second.displayName);
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('from Insights, a doubles match gets one estimate, and the trail goes back', async ({
	page
}) => {
	// The mock's matches are in 2026, and the season recap (frontend#807) is by the year.
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto(INSIGHTS);
	await expect(wayIn(page)).toBeVisible();
	await expect(page.locator('#main section h2')).toHaveText([
		'Where you stand',
		'Rating history',
		'Highest rating',
		'Your chance in a match',
		'Stats',
		'Results against your rating',
		'Highlights',
		'Match map',
		'How you play',
		'When you play',
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);
	await wayIn(page).getByRole('link', { name: 'Check your chance' }).click();
	await expect(page).toHaveURL(CHANCE);
	await expect(page).toHaveTitle('Check your chance · Tamsin Vale · OPEN Pickleball');
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })
	).toHaveAttribute('aria-current', 'page');

	const asked = questions(page);
	await addDoubles(page);
	expect(asked).toEqual([]);
	await check(page).click();
	await expect(page.getByTestId('win-percent')).toHaveText('62%');
	await expect(answer(page)).toContainText('Your team has an estimated 62% chance to win.');
	await expect(answer(page).getByRole('list', { name: 'Your team' })).toContainText('3.41');
	await expect(answer(page).getByRole('list', { name: 'Your team' })).toContainText('3.79');
	await expect(answer(page).getByRole('list', { name: 'Opponents' })).toContainText('5.60');
	await expect(answer(page).getByRole('img', { name: /^Reliability: / })).toHaveCount(4);
	await expect(badge(page)).toHaveCount(1);
	expect(asked).toHaveLength(1);

	// Nothing about who was picked is kept.
	const kept = await page.evaluate(() =>
		JSON.stringify([
			location.href,
			history.state,
			{ ...localStorage },
			// The mocks keep their own made-up backend there, which holds every player.
			Object.entries(sessionStorage).filter(([key]) => !key.startsWith('open-mock-state'))
		])
	);
	for (const player of [oren, first, second]) expect(kept).not.toContain(player.code);

	// Another player drops the answer.
	await page.getByRole('button', { name: `Remove ${first.displayName}` }).click();
	await expect(answer(page)).toHaveCount(0);
	await expect(page.getByLabel(FIRST)).toBeFocused();

	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: 'Insights' })
		.click();
	await expect(page).toHaveURL(INSIGHTS);
});

test('a singles match keeps the format, and a player with no rating gets no percentage', async ({
	page
}) => {
	await page.goto(`${INSIGHTS}?format=singles`);
	await wayIn(page).getByRole('link', { name: 'Check your chance' }).click();
	await expect(page).toHaveURL(`${CHANCE}?format=singles`);
	// The button takes a code that is still in the box.
	await page.getByLabel(OPPONENT).fill(oren.code);
	await check(page).click();
	// The mock's Tamsin has no Singles rating.
	const sparse = page.getByRole('region', { name: 'No estimate yet' });
	await expect(sparse).toContainText(
		'You have no Singles rating yet. An estimate needs a rating for every player.'
	);
	await expect(sparse).not.toContainText('%');
	await expect(badge(page)).toHaveCount(1);

	await page.evaluate((code) => {
		window.__openMock!.edit((state) => {
			state.ratings[code].singles = structuredClone(state.ratings[code].doubles!);
		});
	}, tamsin.code);
	await check(page).click();
	await expect(answer(page)).toContainText('You have an estimated 62% chance to win.');
	await expect(answer(page)).toContainText("It hasn't been checked on singles matches yet.");
});

test('a code no player has gets a message that does not say which', async ({ page }) => {
	await page.goto(`${CHANCE}?format=singles`);
	await addCode(page, OPPONENT, NOBODY);
	await check(page).click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText("We can't estimate this match.");
	await expect(alert).toContainText(
		"One of the players can't be found, or their account isn't active. Check who you picked."
	);
	await expect(alert).not.toContainText(NOBODY);
});

test('with estimates off, there is no way in, no form and no error', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			state.predictionsOff = true;
		})
	);
	const answered = page.waitForResponse((r) => r.url().includes('/me/match-prediction'));
	await page.goto(INSIGHTS);
	expect((await answered).status()).toBe(404);
	await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
	await expect(wayIn(page)).toHaveCount(0);
	await page.goto(CHANCE);
	await expect(page.getByText("Estimates aren't available yet.")).toBeVisible();
	await expect(check(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test("another player's page and the preview go to Insights, and ask nothing", async ({ page }) => {
	const asked = questions(page);
	await page.goto(`/players/${kit.code}/insights/chance?format=singles`);
	await expect(page).toHaveURL(`/players/${kit.code}/insights?format=singles`);
	await expect(page.getByRole('heading', { level: 1, name: kit.displayName })).toBeVisible();
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(wayIn(page)).toHaveCount(0);

	await page.goto(`${CHANCE}?format=singles&preview=1`);
	await expect(page).toHaveURL(`${INSIGHTS}?format=singles&preview=1`);
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(wayIn(page)).toHaveCount(0);
	expect(asked).toEqual([]);
});

test('works with the keyboard alone', async ({ page }) => {
	await page.goto(CHANCE);
	const partner = page.getByLabel(PARTNER);
	await expect(partner).toBeVisible();
	// A press with nothing picked goes to the first empty box.
	await tabTo(page, check(page));
	await page.keyboard.press('Enter');
	await expect(partner).toBeFocused();
	await expect(partner).toHaveAccessibleDescription('Pick your partner.');
	await page.keyboard.type('quill');
	await expect(page.getByRole('option', { name: oren.displayName })).toBeVisible();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${oren.displayName}` })).toBeFocused();
	for (const [label, player] of [
		[FIRST, first],
		[SECOND, second]
	] as const) {
		await tabTo(page, page.getByLabel(label));
		await page.keyboard.type(player.code);
		await page.keyboard.press('Enter');
		await expect(page.getByRole('button', { name: /^Remove / }).last()).toBeFocused();
	}
	await tabTo(page, check(page));
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('chance-status')).toHaveText(
		'Your team has an estimated 62% chance to win.'
	);
	await expect(check(page)).toBeFocused();
});

for (const width of [320, 375, 1280]) {
	for (const colorScheme of ['dark', 'light'] as const) {
		test(`fits and passes axe at ${width}px (${colorScheme})`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme });
			await page.goto(INSIGHTS);
			await expect(wayIn(page)).toBeVisible();
			await expectNoAxeViolations(page, { settle: 'finite' });
			await page.goto(CHANCE);
			await check(page).click();
			await expect(page.getByText('Pick your partner.')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await addDoubles(page);
			await check(page).click();
			await expect(page.getByTestId('win-percent')).toBeInViewport();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}

for (const width of [320, 390]) {
	test(`an answer does not scroll sideways at 200% text, ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(CHANCE);
		await addDoubles(page);
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await expectNoSidewaysScroll(page);
		await check(page).click();
		await expect(answer(page)).toBeVisible();
		await expectNoSidewaysScroll(page);
	});
}
