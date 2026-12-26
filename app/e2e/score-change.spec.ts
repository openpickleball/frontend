import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import type { MockSimulation } from '../src/lib/mocks/store';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// Try a score on Check your chance (frontend#806), against PUBLIC_API_MOCK=all, signed in as Tamsin
// Vale. The mock's changes are fixed and made up, and so is every player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const [first, second] = RANKING_PLAYERS;
const CHANCE = `/players/${tamsin.code}/insights/chance`;

const PARTNER = 'Your partner: name or OPEN Code';
const FIRST = 'First opponent: name or OPEN Code';
const SECOND = 'Second opponent: name or OPEN Code';

const check = (page: Page) => page.getByRole('button', { name: 'Check your chance' });
const button = (page: Page) => page.getByRole('button', { name: 'See the change' });
const form = (page: Page) => page.getByRole('group', { name: 'Try a score' });
const kind = (page: Page) => page.getByLabel('Kind of match');
const mine = (page: Page, game = 1) => page.getByLabel(`Game ${game}, your team's points`);
const theirs = (page: Page, game = 1) => page.getByLabel(`Game ${game}, opponents' points`);
const answer = (page: Page) => page.getByRole('region', { name: 'Your estimated change' });

/** Every question about a score that this page sends, from now on. */
function questions(page: Page): URLSearchParams[] {
	const asked: URLSearchParams[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/me/rating-simulation') asked.push(url.searchParams);
	});
	return asked;
}

async function addPlayers(page: Page) {
	for (const [label, player] of [
		[PARTNER, oren],
		[FIRST, first],
		[SECOND, second]
	] as const) {
		await page.getByLabel(label).fill(player.code);
		await page.getByLabel(label).press('Enter');
		await expect(page.getByRole('button', { name: `Remove ${player.displayName}` })).toBeVisible();
	}
}

/** The page with a chance on it, and the form under it. */
async function open(page: Page) {
	await page.goto(CHANCE);
	await addPlayers(page);
	await check(page).click();
	await expect(form(page)).toBeVisible();
}

async function fillIn(page: Page, games: [string, string][] = [['11', '7']], what = 'league') {
	await kind(page).selectOption(what);
	for (const [index, [a, b]] of games.entries()) {
		if (index > 0) await page.getByRole('button', { name: 'Add a game' }).click();
		await mine(page, index + 1).fill(a);
		await theirs(page, index + 1).fill(b);
	}
}

const answerWith = (page: Page, simulation: MockSimulation) =>
	page.evaluate((made) => {
		window.__openMock!.edit((state) => {
			state.simulation = made;
		});
	}, simulation);

/** What of the focused field and its message is behind a bar that is drawn. */
const behindBars = (page: Page) =>
	page.evaluate(() => {
		const drawn = (selector: string) =>
			[...document.querySelectorAll(selector)]
				.map((element) => element.getBoundingClientRect())
				.filter((rect) => rect.height > 0);
		const top = Math.max(...drawn('header').map((rect) => rect.bottom));
		const bottom = Math.min(...drawn('nav[aria-label="Main"]').map((rect) => rect.top));
		const field = document.activeElement!;
		const message = document.getElementById(field.getAttribute('aria-describedby') ?? '');
		return [field, message].flatMap((element) => {
			const rect = element?.getBoundingClientRect();
			return rect && rect.top >= top && rect.bottom <= bottom ? [] : [element?.id ?? 'no message'];
		});
	});

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('asks once whether it is on, then only on a press, and keeps nothing', async ({ page }) => {
	const asked = questions(page);
	await page.goto(CHANCE);
	await addPlayers(page);
	expect(asked).toHaveLength(0);
	await check(page).click();
	await expect(form(page)).toBeVisible();
	// The question that is wrong on purpose: you on both sides.
	expect(asked).toHaveLength(1);
	expect(asked[0].getAll('team')).toEqual(asked[0].getAll('opponents'));
	await expect(page.locator('#main section h2')).toHaveText([
		'Your estimated chance',
		'Even teams'
	]);

	await fillIn(page, [
		['11', '7'],
		['9', '11'],
		['11', '5']
	]);
	expect(asked).toHaveLength(1);
	await button(page).click();
	await expect(page.getByTestId('score-change')).toHaveText('+0.02');
	await expect(answer(page)).toContainText(
		'By our estimate, your Doubles rating would go up by 0.02.'
	);
	await expect(answer(page)).toContainText(
		'For 11–7, 9–11, 11–5 in a league match, best of 3 games to 11, win by 2, with side-out scoring.'
	);
	await expect(
		answer(page).getByRole('button', { name: 'Pilot rating, what this means' })
	).toHaveCount(1);
	expect(asked).toHaveLength(2);
	expect(asked[1].getAll('games')).toEqual(['11-7', '9-11', '11-5']);
	expect(asked[1].get('match_type')).toBe('league');

	const kept = await page.evaluate(() =>
		JSON.stringify([
			location.href,
			history.state,
			{ ...localStorage },
			// The mocks keep their own made-up backend there, which holds every player.
			Object.entries(sessionStorage).filter(([key]) => !key.startsWith('open-mock-state'))
		])
	);
	for (const text of [oren.code, first.code, second.code, '11-7', 'league', '0.0213']) {
		expect(kept).not.toContain(text);
	}

	// Another player takes the chance and the answer. The score is still there for the next one.
	await page.getByRole('button', { name: `Remove ${first.displayName}` }).click();
	await expect(answer(page)).toHaveCount(0);
	await expect(form(page)).toHaveCount(0);
	await page.getByLabel(FIRST).fill(first.code);
	await check(page).click();
	await expect(form(page)).toBeVisible();
	await expect(mine(page, 3)).toHaveValue('11');
	expect(asked).toHaveLength(2);
});

test('says why a win would lower the rating, and why a match would not count', async ({ page }) => {
	await open(page);
	await fillIn(page);
	await answerWith(page, { outcome: 'estimated', change: -0.019 });
	await button(page).click();
	await expect(page.getByTestId('score-change')).toHaveText('−0.02');
	await expect(answer(page)).toContainText(
		'You were expected to win a larger share, so this win would lower it.'
	);
	await answerWith(page, { outcome: 'repeat_limit' });
	await button(page).click();
	await expect(page.getByRole('region', { name: 'No change' })).toContainText(
		'The same two teams have already reported as many matches themselves as OPEN counts in 90 days.'
	);
	await answerWith(page, { status: 429 });
	await button(page).click();
	await expect(page.getByRole('alert')).toContainText('Try again in 20 seconds.');
	await answerWith(page, { status: 503 });
	await button(page).click();
	await expect(page.getByRole('alert')).toContainText("We can't try a score right now.");
	await expect(mine(page)).toHaveValue('11');
});

test('while it is off, the page has no trace of it', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			state.simulationsOff = true;
		})
	);
	await page.goto(CHANCE);
	await addPlayers(page);
	const answered = page.waitForResponse((r) => r.url().includes('/me/rating-simulation'));
	await check(page).click();
	expect((await answered).status()).toBe(404);
	await expect(page.getByTestId('win-percent')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Even teams' })).toBeVisible();
	await expect(form(page)).toHaveCount(0);
	await expect(page.locator('#main')).not.toContainText(/try(ing)? a score/i);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('turned off between, a press says so and has focus', async ({ page }) => {
	await open(page);
	await fillIn(page);
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			state.simulationsOff = true;
		})
	);
	await button(page).click();
	await expect(page.getByText("Trying a score isn't available right now.")).toBeFocused();
	await expect(form(page)).toHaveCount(0);
	await expect(page.getByTestId('win-percent')).toBeVisible();
});

// Another tab shares the cookie. The backend then answers for the partner, whose change is not the
// one of the player on the page.
for (const [when, sent] of [
	['before the press', 0],
	['while the question is out', 1]
] as const) {
	test(`the partner signs in ${when}: no change shows, and the page follows`, async ({ page }) => {
		await open(page);
		await fillIn(page);
		const asked = questions(page);
		await page.evaluate(
			({ email, early }) => {
				// Every change and title of one that shows from here on.
				const seen: string[] = [];
				Object.assign(window, { __seen: seen });
				new MutationObserver(() => {
					const figure = document.querySelector('[data-testid="score-change"]');
					if (figure) seen.push(figure.textContent.trim());
					for (const title of document.querySelectorAll('#main h2')) {
						if (title.textContent.includes('Your estimated change')) seen.push('the title');
					}
				}).observe(document.body, { subtree: true, childList: true, characterData: true });

				const signIn = () =>
					window.__openMock!.edit((state) => {
						state.session!.email = email;
					});
				if (early) return signIn();
				const real = window.fetch;
				window.fetch = (input, init) => {
					const url = input instanceof Request ? input.url : String(input);
					if (url.includes('/me/rating-simulation')) signIn();
					return real(input, init);
				};
			},
			{ email: oren.accountEmail, early: sent === 0 }
		);
		await button(page).click();
		await expect
			.poll(async () => ({
				path: new URL(page.url()).pathname,
				seen: await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen),
				asked: asked.length
			}))
			.toEqual({ path: `/players/${tamsin.code}/insights`, seen: [], asked: sent });
		await expect(page.getByRole('heading', { level: 1, name: tamsin.displayName })).toBeVisible();
		await expect(form(page)).toHaveCount(0);
	});
}

test('works with the keyboard alone', async ({ page }) => {
	await open(page);
	await expect(check(page)).toBeFocused();
	await tabTo(page, button(page));
	await page.keyboard.press('Enter');
	await expect(kind(page)).toBeFocused();
	await expect(kind(page)).toHaveAccessibleDescription('Choose the kind of match.');
	await page.keyboard.press('T');
	await expect(kind(page)).toHaveValue('tournament');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('radio', { name: '11' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('radio', { name: '15' })).toBeChecked();
	await tabTo(page, mine(page));
	await page.keyboard.type('15');
	await page.keyboard.press('Tab');
	await page.keyboard.type('9');
	await tabTo(page, button(page));
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('score-status')).toHaveText(
		'By our estimate, your Doubles rating would go up by 0.02.'
	);
	await expect(button(page)).toBeFocused();
	await expect(answer(page)).toContainText('For 15–9 in a tournament match, one game to 15');
});

for (const size of ['100%', '200%']) {
	test(`a tap goes to the wrong field, clear of the bars, at ${size} text`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await open(page);
		await page.evaluate((fontSize) => {
			document.documentElement.style.fontSize = fontSize;
		}, size);
		await button(page).tap();
		await expect(kind(page)).toBeFocused();
		await expect.poll(() => behindBars(page)).toEqual([]);

		await kind(page).selectOption('league');
		await mine(page).fill('11');
		await theirs(page).fill('10');
		// Focus is in a score, whose keyboard is up on a phone: one tap is enough.
		await button(page).tap();
		await expect(mine(page)).toBeFocused();
		await expect(mine(page)).toHaveAccessibleDescription(
			'Game 1: the winner must win by 2 points.'
		);
		await expect.poll(() => behindBars(page)).toEqual([]);
		await theirs(page).fill('9');
		await button(page).tap();
		await expect(page.getByTestId('score-change')).toBeInViewport();
	});
}

for (const width of [320, 375, 1280]) {
	for (const colorScheme of ['dark', 'light'] as const) {
		test(`fits and passes axe at ${width}px (${colorScheme})`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme });
			await open(page);
			await button(page).click();
			await expect(page.getByText('Choose the kind of match.')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await fillIn(page, [
				['11', '7'],
				['9', '11'],
				['11', '5'],
				['3', '11'],
				['12', '10']
			]);
			await button(page).click();
			await expect(page.getByTestId('score-change')).toBeInViewport();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
