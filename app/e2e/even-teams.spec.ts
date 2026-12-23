import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// Find even teams (frontend#916), against PUBLIC_API_MOCK=all, signed in as Tamsin Vale. Every
// player and every chance here is made up.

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
const TEAMS = `${CHANCE}/teams`;

const SECOND = 'Second player: name or OPEN Code';
const THIRD = 'Third player: name or OPEN Code';
const FOURTH = 'Fourth player: name or OPEN Code';

const find = (page: Page) => page.getByRole('button', { name: 'Find even teams' });
const answer = (page: Page) => page.getByRole('region', { name: 'Three ways to split' });
const wayIn = (page: Page) => page.getByRole('region', { name: 'Even teams' });
const badge = (page: Page) => page.getByRole('button', { name: 'Demonstration, what this means' });
const group = (page: Page, name: string) =>
	page.getByRole('list', { name, exact: true }).getByRole('listitem');

/** Every question about a match this page sends to the backend, from now on. */
function questions(page: Page): string[] {
	const asked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/me/match-prediction') asked.push(url.search);
	});
	return asked;
}

/** The made-up chance with each partner. Set before the page that asks is opened. */
async function chances(page: Page, by: Record<string, number | 'fail'>) {
	await page.evaluate((wanted) => {
		window.__openMock!.edit((state) => {
			state.predictionsByPartner = wanted;
		});
	}, by);
}
const FULL = { [first.code]: 40, [second.code]: 35, [oren.code]: 48 };

async function addCode(page: Page, label: string, code: string, name = code) {
	await page.getByLabel(label).fill(code);
	await page.getByLabel(label).press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
}

async function addThree(page: Page) {
	await addCode(page, SECOND, first.code, first.displayName);
	await addCode(page, THIRD, second.code, second.displayName);
	await page.getByLabel(FOURTH).fill('quill');
	await page.getByRole('option', { name: oren.displayName }).click();
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('from Check your chance, one press lists the three ways, the most even first', async ({
	page
}) => {
	await chances(page, FULL);
	await page.goto(CHANCE);
	await wayIn(page).getByRole('link', { name: 'Find even teams' }).click();
	await expect(page).toHaveURL(TEAMS);
	await expect(page).toHaveTitle('Find even teams · Tamsin Vale · OPEN Pickleball');
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })
	).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('radio', { name: 'Singles' })).toBeDisabled();

	const asked = questions(page);
	await addThree(page);
	expect(asked).toEqual([]);
	await find(page).click();
	await expect(group(page, 'Most even')).toContainText(`You and ${oren.displayName}`);
	await expect(group(page, 'Most even')).toContainText('48%');
	await expect(group(page, 'Next')).toContainText('40%');
	await expect(group(page, 'Least even')).toContainText('35%');
	await expect(group(page, 'The four players')).toHaveCount(4);
	await expect(badge(page)).toHaveCount(1);
	expect(asked).toHaveLength(3);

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
	await expect(page.getByLabel(SECOND)).toBeFocused();
});

test('after one failed request no teams are the most even, and Try again asks for all', async ({
	page
}) => {
	await chances(page, { ...FULL, [second.code]: 'fail' });
	await page.goto(TEAMS);
	await addThree(page);
	const asked = questions(page);
	await find(page).click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText("We couldn't get all three estimates.");
	await expect(answer(page)).toContainText('No estimate');
	await expect(answer(page)).toContainText('48%');
	await expect(page.getByRole('heading', { name: 'Most even' })).toHaveCount(0);
	expect(asked).toHaveLength(3);
	await alert.getByRole('button', { name: 'Try again' }).click();
	await expect.poll(() => asked.length).toBe(6);
	await expect(find(page)).toBeFocused();
});

test('names a player with no rating, and never says who can not be found', async ({ page }) => {
	await page.goto(TEAMS);
	await addThree(page);
	await page.getByRole('button', { name: `Remove ${oren.displayName}` }).click();
	await addCode(page, FOURTH, kit.code, kit.displayName);
	await find(page).click();
	await expect(page.getByRole('region', { name: 'No estimate yet' })).toContainText(
		`${kit.displayName} has no Doubles rating yet. An estimate needs a rating for every player.`
	);

	await page.getByRole('button', { name: `Remove ${kit.displayName}` }).click();
	await addCode(page, FOURTH, NOBODY);
	await find(page).click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText(
		"One of the players can't be found, or their account isn't active. Check who you picked."
	);
	await expect(alert).not.toContainText(NOBODY);
	await expect(page.getByText('%')).toHaveCount(0);
});

test('there is no way in from Singles', async ({ page }) => {
	await page.goto(`${CHANCE}?format=singles`);
	await expect(page.getByRole('button', { name: 'Check your chance' })).toBeVisible();
	await expect(wayIn(page)).toHaveCount(0);
	await page.getByRole('radio', { name: 'Doubles' }).click();
	await expect(wayIn(page)).toBeVisible();
});

test('with estimates off, there is no way in, no form and no error', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			state.predictionsOff = true;
		})
	);
	for (const path of [CHANCE, TEAMS]) {
		await page.goto(path);
		await expect(page.getByText("Estimates aren't available yet.")).toBeVisible();
		await expect(wayIn(page)).toHaveCount(0);
		await expect(find(page)).toHaveCount(0);
		await expect(page.getByRole('alert')).toHaveCount(0);
	}
});

test("another player's page and the preview go to Insights, and ask nothing", async ({ page }) => {
	const asked = questions(page);
	await page.goto(`/players/${kit.code}/insights/chance/teams`);
	await expect(page).toHaveURL(`/players/${kit.code}/insights`);
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await page.goto(`${TEAMS}?preview=1`);
	await expect(page).toHaveURL(`${INSIGHTS}?preview=1`);
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	expect(asked).toEqual([]);
});

test('works with the keyboard alone', async ({ page }) => {
	await chances(page, FULL);
	await page.goto(TEAMS);
	await expect(page.getByLabel(SECOND)).toBeVisible();
	// A press with nothing picked goes to the first empty box.
	await tabTo(page, find(page));
	await page.keyboard.press('Enter');
	await expect(page.getByLabel(SECOND)).toBeFocused();
	await expect(page.getByLabel(SECOND)).toHaveAccessibleDescription('Pick the second player.');
	for (const [label, player] of [
		[SECOND, first],
		[THIRD, second],
		[FOURTH, oren]
	] as const) {
		const box = page.getByLabel(label);
		if (label !== SECOND) await tabTo(page, box);
		await page.keyboard.type(player.code);
		await page.keyboard.press('Enter');
		await expect(page.getByRole('button', { name: `Remove ${player.displayName}` })).toBeFocused();
	}
	await tabTo(page, find(page));
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('teams-status')).toHaveText(
		`The most even teams are you and ${oren.displayName} against ${first.displayName} and ${second.displayName}. Your team has an estimated 48% chance to win.`
	);
	await expect(find(page)).toBeFocused();
});

for (const width of [320, 375, 1280]) {
	for (const colorScheme of ['dark', 'light'] as const) {
		test(`fits and passes axe at ${width}px (${colorScheme})`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme });
			await chances(page, FULL);
			await page.goto(CHANCE);
			await expect(wayIn(page)).toBeVisible();
			await expectNoAxeViolations(page, { settle: 'finite' });
			await page.goto(TEAMS);
			await find(page).click();
			await expect(page.getByText('Pick the second player.')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await addThree(page);
			await find(page).click();
			await expect(answer(page).getByRole('heading', { level: 2 })).toBeInViewport();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}

for (const width of [320, 390]) {
	test(`the answers fit at 200% text, ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await chances(page, { ...FULL, [second.code]: 'fail' });
		await page.goto(TEAMS);
		await addThree(page);
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await find(page).click();
		const again = page.getByRole('button', { name: 'Try again' });
		await expect(again).toBeVisible();
		await expectNoSidewaysScroll(page);
		// Both buttons sit in a container, so they take the narrow shape (app/AGENTS.md, Large text).
		for (const button of [find(page), again])
			await expect(button).toHaveCSS('padding-left', '32px');
		await page.evaluate(() =>
			window.__openMock!.edit((state) => {
				state.predictionsByPartner = {};
			})
		);
		await again.click();
		await expect(page.getByRole('heading', { name: 'All equally even' })).toBeVisible();
		await expectNoSidewaysScroll(page);
	});
}
