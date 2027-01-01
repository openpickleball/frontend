import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	CAPTAIN_EMAIL,
	CLUBS,
	COUNTED_EVENT_MATCH,
	EVENT_MATCH,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	PLAYERS,
	RANKING_PLAYERS,
	TARNWICK_CLUB,
	THISTLE_BAY,
	VERIFIED_EMAIL,
	WARDEN_EMAIL,
	GRANTED_CLUB
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { setClubs } from './club-members';
import {
	ESTIMATE_SCREENS,
	PROVIDER_SCREENS,
	mainNav,
	signIn,
	signInWithCode,
	turnOnProvider
} from './helpers';
import { COMEBACKS, DECIDING, seedThreeGameMatches } from './three-game-matches';
import { LEAGUE as EVENT, UPLOAD, seedUpload, uploadedMatch } from './uploads';

// Large browser text (frontend#829): with the root font size at 200%, no page scrolls sideways
// on a 320px or 390px phone, in either theme, in the standard layout and the Simple layout.
// Runs against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
/** A well-formed code that no player has. */
const NOBODY = buildCode('player', 'QQQQQQQ');
const PAGES = [
	{ name: 'Insights', path: `/players/${tamsin.code}/insights`, ready: 'Rating history' },
	{
		name: 'Check your chance',
		path: `/players/${tamsin.code}/insights/chance`,
		ready: "Who's playing?"
	},
	{
		name: 'Find even teams',
		path: `/players/${tamsin.code}/insights/chance/teams`,
		ready: "Who's playing?"
	},
	{
		name: 'Season recap',
		path: `/players/${tamsin.code}/insights/recap`,
		ready: 'Your ratings in 2026'
	},
	{
		name: 'Month recap',
		path: `/players/${tamsin.code}/insights/recap/month?month=2026-09`,
		ready: 'matches played'
	},
	{
		name: 'Event recap',
		path: `/players/${tamsin.code}/insights/recap/events/E-SEED-0001`,
		ready: 'A recap needs 2 matches.'
	},
	{
		name: 'Partners',
		path: `/players/${tamsin.code}/insights/partners`,
		ready: 'more matches to compare your results'
	},
	{ name: 'Notifications', path: '/notifications', ready: 'Mark all as read' },
	{ name: 'Profile details', path: '/profile/details', ready: 'Add a picture' },
	{ name: 'Community', path: '/insights/community', ready: "What these results don't show" },
	{ name: 'a club', path: `/clubs/${GRANTED_CLUB}`, ready: 'Larkspur Winter League' },
	{ name: 'Community stats', path: '/community-stats', ready: 'How to opt out' },
	{ name: 'Profile visibility', path: '/profile/privacy', ready: 'Appear in rankings for my area' }
];

async function largeText(page: Page) {
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	});
}

/** How far the page scrolls sideways, in pixels. */
const sideways = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The elements that reach past the right edge, to say what is wrong when a page scrolls. */
const offenders = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('body *')]
			.filter(
				(e) =>
					!e.closest('svg') &&
					e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5
			)
			.slice(0, 6)
			.map((e) => `${e.tagName}.${String(e.getAttribute('class')).slice(0, 40)}`)
			.join(' | ')
	);

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [320, 390]) {
			test(`no page scrolls sideways at 200% text: ${layout} layout, ${scheme}, ${width}px`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 800 });
				await page.emulateMedia({ colorScheme: scheme });
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				if (layout === 'simple') {
					await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
				}
				await largeText(page);
				// The mock's matches are in 2026, and When you play covers one year.
				await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
				for (const { name, path, ready } of PAGES) {
					await page.goto(path);
					await expect(page.getByText(ready, { exact: false }).first(), name).toBeVisible();
					if (name === 'Insights' && layout === 'standard') {
						// Where you stand (frontend#366), from the mock's percentile for her Doubles.
						await expect(page.getByRole('heading', { name: 'Where you stand' })).toBeVisible();
					}
					if (name === 'Insights') {
						// Your age group and division under it (frontend#1001) load after the page.
						await expect(page.getByRole('group', { name: 'In your age group' })).toBeVisible();
						await expect(page.getByRole('group', { name: 'In your division' })).toBeVisible();
						// Highest rating (frontend#365), with both highs, in both layouts.
						await expect(page.getByTestId('highest-rating').locator('dl > div')).toHaveCount(2);
						// Results against your rating (frontend#798) loads after the page, in both layouts.
						await expect(page.getByTestId('results-chart').locator('svg')).toBeVisible();
						// Highlights (frontend#799) loads after the page too, with a bar and its rows.
						await expect(page.getByTestId('gap-bar').locator('svg')).toBeVisible();
						await expect(page.getByRole('list', { name: 'Upsets you won' })).toBeVisible();
						// Match map (frontend#920) loads after the page too.
						await expect(page.getByTestId('map-chart').locator('svg')).toBeVisible();
						// How you play (frontend#788) loads after the page, in both layouts.
						await expect(page.getByTestId('points-won').locator('svg')).toBeVisible();
						await expect(page.getByRole('group', { name: 'Comebacks' })).toBeVisible();
						await expect(page.getByRole('group', { name: 'Deciding games' })).toBeVisible();
						await expect(page.getByTestId('streak-mark')).toHaveCount(9);
						await expect(page.getByTestId('format-split').locator('svg')).toBeVisible();
						// Its two share buttons (frontend#805).
						const howYouPlay = page.getByRole('region', { name: 'How you play' });
						await expect(howYouPlay.getByRole('button', { name: /^Share your/ })).toHaveCount(2);
						// When you play (frontend#790) loads after the page, in both layouts.
						await expect(page.getByTestId('activity-note')).toBeVisible();
						// Milestones (frontend#919) loads after the page too, with 3 of 5 and their share buttons.
						await expect(page.getByTestId('share-milestone')).toHaveCount(3);
						// Opponents you meet most (frontend#917) loads after the page too: 5 of 6 rows.
						await expect(page.getByRole('button', { name: 'Show all opponents' })).toBeVisible();
						// The way to the season recap (frontend#807) loads after the page too.
						await expect(page.getByRole('link', { name: 'See your recap' })).toBeVisible();
					}
					if (name === 'Community') {
						// Matches in OPEN (frontend#793), the rating spread (frontend#792), the ratings by age
						// and gender (frontend#801) and OPEN's own predictions (frontend#803) load after the
						// page too.
						await expect(page.getByTestId('group-row')).toHaveCount(7);
						await expect(page.getByTestId('count-row')).toHaveCount(26);
						await expect(page.getByTestId('spread-marker')).toHaveCount(1);
						const predictions = page.getByRole('region', { name: "Predictions in OPEN's matches" });
						await expect(predictions.getByTestId('prediction-group')).toHaveCount(8);
						for (const method of await predictions.getByText('How this chart is made').all()) {
							await method.click();
						}
						await expect(predictions.getByText('Matches with even chances')).toBeVisible();
					}
					expect(
						await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
					).toBe('32px');
					const over = await sideways(page);
					const who = over === 0 ? '' : await offenders(page);
					expect(over, `${name} scrolls sideways: ${who}`).toBe(0);
				}
			});
		}
	}
}

for (const scheme of ['light', 'dark'] as const) {
	test(`the search by place does not scroll sideways at 200% text, 320px (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await largeText(page);
		await page.goto('/players?by=place');
		const expectFits = async (what: string) => {
			const over = await sideways(page);
			const who = over === 0 ? '' : await offenders(page);
			expect(over, `${what} scrolls sideways: ${who}`).toBe(0);
		};
		const city = page.getByRole('combobox', { name: 'City' });
		const name = page.getByRole('searchbox', { name: 'Name (optional)' });
		const search = page.getByRole('button', { name: 'Search', exact: true });
		await expect(city).toHaveValue('Zorvale, Quenmarch');
		await expectFits('the form');

		await city.fill('edd');
		await expect(page.getByRole('option')).toBeVisible();
		await expectFits('the city list');
		await page.getByRole('option').click();
		await page.getByRole('combobox', { name: 'Look in' }).selectOption('All of Larkenfell');
		await search.click();
		await expect(page.getByRole('button', { name: 'Show more' })).toBeVisible();
		await expectFits('the results');

		// The longest name the search takes, with no place to break. It is in the results' title too.
		const longest = 'Z'.repeat(64);
		await page.evaluate(
			(displayName) =>
				window.__openMock!.edit((state) => {
					state.players.find((p) => p.region === 'Larkenfell')!.displayName = displayName;
				}),
			longest
		);
		await name.fill(longest);
		await search.click();
		await expect(page.getByTestId('place-results').getByRole('listitem')).toHaveCount(1);
		await expectFits('a long name');

		await city.fill('');
		await name.fill('ki');
		await search.click();
		await expect(page.getByText('Choose a city from the list.')).toBeVisible();
		await expectFits('the errors');
	});
}

for (const scheme of ['light', 'dark'] as const) {
	test(`the rating spread's failed reads do not scroll sideways at 200% text, 320px (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await largeText(page);
		// The mock worker answers in the page, so fail the read there.
		await page.addInitScript(() => {
			const real = window.fetch;
			// Read it once: the page soon drops it from its address, maybe before the read goes out.
			const failing = new URLSearchParams(location.search).get('failing');
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				return failing && url.endsWith(failing)
					? new Response('{}', { status: 500 })
					: real(input, init);
			};
		});
		const spread = page.getByRole('region', { name: 'How ratings are spread' });
		for (const [failing, title, charts] of [
			[`/players/${tamsin.code}/ratings`, "Your rating didn't load", 1],
			['/insights/community', "How ratings are spread didn't load", 0]
		] as const) {
			await page.goto(`/insights/community?failing=${failing}`);
			await expect(spread.getByText(title)).toBeVisible();
			await expect(spread.getByTestId('rating-spread')).toHaveCount(charts);
			const over = await sideways(page);
			const who = over === 0 ? '' : await offenders(page);
			expect.soft(over, `${title}, scrolls sideways: ${who}`).toBe(0);
		}
	});

	for (const width of [320, 390]) {
		test(`Home and Share profile do not scroll sideways at 200% text, ${width}px (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await largeText(page);
			await page.goto('/');
			const opener = page.getByRole('button', { name: 'Share profile', exact: true });
			await expect(page.getByTestId('ratings')).toBeVisible();
			const home = await sideways(page);
			expect(home, `Home scrolls sideways: ${home && (await offenders(page))}`).toBe(0);
			// In a narrow container a button's corners are 24px at the default text size, so a label on
			// two lines draws a rounded box, not a tall oval.
			const corner = (button: typeof opener) =>
				button.evaluate((element) => getComputedStyle(element).borderTopLeftRadius);
			expect(await corner(opener)).toBe('48px');
			await opener.click();
			const dialog = page.getByRole('dialog', { name: 'Share your profile' });
			await expect(dialog.getByTestId('profile-link')).toBeVisible();
			const action = dialog.getByRole('button', { name: /^(Share|Copy) link$/ });
			expect(await corner(action)).toBe('48px');
			const over = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
			expect(over, 'the dialog scrolls sideways').toBe(0);
			expect(await sideways(page), 'the page scrolls sideways').toBe(0);
			// The whole QR code fits between the edges, so a camera can read it.
			const qr = (await dialog.getByRole('img').boundingBox())!;
			expect(qr.x).toBeGreaterThanOrEqual(0);
			expect(qr.x + qr.width).toBeLessThanOrEqual(width);
		});
	}

	for (const width of [320, 390]) {
		test(`ready Comebacks and Deciding games do not scroll sideways at 200% text, ${width}px (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await seedThreeGameMatches(page);
			await largeText(page);
			await page.goto(`/players/${tamsin.code}/insights`);
			for (const [name, summary] of [
				['Comebacks', COMEBACKS.doubles],
				['Deciding games', DECIDING.doubles]
			]) {
				const group = page.getByRole('group', { name, exact: true });
				await expect(group.getByTestId('chart-summary')).toHaveText(summary);
				await expect(group.getByRole('button', { name: /^Share your/ })).toBeVisible();
				await group.locator('summary').click();
				await expect(group.getByRole('table')).toBeVisible();
			}
			const over = await sideways(page);
			expect(over, `scrolls sideways: ${over && (await offenders(page))}`).toBe(0);
		});
	}

	for (const width of [320, 390]) {
		test(`the player card does not scroll sideways at 200% text, ${width}px (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await largeText(page);
			// The mock worker answers in the page, so fail the first read of the stats there.
			await page.addInitScript(() => {
				const real = window.fetch;
				const w = window as unknown as { statsFail: boolean };
				window.fetch = async (input, init) => {
					const url = input instanceof Request ? input.url : String(input);
					return w.statsFail &&
						/\/players\/[^/]+\/stats$/.test(new URL(url, location.href).pathname)
						? new Response('{}', { status: 500 })
						: real(input, init);
				};
			});
			await page.goto('/');
			const opener = page.getByRole('button', { name: 'Share your player card', exact: true });
			await expect(opener).toBeVisible();
			expect(
				await opener.evaluate((element) => getComputedStyle(element).borderTopLeftRadius),
				'a label on two lines draws a rounded box'
			).toBe('48px');
			await page.evaluate(() => ((window as unknown as { statsFail: boolean }).statsFail = true));
			await opener.click();
			const dialog = page.getByRole('dialog', { name: 'Share your player card' });
			const fits = async (what: string) => {
				const over = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
				expect(over, `the dialog scrolls sideways with ${what}`).toBe(0);
				expect(await sideways(page), `the page scrolls sideways with ${what}`).toBe(0);
			};
			const again = dialog.getByRole('button', { name: 'Try again' });
			await expect(again).toBeVisible();
			await fits('the stats that failed');
			await page.evaluate(() => ((window as unknown as { statsFail: boolean }).statsFail = false));
			await again.click();
			await expect(dialog.getByRole('switch', { name: 'Show my stats' })).toBeFocused();
			await fits('every switch');
		});
	}

	test(`Share profile's messages show whole after a press at 200% text, 320 x 568 (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await page.emulateMedia({ colorScheme: scheme });
		await page.addInitScript(() => {
			const set = (name: string, value: unknown) =>
				Object.defineProperty(navigator, name, { configurable: true, value });
			const refuse = async () => {
				throw new DOMException('Not allowed', 'NotAllowedError');
			};
			const w = window as unknown as { copyFails: boolean };
			set('canShare', () => true);
			set('share', refuse);
			set('clipboard', { writeText: () => (w.copyFails ? refuse() : Promise.resolve()) });
		});
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await largeText(page);
		await page.goto('/');
		await page.getByRole('button', { name: 'Share profile', exact: true }).click();
		const dialog = page.getByRole('dialog', { name: 'Share your profile' });
		const pressAtTheEdge = async (name: string) => {
			const button = dialog.getByRole('button', { name, exact: true });
			// The button is the last thing on the screen, so what it says lands below.
			await button.evaluate((element) => element.scrollIntoView({ block: 'end' }));
			await button.click();
		};
		const shows = async (role: 'alert' | 'status', text: string) => {
			const message = dialog.getByRole(role);
			await expect(message).toHaveText(text);
			await expect(message).toBeInViewport({ ratio: 1 });
			// Clear of the edge by the dialog's own padding, where a phone has its home indicator.
			const box = (await message.boundingBox())!;
			expect(568 - (box.y + box.height)).toBeGreaterThanOrEqual(31);
			await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeFocused();
		};
		await pressAtTheEdge('Share link');
		await shows('alert', "We couldn't open the share menu. Copy the link instead.");
		await pressAtTheEdge('Copy link');
		await shows('status', 'Link copied.');
		// A second press shows it again.
		await pressAtTheEdge('Copy link');
		await shows('status', 'Link copied.');
		await page.evaluate(() => {
			(window as unknown as { copyFails: boolean }).copyFails = true;
		});
		await pressAtTheEdge('Copy link');
		await shows('alert', "Couldn't copy. Select the link and copy it by hand.");
	});

	test(`with the rating history table open, the page does not scroll sideways at 200% text, 320px (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await largeText(page);
		await page.goto(`/players/${tamsin.code}/insights`);
		const numbers = page.getByTestId('player-rating-history').getByTestId('chart-numbers');
		await numbers.locator('summary').click();
		await expect(numbers.getByRole('table')).toBeVisible();
		const over = await sideways(page);
		const who = over === 0 ? '' : await offenders(page);
		expect(over, `Insights scrolls sideways: ${who}`).toBe(0);
		// The table's own box holds what does not fit, and scrolls.
		const box = numbers.locator('[data-slot="table-container"]');
		const overflows = await box.evaluate((element) => element.scrollWidth > element.clientWidth);
		expect(overflows, 'the table is wider than its box at 200% text').toBe(true);
	});
}

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`asking for a reset link does not scroll sideways at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await largeText(page);
			const step = async (heading: string) => {
				await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
				const over = await sideways(page);
				const who = over === 0 ? '' : await offenders(page);
				expect.soft(over, `${heading} scrolls sideways: ${who}`).toBe(0);
			};
			await page.goto('/account/password/reset');
			await step('Reset your password');
			await page.getByLabel('Email', { exact: true }).fill(VERIFIED_EMAIL);
			await page.getByRole('button', { name: 'Send reset link' }).click();
			await step('Check your email');
		});
	}
}

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`trying a score does not scroll sideways at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await largeText(page);
			await page.goto(`/players/${tamsin.code}/insights/chance`);
			for (const [label, code] of [
				['Your partner: name or OPEN Code', oren.code],
				['First opponent: name or OPEN Code', RANKING_PLAYERS[0].code],
				['Second opponent: name or OPEN Code', RANKING_PLAYERS[1].code]
			]) {
				await page.getByLabel(label).fill(code);
				await page.getByLabel(label).press('Enter');
				await expect(page.getByLabel(label)).toHaveCount(0);
			}
			await page.getByRole('button', { name: 'Check your chance' }).click();
			const press = page.getByRole('button', { name: 'See the change' });
			const fits = async (state: string) => {
				const over = await sideways(page);
				const who = over === 0 ? '' : await offenders(page);
				expect.soft(over, `${state} scrolls sideways: ${who}`).toBe(0);
			};
			await press.click();
			await expect(page.getByText('Choose the kind of match.')).toBeVisible();
			await fits('a refused press');
			await page.getByLabel('Kind of match').selectOption('rec_verified');
			for (const [game, a, b] of [
				[1, 11, 7],
				[2, 9, 11],
				[3, 11, 5],
				[4, 8, 11],
				[5, 12, 10]
			]) {
				if (game > 1) await page.getByRole('button', { name: 'Add a game' }).click();
				await page.getByLabel(`Game ${game}, your team's points`).fill(String(a));
				await page.getByLabel(`Game ${game}, opponents' points`).fill(String(b));
			}
			for (const [simulation, shows] of [
				[{ outcome: 'estimated', change: -1.25 }, '−1.25'],
				[{ outcome: 'estimated', change: 0.001 }, 'Under 0.01'],
				[{ outcome: 'estimated', change: 0 }, 'No change'],
				[{ outcome: 'repeat_limit' }, 'The same two teams'],
				[{ status: 503 }, "We can't try a score right now."]
			] as const) {
				await page.evaluate((made) => {
					window.__openMock!.edit((state) => {
						state.simulation = made;
					});
				}, simulation);
				await press.click();
				await expect(page.locator('#main').getByText(shows).first()).toBeVisible();
				await fits(shows);
			}
		});
	}
}

/** A results file with a row whose name is not the player's, and one that can't be recorded. */
const REVIEWED = {
	name: 'made-up-results-of-the-whole-weekend.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from(
		[
			'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5',
			`S,RALLY,Consolation round,2026-11-18,Pat Example,${codeOf('kit')},,,Bea Example,${codeOf('bea')},,,11,9,9,11,11,4,,,,`,
			`S,RALLY,Consolation round,11/18/2026,Pat Example,${codeOf('kit')},,,Bea Example,${codeOf('bea')},,,11,9,,,,,,,,`
		].join('\n')
	)
};

/** Fails when the page scrolls sideways, naming what sticks out. */
async function expectFits(page: Page, state: string) {
	const over = await sideways(page);
	const who = over === 0 ? '' : await offenders(page);
	expect.soft(over, `Record, ${state}, scrolls sideways: ${who}`).toBe(0);
}

/** Types a code into a player's box and leaves it, as a player does. */
async function addPlayer(page: Page, label: string, key: string) {
	const field = page.getByLabel(label);
	await field.fill(codeOf(key));
	await field.blur();
	await expect(page.getByTestId('chip').filter({ hasText: codeOf(key) })).toBeVisible();
}

async function fillRecord(page: Page) {
	await addPlayer(page, 'Your partner: name or OPEN Code', 'oren');
	await addPlayer(page, 'First opponent: name or OPEN Code', 'kit');
	await addPlayer(page, 'Second opponent: name or OPEN Code', 'bea');
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('6');
	await page.getByRole('button', { name: 'Add a game' }).click();
	await page.getByLabel("Game 2, your team's points").fill('11');
	await page.getByLabel("Game 2, opponents' points").fill('8');
}

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`the record form does not scroll sideways at 200% text in any state: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await largeText(page);
			await page.goto('/record');
			await expect(page.getByTestId('chip')).toHaveText(tamsin.code);
			expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
				'32px'
			);
			await expectFits(page, 'blank doubles');

			await page.getByRole('radio', { name: 'Singles' }).click();
			await expectFits(page, 'blank singles');
			await page.getByRole('radio', { name: 'Doubles' }).click();

			await page.getByRole('button', { name: 'Record and confirm score' }).click();
			await expect(page.getByText('things to record this match')).toBeVisible();
			await page.locator('#win-by-and-cap').click();
			await expectFits(page, 'errors and the score cap open');

			const box = page.getByRole('combobox', { name: 'Your partner: name or OPEN Code' });
			await box.fill('mar');
			await expect(page.getByRole('option').first()).toBeVisible();
			await expectFits(page, 'the player list open');
			await box.fill('zzzz');
			await expect(page.getByTestId('search-note')).toBeVisible();
			await expectFits(page, 'no player found');
			await box.fill('');
			await box.blur();

			// A code no player has, which gets a note under its chip.
			await box.fill(NOBODY);
			await box.blur();
			await expect(
				page.getByText("We couldn't find a player with this code.").first()
			).toBeVisible();
			await expectFits(page, 'a code no player has');
			await page.getByRole('button', { name: `Remove ${NOBODY}` }).click();

			await fillRecord(page);
			await expectFits(page, 'players picked and two games');

			await page.getByRole('button', { name: 'Record and confirm score' }).click();
			await expect(page).toHaveURL(/\/matches\/M-/);
			await page.goto('/record');
			await expect(page.getByTestId('chip')).toHaveText(tamsin.code);
			await fillRecord(page);
			await page.getByRole('button', { name: 'Record and confirm score' }).click();
			await expect(page.getByTestId('same-teams')).toBeVisible();
			await expectFits(page, 'the same teams question');

			// The same match again, recorded by an organizer: a refusal, not a question.
			await page.getByRole('button', { name: "No, it's the same match" }).click();
			await expect(page).toHaveURL(/\/matches\/M-/);
			const first = new URL(page.url()).pathname.split('/').at(-1)!;
			await page.evaluate((code) => {
				window.__openMock!.edit((state) => {
					state.matches.find((m) => m.code === code)!.event = {
						code: 'E-MADE-UP01',
						name: 'Made-up League',
						organizer: 'O-MADE-UP01'
					};
				});
			}, first);
			await page.goto('/record');
			await expect(page.getByTestId('chip')).toHaveText(tamsin.code);
			await fillRecord(page);
			await page.getByRole('button', { name: 'Record and confirm score' }).click();
			await expect(page.getByText('This match was already recorded')).toBeVisible();
			await expectFits(page, 'already recorded');
		});
	}
}

/** Relative luminance of an `rgb(...)` string, as WCAG defines it. */
function luminance(color: string) {
	const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((value) => {
		const c = Number(value) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const scheme of ['light', 'dark'] as const) {
	test(`a focused rating history point shows a ring of at least 3:1 (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(`/players/${tamsin.code}/insights`);
		const points = page.locator('a[data-testid="chart-point"]');
		await expect(points.first()).toBeAttached();
		await points.last().focus();
		const focused = page.locator('a[data-testid="chart-point"]:focus');
		await expect(focused).toHaveCount(1);
		// The ring is the circle that is drawn around a focused point.
		const ring = await focused.evaluate((link) => {
			const circle = [...link.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '9');
			if (!circle) return null;
			const style = getComputedStyle(circle);
			return {
				stroke: style.stroke,
				width: style.strokeWidth,
				page: getComputedStyle(document.body).backgroundColor
			};
		});
		expect(ring, 'a focused point draws a ring').not.toBeNull();
		expect(parseFloat(ring!.width)).toBeGreaterThanOrEqual(2);
		const [a, b] = [luminance(ring!.stroke), luminance(ring!.page)].sort((x, y) => y - x);
		expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3);
	});
}

for (const screen of [...PROVIDER_SCREENS, ...ESTIMATE_SCREENS]) {
	test(`${screen.name} does not scroll sideways at 200% text, 320px`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await largeText(page);
		await screen.open(page);
		const over = await sideways(page);
		const who = over === 0 ? '' : await offenders(page);
		expect(over, `scrolls sideways: ${who}`).toBe(0);
	});
}

for (const scheme of ['light', 'dark'] as const) {
	test(`a password reset does not scroll sideways at 200% text, 320px (${scheme})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.emulateMedia({ colorScheme: scheme });
		// With a provider on, the page has its longest text.
		await turnOnProvider(page);
		await largeText(page);
		const step = async (heading: string) => {
			await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
			const over = await sideways(page);
			const who = over === 0 ? '' : await offenders(page);
			expect.soft(over, `${heading} scrolls sideways: ${who}`).toBe(0);
		};
		await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
		await expect(page.getByText('It may also disconnect accounts')).toBeVisible();
		await step('Choose a new password');
		await page.getByLabel('New password', { exact: true }).fill('a-fresh-mock-pass-42');
		await page.getByRole('button', { name: 'Save new password' }).click();
		await expect(page.getByText('If Dummy is no longer connected')).toBeVisible();
		await step('Password changed');
		// The key works once.
		await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
		await step("This link doesn't work anymore");
	});
}

// The record form's other pages, its submit button and column headings, and the tab bar
// (frontend#853).

/** The made-up organizer admin, with two-factor on and a player, so all five tabs show. */
async function signInAsOrganizer(page: Page) {
	await page.goto('/account/login');
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate((email) => {
		const mock = window.__openMock as unknown as { turnOnTwoFactor: (email: string) => void };
		mock.turnOnTwoFactor(email);
	}, ORGANIZER_EMAIL);
	await signInWithCode(page, ORGANIZER_EMAIL, { open: false });
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill('1990');
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Last name').fill('Mock');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
}

/** Every call that changes something fails, as with no connection. A page load ends it. */
const loseConnection = (page: Page) =>
	page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const method = (input instanceof Request ? input.method : init?.method) ?? 'GET';
			if (method !== 'GET') throw new TypeError('made-up lost connection');
			return real(input, init);
		};
	});

const submit = (page: Page) => page.getByRole('main').locator('button[type="submit"]');

/** The submit button is a rounded box, not a tall oval, and the headings stay in the column. */
async function expectFormShape(page: Page, state: string) {
	const shape = await submit(page).evaluate((button) => ({
		height: button.getBoundingClientRect().height,
		radius: parseFloat(getComputedStyle(button).borderTopLeftRadius)
	}));
	expect.soft(shape.radius, `${state}: the submit button's corners`).toBeLessThan(50);
	expect.soft(shape.height, `${state}: the submit button's height`).toBeLessThan(200);
	const past = await page.getByRole('group', { name: 'Game 1' }).evaluate((row) => {
		const range = document.createRange();
		range.selectNodeContents(row.previousElementSibling!);
		return range.getBoundingClientRect().right - row.getBoundingClientRect().right;
	});
	expect.soft(past, `${state}: a column heading reaches into the margin`).toBeLessThanOrEqual(0.5);
}

/** Each tab is on screen and 44px or more, and its label fits in it or is hidden from view. */
async function expectTabsFit(page: Page, names: string[]) {
	const nav = mainNav(page);
	for (const name of names) {
		const tab = nav.getByRole(name === 'Account' ? 'button' : 'link', { name, exact: true });
		const box = (await tab.boundingBox())!;
		expect(box.width, name).toBeGreaterThanOrEqual(44);
		expect(box.height, name).toBeGreaterThanOrEqual(44);
		expect(box.y + box.height, name).toBeLessThanOrEqual(page.viewportSize()!.height);
		const inside = await tab.evaluate((element) => {
			const outer = element.getBoundingClientRect();
			return [...element.children].every((child) => {
				const inner = child.getBoundingClientRect();
				return (
					inner.left >= outer.left - 1 &&
					inner.right <= outer.right + 1 &&
					inner.top >= outer.top - 1 &&
					inner.bottom <= outer.bottom + 1
				);
			});
		});
		expect(inside, `${name} is cut off`).toBe(true);
	}
	// At the end of the page, nothing is left behind the bar.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const last = (await page.getByRole('contentinfo').getByRole('link').last().boundingBox())!;
	expect(last.y + last.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
}

const LEAGUE = '/organizer/events/E-SEED-0001/matches';
const DISPUTED = buildCode('match', EVENT_MATCH);

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`the player's correction page and four tabs fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await largeText(page);

			await page.goto('/record');
			await expect(page.getByTestId('chip')).toHaveText(tamsin.code);
			await expectFormShape(page, 'record');
			await expectTabsFit(page, ['Home', 'Record', 'Players', 'Account']);

			await page.goto(`/matches/${buildCode('match', '3FTB8ZRMK6P')}/correct`);
			await expect(submit(page)).toHaveText('Save the correction');
			await expectFits(page, 'a correction');
			await expectFormShape(page, 'a correction');
			await page.getByLabel("Game 1, your team's points").fill('');
			await submit(page).click();
			await expect(page.getByText('to save this correction')).toBeVisible();
			await expectFits(page, 'a correction with errors');
			await page.getByLabel("Game 1, your team's points").fill('11');
			await page.getByLabel("Game 1, opponents' points").fill('2');
			await loseConnection(page);
			await submit(page).click();
			await expect(
				page.getByText('Everything you entered is still here', { exact: false })
			).toBeVisible();
			await expectFits(page, 'a correction that could not be sent');
		});

		test(`the organizer's form pages and five tabs fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			// A day on which the made-up league's matches can change.
			await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
			await signInAsOrganizer(page);
			await largeText(page);

			for (const { name, path } of [
				{ name: 'settle', path: `/matches/${DISPUTED}/settle` },
				{ name: 'add a match', path: `${LEAGUE}/new` },
				{ name: 'correct an Event match', path: `${LEAGUE}/${DISPUTED}/correct` }
			]) {
				await page.goto(path);
				await expect(submit(page)).toBeVisible();
				await expectFits(page, name);
				await expectFormShape(page, name);
				await submit(page).click();
				await expect(page.locator('#error-summary')).toBeVisible();
				await expectFits(page, `${name} with errors`);
			}
			await expectTabsFit(page, ['Home', 'Record', 'Players', 'Organize', 'Account']);

			// An upload with its matches, and the void of all of them (frontend#838).
			await seedUpload(page, {
				matches: [
					{ code: uploadedMatch(1), eventLabel: 'Consolation round' },
					{ code: uploadedMatch(2), status: 'pending' }
				],
				failed: 1
			});
			await page.goto(EVENT);
			await expect(page.getByRole('region', { name: 'Uploads' }).getByRole('link')).toBeVisible();
			await expectFits(page, "an Event's page");
			await page.getByText('Two matches of the same teams on one day').click();
			await expect(page.getByText('What the review and the report may tell you:')).toBeVisible();
			await page.getByRole('button', { name: 'Check the file' }).click();
			await expect(page.getByRole('alert').first()).toBeVisible();
			await expectFits(page, "an Event's page with the notes open and no file chosen");
			await page.getByLabel('CSV file').setInputFiles(REVIEWED);
			await page.getByRole('button', { name: 'Check the file' }).click();
			await expect(page.getByRole('table').getByText('Check name')).toBeVisible();
			await expectFits(page, 'the review of a results file');
			await page.getByRole('tab', { name: "Can't record (1)" }).click();
			await expect(page.getByRole('table').getByText(/^date: /)).toBeVisible();
			await expectFits(page, "the review's rows that can't be recorded");
			await page.goto(UPLOAD);
			await expect(page.getByText('Row 4')).toBeVisible();
			await expectFits(page, 'an upload');
			await page.getByRole('button', { name: 'Void this upload' }).click();
			await expect(page.getByRole('dialog')).toBeVisible();
			await expectFits(page, 'the dialog that voids an upload');
			await page.getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
			await page.getByRole('button', { name: 'Void the upload' }).click();
			await expect(page.getByText('2 matches voided.')).toBeVisible();
			await expectFits(page, 'a voided upload');

			// Sent with no connection, a settle shows its failure notice.
			await page.goto(`/matches/${DISPUTED}/settle`);
			await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the score sheet.');
			await loseConnection(page);
			await submit(page).click();
			await expect(page.getByText('Check your connection, then try again.')).toBeVisible();
			await expectFits(page, 'a settle that could not be sent');
		});
	}
}

// The rest of the app (frontend#862): more pages, their buttons and the match rows.

/** No button's label runs past the screen or out of its button. */
async function expectNoCutButtons(page: Page, name: string) {
	const cut = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('[data-slot="button"]')]
			.filter((button) => {
				const box = button.getBoundingClientRect();
				const wide = button.scrollWidth > button.clientWidth + 1;
				return box.width > 1 && (box.right > document.documentElement.clientWidth + 0.5 || wide);
			})
			.map((button) => button.textContent?.trim())
	);
	expect.soft(cut, `${name}: buttons cut off`).toEqual([]);
}

/** The page at the address now shows `ready`, fits, and cuts off no button. */
async function expectPageFits(page: Page, name: string, ready: string) {
	await expect(page.getByText(ready, { exact: false }).first(), name).toBeVisible();
	const over = await sideways(page);
	const who = over === 0 ? '' : await offenders(page);
	expect.soft(over, `${name} scrolls sideways: ${who}`).toBe(0);
	await expectNoCutButtons(page, name);
}

/** How many lines a word takes inside the element: more than one means it broke inside. */
const linesOfWord = (element: Element, word: string) => {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const at = node.textContent!.indexOf(word);
		if (at < 0) continue;
		const range = document.createRange();
		range.setStart(node, at);
		range.setEnd(node, at + word.length);
		return range.getClientRects().length;
	}
	return 0;
};

const HISTORY = `/players/${tamsin.code}/matches`;

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		const open = async (page: Page) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
			await largeText(page);
		};

		test(`sign in, the settings pages and not found fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await page.goto('/account/login');
			await expectPageFits(page, 'Sign in', 'Forgot your password?');
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			for (const { name, path, ready } of [
				{ name: 'Signed-in devices', path: '/account/sessions', ready: 'Sign out of all other' },
				{ name: 'Password and security', path: '/profile/security', ready: 'Passkeys' },
				{ name: 'Two-factor', path: '/profile/two-factor', ready: 'Setup key' },
				{ name: 'Become an organizer', path: '/organizer/new', ready: 'Create organizer' },
				{ name: 'Page not found', path: '/nothing-here', ready: 'Back to home' }
			]) {
				await page.goto(path);
				await expectPageFits(page, name, ready);
			}
		});

		test(`rankings, rating history and matches fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto('/players');
			await expectPageFits(page, 'Players', 'Pilot rating');
			await page.goto(`/players/${tamsin.code}/insights/history`);
			await expectPageFits(page, 'Rating history', 'Recounted');

			// Home's match rows: the names have the row's width, and no tag breaks inside a word.
			await page.goto('/');
			const feed = page.getByTestId('feed-row').first();
			await expect(feed).toBeVisible();
			const names = (await feed.getByTestId('feed-names').first().boundingBox())!;
			const scores = (await feed.getByTestId('feed-scores').first().boundingBox())!;
			expect(scores.y, 'the scores are under the names').toBeGreaterThanOrEqual(
				names.y + names.height - 0.5
			);
			expect(names.width).toBeGreaterThan(width / 2);

			await page.goto(HISTORY);
			await expectPageFits(page, 'Matches', 'Older');
			const row = page.getByTestId('match-row').filter({ hasText: 'Needs your confirmation' });
			const players = (await row.first().getByTestId('row-players').boundingBox())!;
			const score = (await row.first().getByTestId('row-score').boundingBox())!;
			expect(score.y, 'the score is under the players').toBeGreaterThanOrEqual(
				players.y + players.height - 0.5
			);
			const tag = row.first().locator('[data-slot="badge"]');
			expect(await tag.evaluate(linesOfWord, 'confirmation')).toBe(1);

			await row.first().click();
			await expect(page).toHaveURL(/\/matches\/M-/);
			await expectPageFits(page, 'A match waiting for you', 'Confirm score');
		});

		test(`the rating lines fit at 200% text, also with an Event: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			const counted = buildCode('match', COUNTED_EVENT_MATCH);
			for (const [delta, text] of [
				[0.02, 'Rating +0.02'],
				[0.004, 'Rating change under 0.01'],
				[undefined, 'Rating change not available']
			] as const) {
				await page.evaluate(
					([code, change]) =>
						window.__openMock!.edit((state) => {
							const match = state.matches.find((one) => one.code === code)!;
							match.ratingDelta = change;
							// The newest match, so it is on Home too.
							match.playedOn = '2026-12-01';
						}),
					[counted, delta] as const
				);
				for (const [path, name, rating] of [
					['/', 'Home', 'feed-rating'],
					[HISTORY, 'Matches', 'row-rating'],
					[`/matches/${counted}`, 'A match page', 'match-rating'],
					[`/players/${tamsin.code}`, 'Your profile as others see it', 'feed-rating']
				] as const) {
					await page.goto(path);
					if (rating === 'match-rating') {
						// The page has the backend's text too, and only that when there is no change.
						const why = delta === undefined ? "We don't have a rating change" : 'From the ratings';
						await expect(page.getByTestId('match-rating-why'), name).toContainText(why);
						await expectPageFits(page, `${name}, ${text}`, why);
						if (delta === undefined) continue;
					}
					await expect(page.getByTestId(rating).first(), name).toHaveText(text);
					await expectPageFits(page, `${name}, ${text}`, text);
				}
			}
			// The longest text: a win that lowers the rating, in a match its players reported.
			const reported = buildCode('match', 'N3QH7DFR5KZ');
			await page.evaluate(
				(code) =>
					window.__openMock!.edit((state) => {
						const match = state.matches.find((one) => one.code === code)!;
						match.ratingDelta = -0.02;
						match.expectedShare = 0.6;
					}),
				reported
			);
			await page.goto(`/matches/${reported}`);
			const why = page.getByTestId('match-rating-why');
			await expect(why).toContainText('Ratings follow the share of points, not who wins');
			await expect(why).toContainText('each one counts less than the one before.');
			await expectPageFits(page, 'A match page, the longest text', 'Ratings follow the share');

			await page.goto(`/players/${oren.code}`);
			await expectPageFits(page, "Another player's profile", 'No rating change');
		});

		test(`an organizer without two-factor sees pages that fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
			await page.goto('/organizer');
			await expectPageFits(page, 'Organize', 'Set up two-factor');
			await page.goto('/organizer/events/E-SEED-0001');
			await expectPageFits(page, 'An Event', 'Set up two-factor');
		});

		test(`Organize with an organizer to apply for fits at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await signInWithCode(page, CAPTAIN_EMAIL);
			await page.goto('/organizer');
			await expect(
				page.getByRole('link', { name: 'Apply for verification for Mallowfen Paddle Crew' })
			).toBeVisible();
			await expectPageFits(page, 'Organize', "isn't verified yet");
		});

		test(`Organize, an Event and Platforms fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await open(page);
			await signInWithCode(page, MANAGER_EMAIL);
			await page.goto('/organizer');
			await expectPageFits(page, 'Organize', 'See request');
			const platforms = await page
				.locator('a[href*="/organizer/platforms/"]')
				.first()
				.getAttribute('href');
			await page.goto('/organizer/events/E-SEED-0001');
			await expectPageFits(page, 'An Event', 'Check the file');
			await page.goto(platforms!);
			await expectPageFits(page, 'Platforms', 'Client ID');
		});
	}
}

// An organizer's name can be one long word. Each notice that names it wraps it (frontend#994).
for (const [notice, text, standing] of [
	['not verified yet', "isn't verified yet", {}],
	['waiting for verification', 'is waiting for verification', { verification_requested: true }],
	[
		'in its trial',
		'is in its trial',
		{
			verified: true,
			in_trial: true,
			trial: { confirmed_matches: 3, matches_required: 10, earliest_end: '2026-12-28' }
		}
	]
] as const) {
	test(`a long organizer name wraps in its notice at 320px and 200% text: ${notice}`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await largeText(page);
		await signInWithCode(page, CAPTAIN_EMAIL);
		await page.evaluate(
			([email, edits]) =>
				window.__openMock!.edit((state) => {
					const account = state.accounts.find((one) => one.email === email)!;
					// The unverified one alone, so the page has this notice and no other.
					account.organizers = account.organizers!.slice(0, 1);
					Object.assign(account.organizers[0], edits);
				}),
			[CAPTAIN_EMAIL, { name: 'PickleballClubNorthumberlandEast', ...standing }] as const
		);
		await page.goto('/organizer');
		await expect(page.getByText(`PickleballClubNorthumberlandEast ${text}`)).toBeVisible();
		await expectPageFits(page, 'Organize', text);
	});
}

test("a long organizer name wraps in an Event's row at 320px and 200% text", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await largeText(page);
	await signInWithCode(page, MANAGER_EMAIL);
	await page.evaluate(
		(email) =>
			window.__openMock!.edit((state) => {
				const account = state.accounts.find((one) => one.email === email)!;
				account.organizers![0].name = 'PickleballClubNorthumberlandEast';
			}),
		MANAGER_EMAIL
	);
	await page.goto('/organizer');
	await expect(
		page.getByText('PickleballClubNorthumberlandEast · 2 Nov 2026 to 14 Dec 2026')
	).toBeVisible();
	await expectPageFits(page, 'Organize', 'Larkspur Winter League');
});

/**
 * What is wrong with the scoreboard's points: two in a row that touch, one past the board's right
 * edge, or one that is not under its game's header. The boxes are the digits', not the cells'.
 */
const scoreboardFaults = (board: Element) => {
	const box = (element: Element) => {
		const range = document.createRange();
		range.selectNodeContents(element);
		return range.getBoundingClientRect();
	};
	const edge = board.getBoundingClientRect().right;
	const headers = [...board.querySelectorAll('[role="columnheader"]')].slice(1);
	const faults: string[] = [];
	for (const [team, row] of [
		...board.querySelectorAll('[data-testid="scoreboard-team"]')
	].entries()) {
		const points = [...row.querySelectorAll('[role="cell"]')].map(box);
		for (const [game, one] of points.entries()) {
			const at = `team ${team + 1}, game ${game + 1}`;
			const before = points[game - 1];
			if (before && one.left - before.right < 4) faults.push(`${at} touches the one before`);
			if (one.right > edge + 0.5) faults.push(`${at} is past the right edge`);
			const header = headers[game].getBoundingClientRect();
			if (Math.abs(header.right - one.right) > 2) faults.push(`${at} is not under its header`);
		}
	}
	return faults;
};

for (const width of [320, 390]) {
	for (const count of [1, 3, 5] as const) {
		test(`the scoreboard's points stay apart at 200% text: ${count} games, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
			await largeText(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			const code = buildCode('match', '3FTB8ZRMK6P');
			await page.goto(`/matches/${code}`);
			const board = page.getByRole('table', { name: 'Score by game' });
			await expect(board).toBeVisible();
			await page.evaluate(
				({ code, count }) =>
					window.__openMock!.edit((state) => {
						const match = state.matches.find((m) => m.code === code)!;
						const games = [
							{ a: 11, b: 9 },
							{ a: 11, b: 13 },
							{ a: 15, b: 13 },
							{ a: 12, b: 14 },
							{ a: 11, b: 8 }
						];
						match.games = games.slice(0, count).map((game) => ({ ...match.games[0], ...game }));
						match.bestOf = count;
					}),
				{ code, count }
			);
			await page.reload();
			await expect(board.getByRole('cell')).toHaveCount(count * 2);
			expect(await board.evaluate(scoreboardFaults)).toEqual([]);
			expect(await sideways(page)).toBe(0);
		});
	}
}

/** One word with nowhere to break. */
const LONG_NAME = 'Brindlequayandlarchmerepaddleclub';

/** Gives the organizer the long name, for every member. */
const nameItLong = (page: Page, organizer: string) =>
	page.evaluate(
		([code, name]) =>
			window.__openMock!.edit((state) => {
				for (const account of state.accounts) {
					const own = account.organizers?.find((m) => m.organizer === code);
					if (own) own.name = name;
				}
			}),
		[organizer, LONG_NAME]
	);

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`the dialog that closes an organizer fits at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 640 });
			await page.emulateMedia({ colorScheme: scheme });
			await signInWithCode(page, CAPTAIN_EMAIL);
			await nameItLong(page, MALLOWFEN);
			await largeText(page);
			await page.goto('/organizer');
			const opener = page.getByRole('button', { name: `Close organizer, ${LONG_NAME}` });
			await expect(opener).toBeVisible();
			await expectFits(page, 'Organize');
			await opener.click();
			const dialog = page.getByRole('dialog', { name: `Close ${LONG_NAME}?` });
			const action = dialog.getByRole('button', { name: 'Close organizer' });

			/** It stays on the screen, scrolls inside, and its last button can be reached. */
			const expectDialogFits = async (state: string, last = action) => {
				await expectFits(page, state);
				const box = (await dialog.boundingBox())!;
				expect(box.y, state).toBeGreaterThanOrEqual(0);
				expect(box.y + box.height, state).toBeLessThanOrEqual(640);
				const over = await dialog.evaluate((one) => one.scrollWidth - one.clientWidth);
				expect(over, `${state} scrolls sideways inside`).toBeLessThanOrEqual(0);
				await last.scrollIntoViewIfNeeded();
				await expect(last).toBeInViewport({ ratio: 1 });
			};
			await expect(dialog).toBeVisible();
			expect(await dialog.evaluate((one) => one.scrollHeight > one.clientHeight)).toBe(true);
			await expectDialogFits('the dialog that closes an organizer');

			await page.evaluate((organizer) => {
				window.__openMock!.edit((state) => state.events.push({ ...state.events[0], organizer }));
			}, MALLOWFEN);
			await action.click();
			await expect(dialog.getByRole('alert')).toBeFocused();
			await expectDialogFits('a refused close', dialog.getByRole('button', { name: 'OK' }));
		});
	}
}

for (const scheme of ['light', 'dark'] as const) {
	for (const width of [320, 390]) {
		test(`the verification request and its forms fit at 200% text: ${scheme}, ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await signInWithCode(page, MANAGER_EMAIL);
			await largeText(page);
			const request = `/organizer/verification/${THISTLE_BAY}`;

			await page.goto(request);
			await expect(page.getByRole('heading', { name: 'Checks' })).toBeVisible();
			await expectFits(page, 'the verification request');

			await nameItLong(page, THISTLE_BAY);
			await page.goto(request);
			await expect(page.getByText(LONG_NAME).first()).toBeVisible();
			await expect(page.getByRole('heading', { name: 'Checks' })).toBeVisible();
			await expectFits(page, 'the verification request with a long name');
			// By keyboard: on a phone, a press lands beside its button while the page is too wide.
			await page.getByRole('button', { name: 'Check again' }).press('Enter');
			await expect(page.getByText('The checks are running.', { exact: false })).toBeVisible();
			await expectFits(page, 'the verification request while its checks run');

			await page.getByRole('button', { name: 'Answer by updating the form' }).press('Enter');
			await expect(page.getByRole('button', { name: 'Send answer' })).toBeVisible();
			await expectFits(page, 'the answer form');
			for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.press('Space');
			await page.getByRole('button', { name: 'Send answer' }).press('Enter');
			await expect(page.getByText("You didn't name a club")).toBeVisible();
			await expectFits(page, 'the warning about naming no club');

			await page.goto(request);
			await page.getByRole('button', { name: 'Withdraw request' }).press('Enter');
			await page
				.getByRole('alertdialog')
				.getByRole('button', { name: 'Withdraw request' })
				.press('Enter');
			await expect(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
			await page.getByLabel('Club code').fill(GRANTED_CLUB);
			await page.getByRole('button', { name: 'Add', exact: true }).press('Enter');
			await expect(page.getByText('Juniper Court Club')).toBeVisible();
			await expectFits(page, 'the application form after a withdrawal');
			await page.getByRole('button', { name: 'Send for review' }).press('Enter');
			await expect(page.getByText('Give at least one event listing link.')).toBeVisible();
			await expectFits(page, 'the application form with errors');
		});
	}
}

for (const scheme of ['light', 'dark'] as const) {
	test(`each answer of the dialog that closes an organizer fits at 200% text: ${scheme}, 320px`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await page.emulateMedia({ colorScheme: scheme });
		await signInWithCode(page, MANAGER_EMAIL);
		await nameItLong(page, THISTLE_BAY);
		await largeText(page);
		const dialog = page.getByRole('dialog', { name: `Close ${LONG_NAME}?` });
		const action = dialog.getByRole('button', { name: 'Close organizer' });
		const row = page.getByRole('button', { name: `Close organizer, ${LONG_NAME}` });
		const expectDialogFits = async (state: string, last: string) => {
			await expectFits(page, state);
			const over = await dialog.evaluate((one) => one.scrollWidth - one.clientWidth);
			expect(over, `${state} scrolls sideways inside`).toBeLessThanOrEqual(0);
			const button = dialog.getByRole('button', { name: last });
			await button.scrollIntoViewIfNeeded();
			await expect(button).toBeInViewport({ ratio: 1 });
		};

		// The memberships the app has are from before the request.
		await page.evaluate((code) => {
			window.__openMock!.edit((state) => {
				for (const account of state.accounts) {
					const own = account.organizers?.find((m) => m.organizer === code);
					if (own) own.verification_requested = false;
				}
			});
		}, THISTLE_BAY);
		await page.goto('/organizer');
		await row.press('Enter');
		await action.press('Enter');
		await expect(dialog.getByRole('link', { name: 'See the request' })).toBeVisible();
		await expectDialogFits('a close with an open request', 'OK');

		await page.goto(`/organizer/verification/${THISTLE_BAY}`);
		await page.getByRole('button', { name: 'Withdraw request' }).press('Enter');
		await page
			.getByRole('alertdialog')
			.getByRole('button', { name: 'Withdraw request' })
			.press('Enter');
		await expect(
			page.getByText(`Don't need ${LONG_NAME} any more?`, { exact: false })
		).toBeVisible();
		await expectFits(page, 'the offer above the form');
		await page.getByRole('button', { name: 'Close organizer', exact: true }).press('Enter');
		await action.press('Enter');
		await expect(dialog.locator('a[href^="mailto:"]')).toBeVisible();
		await expectDialogFits('a close of an organizer that owns a platform', 'OK');

		await page.evaluate((email) => {
			window.__openMock!.edit((state) => {
				delete state.accounts.find((account) => account.email === email)!.totp;
			});
		}, MANAGER_EMAIL);
		await page.goto('/organizer');
		await row.press('Enter');
		await expect(dialog).toBeVisible();
		await expect(action).toHaveCount(0);
		await expectDialogFits('a close without two-factor', 'Cancel');
	});
}

/** A long-named club with a picture, in one layout and theme, at 200% text. */
async function startClubPicture(page: Page, layout: 'standard' | 'simple') {
	const picture = { version: 'm1' };
	await page.evaluate(
		(clubs) => {
			window.__openMock!.edit((state) => (state.clubs = clubs));
		},
		CLUBS.map((club) => ({ ...club, name: LONG_NAME, picture }))
	);
	if (layout === 'simple') {
		await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	}
}

/** The dialog stays on the screen, scrolls inside, and its button can be reached. */
async function expectPictureDialogFits(page: Page, title: string, action: string) {
	const dialog = page.getByRole('dialog', { name: title });
	await expect(dialog).toBeVisible();
	await expectFits(page, title);
	const over = await dialog.evaluate((one) => one.scrollWidth - one.clientWidth);
	expect(over, `${title} scrolls sideways inside`).toBeLessThanOrEqual(0);
	const last = dialog.getByRole('button', { name: action });
	await last.scrollIntoViewIfNeeded();
	await expect(last).toBeInViewport({ ratio: 1 });
}

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [320, 390]) {
			const how = `${layout}, ${scheme}, ${width}px`;

			test(`a club's page with a picture and its report fit at 200% text: ${how}`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 640 });
				await page.emulateMedia({ colorScheme: scheme });
				await largeText(page);
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				await startClubPicture(page, layout);
				await page.goto(`/clubs/${GRANTED_CLUB}`);
				const report = page.getByRole('button', { name: 'Report picture' });
				await expect(report).toBeVisible();
				await expectFits(page, "a club's page with a picture");
				await report.press('Enter');
				await expectPictureDialogFits(page, 'Report this picture', 'Send report');
			});

			test(`a club's admin page with a picture and its crop fit at 200% text: ${how}`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 640 });
				await page.emulateMedia({ colorScheme: scheme });
				await largeText(page);
				await signInWithCode(page, WARDEN_EMAIL);
				await startClubPicture(page, layout);
				await page.goto(`/clubs/${GRANTED_CLUB}/manage`);
				await expect(page.getByRole('button', { name: 'Change picture' })).toBeVisible();
				await expectFits(page, "a club's admin page with a picture");
				await page.locator('input[type="file"]').setInputFiles('static/icons/icon-512.png');
				await expectPictureDialogFits(page, 'Crop the picture', 'Save');
			});
		}
	}
}

// Your clubs (frontend#993), with a name that is one long word: the last section of Home, and large
// links on Simple Home. Then the message after a failed read.
for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`your clubs on Home fit at 200% text: ${layout}, ${scheme}, 320px`, async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			await page.emulateMedia({ colorScheme: scheme });
			await largeText(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await startClubPicture(page, layout);
			await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], GRANTED_CLUB);
			await page.goto('/');
			const links = page.locator('#main a[href^="/clubs/"]');
			await expect(links).toHaveCount(2);
			await expect(links.first()).toContainText(LONG_NAME);
			await expectFits(page, 'Home with your clubs');
			await page.addInitScript(() => {
				const real = window.fetch;
				window.fetch = async (input, init) => {
					const answer = await real(input, init);
					const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
					return pathname === '/api/v1/me/clubs' ? new Response('{}', { status: 500 }) : answer;
				};
			});
			await page.reload();
			await expect(page.getByText("We can't load your clubs right now.")).toBeVisible();
			await expectFits(page, 'Home after a failed read of your clubs');
		});
	}
}
