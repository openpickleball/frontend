import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	COUNTED_EVENT_MATCH,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// The month and event recaps (frontend#915) and the ways in to them. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale, an adult. The mock's matches are
// all in 2026, so every test fixes the clock. The mock has one counted match with an event, so the
// tests of a full event recap give the answer themselves.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const EVENT = 'E-SEED-0001';
const EVENT_NAME = 'Larkspur Winter League';
const INSIGHTS = `/players/${tamsin.code}/insights`;
const RECAP = `${INSIGHTS}/recap`;
const MONTH = `${RECAP}/month`;
const EVENT_RECAP = `${RECAP}/events/${EVENT}`;
const MATCH = `/matches/${buildCode('match', COUNTED_EVENT_MATCH)}`;

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const figures = (page: Page) => page.getByTestId('recap-figures').getByRole('listitem');
const months = (page: Page) => page.getByRole('combobox', { name: 'Month', exact: true });
const anyShare = (page: Page) => page.getByRole('button', { name: /^Share your/ });
const wayIn = (page: Page) => region(page, 'Month recap');

/** What each request for a month's or an event's recap asked for, from now on. */
function recapReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		const [, asked] = /\/me\/insights\/recap\/(.+)$/.exec(pathname) ?? [];
		if (asked) reads.push(asked + search);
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
	recorded_at: '2026-09-17T21:00:00Z'
});

/** Made-up full recaps, with more than the mock's fixtures have. */
const COUNTS = {
	state: 'ready',
	needed: 0,
	matches_played: 28,
	days_played: 18,
	best_win_streak: 12,
	close_games: { won: 18, lost: 10 },
	partner: { matches_together: 18, doubles_matches: 20 }
};
const FULL_MONTH = {
	...COUNTS,
	minimum: 3,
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
const fullEvent = (name = EVENT_NAME) => ({ ...COUNTS, minimum: 2, event: { code: EVENT, name } });

/** Every month's or event's recap read from the next page load on gets this answer. */
async function answerRecap(page: Page, kind: 'month' | 'events', answer: object) {
	await page.addInitScript(
		([kind, body]) => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const url = new URL(input instanceof Request ? input.url : String(input), location.href);
				if (!url.pathname.includes(`/me/insights/recap/${kind}`)) return real(input, init);
				const [year, month] = ['year', 'month'].map((one) => Number(url.searchParams.get(one)));
				return Response.json(kind === 'month' ? { year, month, ...body } : body);
			};
		},
		[kind, answer] as const
	);
}

/** A share sheet that keeps what it was given, with each picture's bytes as text. */
async function shareSheet(page: Page) {
	await page.addInitScript(() => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		const share = async ({ files, text, url }: ShareData) => {
			const [file] = files ?? [];
			const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
			const picture = [...new Uint8Array(digest)].join();
			w.__shared.push({ file: file.name, type: file.type, picture, text, url });
		};
		Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
		Object.defineProperty(navigator, 'share', { configurable: true, value: share });
	});
}
type Shared = { file: string; type: string; picture: string; text: string; url: string };
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: Shared[] }).__shared);

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test.describe('the month recap', () => {
	test('opens from your own Insights, right after Season recap, and the trail keeps the format', async ({
		page
	}) => {
		await page.clock.setFixedTime(new Date('2026-10-28T12:00:00Z'));
		const reads = recapReads(page);
		await page.goto(`${INSIGHTS}?format=singles`);
		await expect(wayIn(page)).toContainText('Your October 2026 so far, in numbers.');
		await expect(region(page, 'Season recap')).toBeVisible();
		const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
		expect(titles.slice(-3)).toEqual(['Season recap', 'Month recap', 'Community']);
		expect(reads).toEqual(['month?year=2026&month=10']);

		await wayIn(page).getByRole('link', { name: 'See your month' }).click();
		await expect(page).toHaveURL(`${MONTH}?month=2026-10&format=singles`);
		await expect(page).toHaveTitle('Month recap · Tamsin Vale · OPEN Pickleball');
		await expect(region(page, 'Your October 2026 so far')).toBeVisible();
		await page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Insights' })
			.click();
		await expect(page).toHaveURL(`${INSIGHTS}?format=singles`);
	});

	test('the way in goes to last month when only that one is ready, and is not there with neither', async ({
		page
	}) => {
		await page.clock.setFixedTime(new Date('2026-11-12T12:00:00Z'));
		const reads = recapReads(page);
		await page.goto(INSIGHTS);
		await expect(wayIn(page)).toContainText('Your October 2026, in numbers.');
		expect(reads).toEqual(['month?year=2026&month=11', 'month?year=2026&month=10']);

		// In January, last month is December of last year.
		await page.clock.setFixedTime(new Date('2027-01-05T12:00:00Z'));
		await page.goto(INSIGHTS);
		await expect
			.poll(() => reads.slice(2))
			.toEqual(['month?year=2027&month=1', 'month?year=2026&month=12']);
		await expect(region(page, 'Community')).toBeVisible();
		await expect(wayIn(page)).toHaveCount(0);
	});

	test('opens from a ready season recap: this month, or December of last year', async ({
		page
	}) => {
		await page.goto(`${RECAP}?format=singles`);
		const link = page.getByRole('link', { name: 'Month recaps' });
		await expect(link).toHaveAttribute('href', `${MONTH}?month=2026-12&format=singles`);
		await page.goto(`${RECAP}?year=2025`);
		await expect(region(page, 'Your 2025')).toContainText('You have no matches that count');
		await expect(link).toHaveCount(0);

		await page.clock.setFixedTime(new Date('2027-01-05T12:00:00Z'));
		await page.goto(`${RECAP}?year=2026`);
		await link.click();
		await expect(page).toHaveURL(`${MONTH}?month=2026-12`);
		await expect(months(page)).toHaveValue('2026-12');
	});

	test('the picker changes the page and the address, with no new history entry', async ({
		page
	}) => {
		const reads = recapReads(page);
		await page.goto('/');
		await page.goto(`${MONTH}?format=singles`);
		await expect(region(page, 'Your December 2026 so far')).toContainText(
			'You have no matches that count in December 2026 yet. Your recap shows here after 3 matches.'
		);
		await months(page).focus();
		await months(page).selectOption({ label: 'September 2026' });
		await expect(figures(page)).toHaveText([
			/^\s*4\s+matches played\s*$/,
			/^\s*4\s+days played\s*$/,
			/^\s*4\s+wins in your best run\s*$/,
			/^\s*3 of 4\s+close games won\s*$/,
			/^\s*1 of 1\s+doubles match with your most frequent partner\s*$/
		]);
		await expect(months(page)).toBeFocused();
		await expect(page).toHaveURL(`${MONTH}?month=2026-09&format=singles`);
		expect(reads).toEqual(['month?year=2026&month=12', 'month?year=2026&month=9']);

		await page.reload();
		await expect(months(page)).toHaveValue('2026-09');
		await page.goBack();
		await expect(page).toHaveURL(/\/$/);
	});

	test('anything else in the address shows this month', async ({ page }) => {
		for (const query of ['?month=2024-12', '?month=2027-01', '?month=soon']) {
			await page.goto(`${MONTH}${query}`);
			await expect(months(page)).toHaveValue('2026-12');
			await expect(region(page, 'Your December 2026 so far')).toBeVisible();
		}
	});

	test('says when it failed, or is offline, and loads on Try again with focus on the section', async ({
		page
	}) => {
		await page.goto(MONTH);
		await expect(region(page, 'Your December 2026 so far')).toBeVisible();
		await page.evaluate(() =>
			window.__openMock!.failNext('GET', '/api/v1/me/insights/recap/month', 500)
		);
		await months(page).selectOption('2026-09');
		const section = region(page, 'Your September 2026');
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
});

test.describe('the event recap', () => {
	test('opens from your match in the event, last on the page', async ({ page }) => {
		const reads = recapReads(page);
		await answerRecap(page, 'events', fullEvent());
		await page.goto(MATCH);
		const section = region(page, 'Event recap');
		await expect(section).toContainText(`Your matches at ${EVENT_NAME}, in numbers.`);
		const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
		expect(titles.at(-1)).toBe('Event recap');
		await section.getByRole('link', { name: 'See your event recap' }).click();
		await expect(page).toHaveURL(EVENT_RECAP);
		await expect(page).toHaveTitle('Event recap · Tamsin Vale · OPEN Pickleball');
		await expect(region(page, EVENT_NAME)).toBeVisible();
		await expect(figures(page)).toHaveCount(5);
		await expect(page.locator('#main')).not.toContainText(/demonstration|so far/i);
		// This page's own fetch answers, so the browser sends none.
		expect(reads).toEqual([]);
	});

	test('one match in the event is too few: no way in, and the page says so', async ({ page }) => {
		const reads = recapReads(page);
		await page.goto(MATCH);
		await expect(region(page, 'Details')).toBeVisible();
		await expect.poll(() => reads).toEqual([`events/${EVENT}`]);
		await expect(region(page, 'Event recap')).toHaveCount(0);

		await page.goto(EVENT_RECAP);
		await expect(region(page, EVENT_NAME)).toContainText(
			'OPEN has 1 match for your recap of this event. A recap needs 2 matches.'
		);
		await expect(anyShare(page)).toHaveCount(0);
	});

	test('says the same for an event that does not exist and one without you', async ({ page }) => {
		for (const code of ['E-NONE-0000', 'nothing', 'E-SEED-0002']) {
			await page.goto(`${RECAP}/events/${code}`);
			const section = region(page, 'Event recap');
			await expect(section).toContainText(
				"There's no recap for this event. A recap counts your matches in the event."
			);
			await expect(section.getByRole('button')).toHaveCount(0);
		}
	});

	test('says when it failed, and loads on Try again with focus on the section', async ({
		page
	}) => {
		await page.goto(EVENT_RECAP);
		await expect(region(page, EVENT_NAME)).toBeVisible();
		// Within the app, because a page load would forget the failure.
		await page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Insights' })
			.click();
		await expect(region(page, 'Season recap')).toBeVisible();
		await page.evaluate(
			(path) => window.__openMock!.failNext('GET', path, 500),
			`/api/v1/me/insights/recap/events/${EVENT}`
		);
		await page.goBack();
		const failed = region(page, 'Event recap');
		await expect(failed.getByText("Your recap didn't load.")).toBeVisible();
		await failed.getByRole('button', { name: 'Try again' }).click();
		await expect(region(page, EVENT_NAME)).toBeFocused();
	});
});

test("another player's pages and the preview go to Insights and ask for no recap", async ({
	page
}) => {
	const reads = recapReads(page);
	for (const [from, to] of [
		[`/players/${oren.code}/insights/recap/month?format=singles`, 'singles'],
		[`/players/${oren.code}/insights/recap/events/${EVENT}?format=singles`, 'singles'],
		[`${MONTH}?month=2026-09&preview=1`, 'preview'],
		[`${EVENT_RECAP}?preview=1`, 'preview']
	]) {
		await page.goto(from);
		await expect(page).toHaveURL(
			to === 'preview' ? `${INSIGHTS}?preview=1` : `/players/${oren.code}/insights?format=singles`
		);
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(page.getByTestId('rating-chart')).toBeVisible();
		await expect(wayIn(page)).toHaveCount(0);
	}
	expect(reads).toEqual([]);
	// Your own Insights asks, so the check above can fail.
	await page.goto(INSIGHTS);
	await expect.poll(() => reads.length).toBe(2);
});

test("the event's name goes on the picture only while its switch is on, and nowhere else", async ({
	page
}) => {
	await shareSheet(page);
	await answerRecap(page, 'events', fullEvent());
	await page.goto(EVENT_RECAP);
	await expect(anyShare(page)).toHaveCount(5);
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`);
	});
	const entry = page.getByRole('button', { name: 'Share your best run' });
	const dialog = page.getByRole('dialog', { name: 'Share your best run' });
	const picture = dialog.getByTestId('share-card');
	const toggle = dialog.getByRole('switch', { name: "Show the event's name" });
	const OFF = 'Best run · One event. 12 wins in a row. openpb.org';
	const press = async (count: number) => {
		await dialog.getByRole('button', { name: 'Share', exact: true }).click();
		await expect.poll(async () => (await shared(page)).length).toBe(count);
	};

	await entry.click();
	await expect(picture).toHaveAccessibleName(OFF);
	await expect(toggle).not.toBeChecked();
	await press(1);
	await toggle.click();
	await expect(picture).toHaveAccessibleName(
		`Best run · ${EVENT_NAME}. 12 wins in a row. openpb.org`
	);
	await press(2);
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);

	await entry.click();
	await expect(toggle).not.toBeChecked();
	await expect(picture).toHaveAccessibleName(OFF);
	await press(3);

	const [off, on, again] = await shared(page);
	for (const { file, type, text, url } of [off, on, again]) {
		expect({ file, type, text, url }).toEqual({
			file: 'open-event-best-run.png',
			type: 'image/png',
			text: 'My best run on OPEN at one event is 12 wins in a row.',
			url: 'https://openpb.org'
		});
	}
	expect(on.picture).not.toBe(off.picture);
	expect(again.picture).toBe(off.picture);
	expect(sent).toEqual([]);
});

const CARDS = [
	{
		what: 'month',
		path: `${MONTH}?month=2026-09`,
		ready: 'Your ratings in September 2026',
		title: 'Share your Doubles rating in September 2026',
		words:
			'Doubles rating, September 2026. Before September: 3.88, Reliability: Building. Latest in September: 3.80, Reliability: Reliable. Demonstration rating. openpb.org',
		switches: 1
	},
	{
		what: 'event',
		path: EVENT_RECAP,
		ready: EVENT_NAME,
		title: 'Share your partner matches',
		words: 'One event. 18 of 20 doubles matches with your most frequent partner. openpb.org',
		switches: 2
	}
];

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`both fit and work by keyboard (${colorScheme}, ${width}px)`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await shareSheet(page);
			await answerRecap(page, 'month', FULL_MONTH);
			await answerRecap(page, 'events', fullEvent());
			for (const { path, ready, title, words, switches } of CARDS) {
				await page.goto(path);
				await expect(region(page, ready)).toBeVisible();
				await expectNoSidewaysScroll(page);
				await expectNoAxeViolations(page, { settle: 'finite' });
				const entry = page.getByRole('button', { name: title });
				await entry.focus();
				await page.keyboard.press('Enter');
				const dialog = page.getByRole('dialog', { name: title });
				await expect(dialog.getByTestId('share-card')).toHaveAccessibleName(words);
				await expect(dialog.getByRole('switch')).toHaveCount(switches);
				await expect(dialog.getByRole('switch', { checked: true })).toHaveCount(0);
				await expectNoSidewaysScroll(page);
				await expectNoAxeViolations(page, { settle: 'finite' });
				await page.keyboard.press('Escape');
				await expect(dialog).toHaveCount(0);
				await expect(entry).toBeFocused();
			}
		});
	}
}

for (const width of [320, 390]) {
	test(`full recaps do not scroll sideways at 200% text, ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		await answerRecap(page, 'month', FULL_MONTH);
		// A long word, as an event's name can have.
		const name = 'Featherstonehaugh-Montgomery Pickleballmeisterschaften 2026';
		await answerRecap(page, 'events', fullEvent(name));
		for (const [path, ready, title] of [
			[CARDS[0].path, CARDS[0].ready, CARDS[0].title],
			[EVENT_RECAP, name, CARDS[1].title],
			[MATCH, 'Event recap', null]
		] as const) {
			await page.goto(path);
			await expect(region(page, ready)).toBeVisible();
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expectNoSidewaysScroll(page);
			if (title === null) continue;
			await page.getByRole('button', { name: title }).click();
			await expect(page.getByRole('dialog', { name: title })).toBeVisible();
			await expectNoSidewaysScroll(page);
		}
	});
}

test('has no share button before 18', async ({ page }) => {
	await answerRecap(page, 'month', FULL_MONTH);
	await answerRecap(page, 'events', fullEvent());
	await page.goto(MONTH);
	await expect(anyShare(page)).toHaveCount(7);
	await page.evaluate(
		(code) =>
			window.__openMock!.edit((state) => {
				state.players.find((p) => p.code === code)!.birthYear = 2010;
			}),
		tamsin.code
	);
	for (const path of [MONTH, EVENT_RECAP]) {
		await page.goto(path);
		await expect(figures(page)).toHaveCount(5);
		await expect(anyShare(page)).toHaveCount(0);
	}
});
