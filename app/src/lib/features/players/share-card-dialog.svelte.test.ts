import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the pictures need the app's fonts
import ShareCardDialog from './share-card-dialog.svelte';
import {
	CARD_HEIGHT,
	CARD_WIDTH,
	bestRunCard,
	closeGamesCard,
	comebacksCard,
	decidingGamesCard,
	drawCard,
	loadCardFonts,
	type CardSpec
} from './share-card.js';
import { milestoneCard } from './milestones.js';
import { recapRatings, recapTiles } from './season-recap.js';
import { eventTiles } from './event-recap.js';
import { monthRatings, monthTiles } from './month-recap.js';
import { eventOf, monthOf, ratingOf, recapOf, storedOf } from './season-recap-testing.js';

// The cards for close games and the best run (frontend#805), comebacks and deciding games (#918), and
// milestones (#919). Made-up numbers and names.

const closeGames = (won: number, lost: number) =>
	closeGamesCard(
		{ state: 'ready', minimum: 5, needed: 0, won, lost, share: won / (won + lost) },
		'doubles'
	);
const comebacks = (won: number, matchesCount: number) =>
	comebacksCard(
		{ state: 'ready', minimum: 5, needed: 0, won, matchesCount, share: won / matchesCount },
		'doubles'
	);
const decidingGames = (won: number, lost: number) =>
	decidingGamesCard(
		{ state: 'ready', minimum: 5, needed: 0, won, lost, share: won / (won + lost) },
		'doubles'
	);
const bestRun = (bestWin: number) =>
	bestRunCard(
		{ state: 'ready', minimum: 3, needed: 0, currentResult: 'win', currentLength: 1, bestWin },
		'doubles'
	)!;

const CARDS = [
	{
		card: closeGames(5, 3),
		title: 'Share your close games',
		words: 'Doubles. 5 of 8 close games won. openpb.org',
		text: 'I won 5 of 8 close games in my Doubles matches on OPEN.',
		file: 'open-doubles-close-games.png'
	},
	{
		card: comebacks(4, 5),
		title: 'Share your comebacks',
		words: 'Doubles. 4 of 5 best of 3 or 5 matches won after losing game 1. openpb.org',
		text: 'After losing game 1 in a best of 3 or 5, I won 4 of 5 Doubles matches on OPEN.',
		file: 'open-doubles-comebacks.png'
	},
	{
		card: decidingGames(3, 2),
		title: 'Share your deciding games',
		words: 'Doubles. 3 of 5 deciding games won. openpb.org',
		text: 'I won 3 of 5 deciding games in my Doubles matches on OPEN.',
		file: 'open-doubles-deciding-games.png'
	},
	{
		card: bestRun(4),
		title: 'Share your best run',
		words: 'Best Doubles run. 4 wins in a row. openpb.org',
		text: 'My best Doubles run on OPEN is 4 wins in a row.',
		file: 'open-doubles-best-run.png'
	},
	{
		card: milestoneCard({ kind: 'win_streak', target: 10 }),
		title: 'Share your milestone: 10 wins in a row',
		words: 'Milestone. 10 wins in a row. openpb.org',
		text: 'I reached a milestone on OPEN: 10 wins in a row.',
		file: 'open-milestone-win-streak-10.png'
	}
];

/** The season recap's cards (frontend#807), by key, with the longest words: the year under way. */
const recapCard = (key: string, more: Parameters<typeof recapOf>[0] = {}) =>
	recapTiles(recapOf(more), 2026).find((tile) => tile.key === key)!.card!;
const yearCard = (...args: Parameters<typeof ratingOf>) =>
	recapRatings(recapOf({ ratings: [ratingOf(...args)] }), 2026)[0].card;

/** An event's card (frontend#915), whose name the player can put on the picture. */
const eventCard = (key: string, name = 'Larkspur Winter League') =>
	eventTiles(eventOf({ event: { code: 'E-AAAA-AAAA', name } })).find((tile) => tile.key === key)!
		.card!;

const share = vi.fn(async (data: ShareData) => void data);

function stubShare(on: boolean) {
	Object.defineProperty(navigator, 'canShare', {
		configurable: true,
		value: on ? () => true : undefined
	});
	Object.defineProperty(navigator, 'share', { configurable: true, value: on ? share : undefined });
}

beforeEach(() => share.mockClear());

afterEach(async () => {
	await cleanup();
	stubShare(false);
});

describe.each(CARDS)('$title', ({ card, title, words, text, file }) => {
	it('names its button and dialog, and starts with the name off', async () => {
		stubShare(false);
		const screen = await render(ShareCardDialog, { card, name: 'Riley Marsh', testid: 'entry' });
		await screen.getByRole('button', { name: title, exact: true }).click();
		await expect.element(page.getByRole('dialog', { name: title, exact: true })).toBeVisible();
		await expect.element(page.getByTestId('share-card')).toHaveAccessibleName(words);
		const toggle = page.getByRole('switch', { name: 'Show my name' });
		await expect.element(toggle).not.toBeChecked();
		await toggle.click();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName(`Riley Marsh. ${words}`);
	});

	it('shares its picture and words with the link, and no name or code', async () => {
		stubShare(true);
		const screen = await render(ShareCardDialog, { card, name: 'Riley Marsh', testid: 'entry' });
		await screen.getByTestId('entry').click();
		await page.getByRole('button', { name: 'Share', exact: true }).click();
		await expect.poll(() => share.mock.calls.length).toBe(1);
		const [{ files, ...rest }] = share.mock.calls[0];
		expect(rest).toEqual({ text, url: 'https://openpb.org' });
		expect(files?.map(({ name, type }) => ({ name, type }))).toEqual([
			{ name: file, type: 'image/png' }
		]);
	});
});

describe("the event's name", () => {
	const picture = () => page.getByTestId('share-card');
	const toggle = () => page.getByRole('switch', { name: "Show the event's name" });
	const OFF = 'Best run · One event. 3 wins in a row. openpb.org';
	const ON = 'Best run · Larkspur Winter League. 3 wins in a row. openpb.org';

	it('has a switch, off, that says what the name can show', async () => {
		await render(ShareCardDialog, { card: eventCard('run'), name: 'Riley Marsh', open: true });
		await expect.element(picture()).toHaveAccessibleName(OFF);
		await expect.element(toggle()).not.toBeChecked();
		await expect.element(toggle()).toHaveAccessibleDescription('It can show where you were.');
		await toggle().click();
		await expect.element(picture()).toHaveAccessibleName(ON);
		await page.getByRole('switch', { name: 'Show my name' }).click();
		await expect.element(picture()).toHaveAccessibleName(`Riley Marsh. ${ON}`);
		await toggle().click();
		await expect.element(picture()).toHaveAccessibleName(`Riley Marsh. ${OFF}`);
	});

	it('has no switch on a card with no event', async () => {
		const [{ card }] = monthTiles(monthOf(), '2026-12');
		await render(ShareCardDialog, { card: card!, name: 'Riley Marsh', open: true });
		await expect.element(page.getByRole('switch', { name: 'Show my name' })).toBeVisible();
		expect(page.getByRole('switch').elements()).toHaveLength(1);
		await expect.element(page.getByText('It can show where you were.')).not.toBeInTheDocument();
	});

	it('is off again at the next opening', async () => {
		const screen = await render(ShareCardDialog, {
			card: eventCard('run'),
			name: null,
			testid: 'entry'
		});
		await screen.getByTestId('entry').click();
		await toggle().click();
		await expect.element(picture()).toHaveAccessibleName(ON);
		await page.getByRole('button', { name: 'Close' }).click();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		await screen.getByTestId('entry').click();
		await expect.element(toggle()).not.toBeChecked();
		await expect.element(picture()).toHaveAccessibleName(OFF);
	});

	it('is in no shared text or file name, also while it is on', async () => {
		stubShare(true);
		await render(ShareCardDialog, { card: eventCard('run'), name: null, open: true });
		await toggle().click();
		await expect.element(picture()).toHaveAccessibleName(ON);
		await page.getByRole('button', { name: 'Share', exact: true }).click();
		await expect.poll(() => share.mock.calls.length).toBe(1);
		const [{ files, ...rest }] = share.mock.calls[0];
		expect(rest).toEqual({
			text: 'My best run on OPEN at one event is 3 wins in a row.',
			url: 'https://openpb.org'
		});
		expect(files?.map(({ name }) => name)).toEqual(['open-event-best-run.png']);
	});

	it('is never in the picture shared right after it was turned off', async () => {
		stubShare(true);
		await render(ShareCardDialog, { card: eventCard('run'), name: null, open: true });
		const button = page.getByRole('button', { name: 'Share', exact: true });
		/** What Share sends, once the picture is drawn. */
		const sent = async () => {
			const before = share.mock.calls.length;
			await button.click();
			await expect.poll(() => share.mock.calls.length).toBe(before + 1);
			return [...new Uint8Array(await share.mock.calls[before][0].files![0].arrayBuffer())].join();
		};
		const without = await sent();
		await toggle().click();
		const withName = await sent();
		expect(withName).not.toBe(without);

		// In one go: the switch, then Share before the new picture is there.
		(toggle().element() as HTMLElement).click();
		await tick();
		(button.element() as HTMLElement).click();
		expect(share.mock.calls).toHaveLength(2);
		await expect.element(button).toHaveAttribute('aria-disabled', 'false');
		expect(await sent()).toBe(without);
	});
});

describe('the drawn picture', () => {
	// Each word in its own color, so the painted pixels say where it is.
	const PAINT = {
		primary: 'rgb(255, 255, 255)',
		secondary: 'rgb(0, 0, 0)',
		muted: 'rgb(255, 0, 0)',
		line: 'rgb(0, 255, 0)',
		confirmed: 'rgb(0, 0, 255)',
		warning: 'rgb(0, 0, 255)'
	};
	const LONG = 'Maximiliana Featherstonehaugh-Montgomery Wolfeschlegelstein';

	beforeAll(() => loadCardFonts());

	function draw(spec: CardSpec) {
		const canvas = document.createElement('canvas');
		canvas.width = CARD_WIDTH;
		canvas.height = CARD_HEIGHT;
		const ctx = canvas.getContext('2d')!;
		drawCard(ctx, spec, PAINT);
		return ctx.getImageData(0, 0, CARD_WIDTH, CARD_HEIGHT).data;
	}

	/**
	 * The columns the picture reaches, and the lines above the rule, as [first, last] rows with
	 * anything painted. A gap of a few rows is inside a line, as under the dot of an i.
	 */
	function painted(data: Uint8ClampedArray) {
		let left = CARD_WIDTH;
		let right = -1;
		const lines: [number, number][] = [];
		let foot = false;
		for (let y = 0; y < CARD_HEIGHT; y++) {
			let across = 0;
			for (let x = 0; x < CARD_WIDTH; x++) {
				const i = (y * CARD_WIDTH + x) * 4;
				if (data[i] > 250 && data[i + 1] > 250 && data[i + 2] > 250) continue;
				across++;
				left = Math.min(left, x);
				right = Math.max(right, x);
			}
			// The rule goes from margin to margin.
			foot ||= across === CARD_WIDTH - 160;
			if (foot || across === 0) continue;
			const last = lines.at(-1);
			if (last && y - last[1] <= 12) last[1] = y;
			else lines.push([y, y]);
		}
		return { left, right, lines };
	}

	/** Nothing between the two columns, in the rows from the labels to the levels. */
	function expectColumnGap(data: Uint8ClampedArray, lines: [number, number][]) {
		const found: string[] = [];
		for (let y = lines[2][0]; y <= lines[4][1]; y++) {
			for (let x = 512; x < 568; x++) {
				const i = (y * CARD_WIDTH + x) * 4;
				if (data[i] < 255 || data[i + 1] < 255 || data[i + 2] < 255) found.push(`${x}, ${y}`);
			}
		}
		expect(found).toEqual([]);
	}

	it.each([
		['5 of 8 with no name', closeGames(5, 3).spec(null), 0],
		['123 of 456 with a long name', closeGames(123, 333).spec(LONG), 1],
		['456 of 456 with a long name', closeGames(456, 0).spec(LONG), 1],
		['3 of 5 deciding games', decidingGames(3, 2).spec(null), 0],
		['123 of 456 deciding games with a long name', decidingGames(123, 333).spec(LONG), 1],
		['a run of 4', bestRun(4).spec(null), 0],
		['a run of 888 with a long name', bestRun(888).spec(LONG), 1],
		['a first match', milestoneCard({ kind: 'matches', target: 1 }).spec(null), 0],
		['100 matches', milestoneCard({ kind: 'matches', target: 100 }).spec(null), 0],
		[
			'1000 different opponents with a long name',
			milestoneCard({ kind: 'opponents', target: 1000 }).spec(LONG),
			1
		]
	])('keeps %s inside the margins, each line on its own', (_, spec, names) => {
		const { left, right, lines } = painted(draw(spec));
		expect(left).toBeGreaterThanOrEqual(76);
		expect(right).toBeLessThanOrEqual(CARD_WIDTH - 76);
		// The mark, (the name), the kicker, the figure and the caption.
		expect(lines).toHaveLength(4 + names);
	});

	it.each([
		['4 of 5', comebacks(4, 5).spec(null), 5],
		['123 of 456 with a long name', comebacks(123, 456).spec(LONG), 6]
	])('puts the comebacks caption on two lines, %s', (_, spec, count) => {
		const { left, right, lines } = painted(draw(spec));
		expect(left).toBeGreaterThanOrEqual(76);
		expect(right).toBeLessThanOrEqual(CARD_WIDTH - 76);
		// The mark, (the name), the kicker, the figure and the caption's two lines.
		expect(lines).toHaveLength(count);
	});

	it.each([
		['matches played', recapCard('matches').spec(null), 4],
		['days played', recapCard('days', { daysPlayed: 366 }).spec(LONG), 5],
		['the best run', recapCard('run').spec(LONG), 5],
		['close games', recapCard('close', { closeGames: { won: 123, lost: 333 } }).spec(null), 4],
		// Its caption takes two lines.
		['the partner matches', recapCard('partner').spec(null), 5],
		[
			'888 partner matches with a long name',
			recapCard('partner', { partner: { matchesTogether: 888, doublesMatches: 888 } }).spec(LONG),
			6
		],
		// The mark, the format, then the labels, the ratings, the levels and the pill.
		['one rating', yearCard('singles', { before: null }).spec(null), 6],
		['two ratings', yearCard('doubles').spec(null), 6],
		['two ratings with a long name', yearCard('doubles', { firstRated: true }).spec(LONG), 7]
	])('keeps the recap card of %s inside the margins, each line on its own', (_, spec, count) => {
		const { left, right, lines } = painted(draw(spec));
		expect(left).toBeGreaterThanOrEqual(76);
		expect(right).toBeLessThanOrEqual(CARD_WIDTH - 76);
		expect(lines).toHaveLength(count);
	});

	it.each([
		['the event off', eventCard('matches').spec(null, null), 4],
		['the event on', eventCard('run').spec(LONG, 'Larkspur Winter League'), 5],
		['a long event name', eventCard('matches').spec(null, `The 24th ${LONG} Invitational`), 4],
		['a long event name on the best run', eventCard('run').spec(LONG, `The 24th ${LONG}`), 5],
		['an event name with no spaces', eventCard('run').spec(null, 'W'.repeat(120)), 4]
	])('keeps the event card with %s inside the margins', (_, spec, count) => {
		const { left, right, lines } = painted(draw(spec));
		expect(left).toBeGreaterThanOrEqual(76);
		expect(right).toBeLessThanOrEqual(CARD_WIDTH - 76);
		expect(lines).toHaveLength(count);
	});

	const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

	it.each(MONTHS)('cuts no kicker of month %i, the one under way included', (month) => {
		const now = `2026-${String(month).padStart(2, '0')}`;
		const recap = monthOf({ month });
		const specs = [
			...monthTiles(recap, now).map(({ card }) => card!.spec(null)),
			monthRatings(recap, now)[0].card.spec(null)
		];
		const ctx = document.createElement('canvas').getContext('2d')!;
		ctx.font = '600 36px "Instrument Sans", sans-serif';
		ctx.letterSpacing = '5px';
		for (const spec of specs) {
			const kicker = 'kicker' in spec ? spec.kicker : spec.format;
			expect(ctx.measureText(kicker.toUpperCase()).width, kicker).toBeLessThanOrEqual(920);
			const { left, right } = painted(draw(spec));
			expect(left).toBeGreaterThanOrEqual(76);
			expect(right).toBeLessThanOrEqual(CARD_WIDTH - 76);
		}
	});

	it.each(MONTHS)('keeps the two ratings of month %i in their own columns', (month) => {
		const wide = storedOf(18.88, 'reliable');
		for (const firstRated of [true, false]) {
			const ratings = [ratingOf('doubles', { firstRated, before: wide, after: wide })];
			const [{ card }] = monthRatings(monthOf({ month, ratings }), '2026-12');
			const data = draw(card.spec(null));
			const { lines } = painted(data);
			expect(lines).toHaveLength(6);
			expectColumnGap(data, lines);
		}
	});

	it('keeps the two ratings of a recap card in their own columns', () => {
		const wide = storedOf(18.88, 'reliable');
		const data = draw(
			yearCard('doubles', { firstRated: true, before: wide, after: wide }).spec(null)
		);
		expectColumnGap(data, painted(data).lines);
	});

	it('has no Demonstration pill or reliability ring', () => {
		const data = draw(closeGames(5, 3).spec(null));
		let blue = 0;
		let green = 0;
		for (let i = 0; i < data.length; i += 4) {
			if (data[i + 2] > 200 && data[i] < 50 && data[i + 1] < 50) blue++;
			if (data[i + 1] > 200 && data[i] < 50 && data[i + 2] < 50) green++;
		}
		expect(blue).toBe(0);
		// Only the rule, 920 x 3.
		expect(green).toBe(920 * 3);
	});
});
