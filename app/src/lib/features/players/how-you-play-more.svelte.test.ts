import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import { STATS_CODE, formatStats, loadedStats, statsFailure } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type {
	FormatStats,
	InsightsMatch,
	InsightsSummary,
	MatchResult,
	PlayerStats
} from './types.js';

// Streaks, Variety of play and Doubles and singles in "How you play" on your own Insights page
// (frontend#789). Made-up matches and codes.

const matches = (results: string): InsightsMatch[] =>
	[...results].map((letter, index) => ({
		code: `M-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
		result: ({ W: 'win', L: 'loss', '-': 'neither' } as Record<string, MatchResult>)[letter],
		pointsWon: 11,
		pointsLost: 9
	}));

const part = { state: 'ready', minimum: 5, needed: 0, won: 6, lost: 4, share: 0.6 } as const;

/** Figures that don't agree with the matches: nothing is worked out again. */
const summary = (more: Partial<InsightsSummary> = {}): InsightsSummary => ({
	format: 'doubles',
	matches: matches('WWWWWLW-WWLL'),
	closeGames: part,
	points: part,
	streaks: {
		state: 'ready',
		minimum: 3,
		needed: 0,
		currentResult: 'loss',
		currentLength: 2,
		bestWin: 5
	},
	variety: { state: 'ready', minimum: 3, needed: 0, partners: 11, opponents: 19 },
	...more
});

const played = (doubles: Partial<FormatStats>, singles?: Partial<FormatStats>): PlayerStats => ({
	demonstration: true,
	formats: [
		formatStats({ matchesPlayed: 9, wins: 5, losses: 3, pointsWonPercentage: 51.5, ...doubles }),
		...(singles
			? [
					formatStats({
						format: 'singles',
						matchesPlayed: 3,
						wins: 1,
						losses: 2,
						pointsWonPercentage: 55.2,
						...singles
					})
				]
			: [])
	]
});
const BOTH = played({}, {});

async function show(more: Partial<InsightsSummary> = {}, stats?: PlayerStatsView, width = 672) {
	document.body.style.width = `${width}px`;
	const answer = summary(more);
	const view = new InsightsSummaryView(async () => answer);
	await view.load('P-AAAA-AAAA', answer.format);
	await render(HowYouPlay, { view, stats });
	await expect.element(section().getByText(/Pending, disputed/)).toBeVisible();
}

const section = () => page.getByRole('region', { name: 'How you play', exact: true });
const group = (name: string) => section().getByRole('group', { name, exact: true });
const streaks = () => group('Streaks');
const variety = () => group('Variety of play');
const split = () => group('Doubles and singles');
const marks = () => streaks().getByTestId('streak-mark').elements() as HTMLElement[];
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const said = (parent: Element) => [...parent.querySelectorAll('p')].map(words);
const rows = (table: Element) =>
	[...table.querySelectorAll('tr')].map((row) => [...row.children].map(words));
const figures = () =>
	[...variety().element().querySelectorAll('dl > div')].map((one) => [...one.children].map(words));

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

it('puts the three groups after Points won, before the note', async () => {
	await show({}, await loadedStats(BOTH));
	expect([...section().element().querySelectorAll('h3')].map(words)).toEqual([
		'Close games',
		'Points won',
		'Streaks',
		'Variety of play',
		'Doubles and singles'
	]);
	expect(said(section().element()).at(-1)).toMatch(/^Pending, disputed/);
	expect(section().element().querySelector('[class*="success"], [class*="danger"]')).toBeNull();
});

describe('Streaks', () => {
	it('has the summary as sent, a mark for each of the latest 10, a key and a table', async () => {
		await show();
		expect(said(streaks().element())).toEqual([
			'Your best run is 5 wins in a row, and your latest run is 2 losses.',
			'Your latest 10 matches, oldest first. Your best run can be older.'
		]);
		expect(marks().map(words)).toEqual(['W', 'W', 'W', 'L', 'W', '-', 'W', 'W', 'L', 'L']);
		expect(marks().map((mark) => mark.getAttribute('href'))).toEqual(
			[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((day) => `/matches/M-${day}`)
		);
		const key = streaks().getByTestId('streak-key');
		await expect.element(key).toHaveAttribute('aria-hidden', 'true');
		expect([...key.element().children].map(words)).toEqual(['W Won', 'L Lost', '- No winner']);

		await streaks().getByText('See the numbers').click();
		const table = streaks().getByRole('table', {
			name: 'Your latest 10 Doubles matches, newest first'
		});
		await expect.element(table).toBeVisible();
		expect(rows(table.element()).slice(0, 2)).toEqual([
			['Date', 'Result'],
			['12 Oct 2026', 'Lost']
		]);
		expect(rows(table.element())).toHaveLength(11);
	});

	it('tells a win, a loss and no winner apart by shape and fill as well as by letter', async () => {
		await show({ matches: matches('WL-') });
		const [win, loss, neither] = marks().map((mark) =>
			getComputedStyle(mark.querySelector('span')!)
		);
		const clear = 'rgba(0, 0, 0, 0)';
		expect(win.backgroundColor).not.toBe(clear);
		expect(parseFloat(win.borderRadius)).toBeGreaterThan(12);
		expect([loss.backgroundColor, loss.borderRadius]).toEqual([clear, '0px']);
		expect(parseFloat(loss.borderTopWidth)).toBeGreaterThan(0);
		expect([neither.backgroundColor, neither.borderTopWidth]).toEqual([clear, '0px']);
	});

	it('is one tab stop on the newest, moved by the arrow keys, Home and End', async () => {
		await show();
		expect(marks().filter((mark) => mark.tabIndex === 0)).toEqual([marks()[9]]);
		marks()[9].focus();
		const focused = () => document.activeElement?.getAttribute('aria-label');
		expect(focused()).toBe('12 Oct 2026: Lost');
		await userEvent.keyboard('{ArrowLeft}');
		expect(focused()).toBe('11 Oct 2026: Lost');
		await userEvent.keyboard('{Home}');
		expect(focused()).toBe('3 Oct 2026: Won');
		expect(marks().filter((mark) => mark.tabIndex === 0)).toEqual([marks()[0]]);
		await userEvent.keyboard('{End}');
		expect(focused()).toBe('12 Oct 2026: Lost');
	});

	it('has no latest run with no winner in the newest match, which is a "-"', async () => {
		await show({
			matches: matches('WW-'),
			streaks: { ...summary().streaks, currentResult: null, currentLength: 0, bestWin: 2 }
		});
		expect(said(streaks().element())).toEqual([
			'Your best run is 2 wins in a row.',
			'Your matches, oldest first.'
		]);
		expect(marks()[2].getAttribute('aria-label')).toBe('3 Oct 2026: No winner');
		expect(words(marks()[2])).toBe('-');
	});

	it('leaves "No winner" out of the key when no mark needs it', async () => {
		await show({ matches: matches('-WWWWWWWWLL') });
		const key = streaks().getByTestId('streak-key').element();
		expect([...key.children].map(words)).toEqual(['W Won', 'L Lost']);
	});

	it('says how many more it takes when sparse, with the marks and no run or table', async () => {
		await show({
			matches: matches('WW'),
			streaks: { ...summary().streaks, state: 'sparse', needed: 1, bestWin: 2 }
		});
		expect(said(streaks().element())).toEqual([
			'You have played 2 Doubles matches.',
			'Play 1 more match to see your best run.',
			'Your matches, oldest first.'
		]);
		expect(marks()).toHaveLength(2);
		expect(streaks().element().querySelector('details')).toBeNull();
	});

	it.each([
		[280, ''],
		[280, '200%']
	])('at %ipx with root text "%s", the marks fit and hold their letters', async (width, size) => {
		document.documentElement.style.fontSize = size;
		await show({}, await loadedStats(BOTH), width);
		const boxes = marks().map((mark) => mark.getBoundingClientRect());
		expect(new Set(boxes.map((box) => box.top)).size).toBe(size ? 2 : 1);
		for (const [index, mark] of marks().entries()) {
			expect(boxes[index].right).toBeLessThanOrEqual(width);
			const letter = document.createRange();
			letter.selectNodeContents(mark.querySelector('span')!);
			const text = letter.getBoundingClientRect();
			// Half a pixel for how the browser rounds a letter's box.
			const off = (text.left + text.right - boxes[index].left - boxes[index].right) / 2;
			expect(Math.abs(off)).toBeLessThanOrEqual(1);
			expect(text.top).toBeGreaterThanOrEqual(boxes[index].top);
			expect(text.bottom).toBeLessThanOrEqual(boxes[index].bottom);
		}
		expect(section().element().scrollWidth).toBeLessThanOrEqual(width);
	});
});

describe('Variety of play', () => {
	const NOTE = 'Playing with and against different people helps raise your reliability.';

	it('has the figures as sent and the line on reliability, with no table', async () => {
		await show();
		expect(figures()).toEqual([
			['Partners', '11'],
			['Opponents', '19']
		]);
		expect(said(variety().element())).toEqual([NOTE]);
		expect(variety().element().querySelector('details')).toBeNull();
	});

	it('has only opponents for singles', async () => {
		await show({
			format: 'singles',
			variety: { ...summary().variety, partners: null, opponents: 4 }
		});
		expect(figures()).toEqual([['Opponents', '4']]);
		expect(said(variety().element())).toEqual([
			'Playing against different people helps raise your reliability.'
		]);
	});

	it('says how many more it takes when sparse', async () => {
		await show({
			variety: { state: 'sparse', minimum: 3, needed: 1, partners: 1, opponents: 2 }
		});
		expect(figures()).toEqual([]);
		expect(said(variety().element())).toEqual([
			'You have played with 1 partner and against 2 opponents.',
			'Play 1 more match to see your totals here.',
			NOTE
		]);
	});
});

describe('Doubles and singles', () => {
	const bars = () => [...split().element().querySelectorAll('svg rect')];

	it('has a bar for each on one scale from 0 to 100%, with its figure, and a table', async () => {
		await show({}, await loadedStats(BOTH));
		await expect.poll(() => bars().length).toBe(2);
		const text = 'You won 51.5% of the points in Doubles and 55.2% in Singles.';
		expect(said(split().element())).toEqual([text]);
		expect(words(split().element().querySelector('figcaption')!)).toBe(text);
		const svg = split().element().querySelector('figure svg')!.getBoundingClientRect();
		expect(bars().map((bar) => bar.getBoundingClientRect().width / svg.width)).toEqual([
			expect.closeTo(0.515, 2),
			expect.closeTo(0.552, 2)
		]);
		expect([...split().element().querySelectorAll('svg text')].map(words)).toEqual([
			'Doubles 51.5%',
			'Singles 55.2%',
			'0%',
			'100%'
		]);
		await split().getByText('See the numbers').click();
		const table = split().getByRole('table', { name: 'Your points won in Doubles and Singles' });
		await expect.element(table).toBeVisible();
		expect(rows(table.element())).toEqual([
			['Format', 'Played', 'Won', 'Lost', 'Points won'],
			['Doubles', '9', '5', '3', '51.5%'],
			['Singles', '3', '1', '2', '55.2%']
		]);
	});

	it('is the same in the Singles pick', async () => {
		await show({ format: 'singles' }, await loadedStats(BOTH));
		expect(said(split().element())).toEqual([
			'You won 51.5% of the points in Doubles and 55.2% in Singles.'
		]);
	});

	it.each([
		[
			played({}, { matchesPlayed: 2 }),
			[
				'You have played 9 Doubles matches and 2 Singles matches.',
				'Play 1 more Singles match to compare them.'
			]
		],
		[
			played({}),
			[
				'You have played 9 Doubles matches and no Singles matches.',
				'Play 3 more Singles matches to compare them.'
			]
		],
		[
			played({}, { pointsWonPercentage: null }),
			['Your Singles matches have no points recorded, so there is nothing to compare.']
		]
	])('has words and no chart when there is nothing to compare, case %#', async (sent, texts) => {
		await show({}, await loadedStats(sent));
		expect(said(split().element())).toEqual(texts);
		expect(split().element().querySelector('figure, details')).toBeNull();
	});

	it('has a loading line while Stats loads again', async () => {
		await show({}, await loadedStats('loading'));
		await expect.element(split().getByRole('status')).toBeInTheDocument();
		expect(split().element().querySelector('figure, details')).toBeNull();
	});

	it('points to Stats after a failure, with no second button, then follows its retry', async () => {
		const answers = [statsFailure(), BOTH];
		const stats = new PlayerStatsView(async () => {
			const answer = answers.shift()!;
			if (answer instanceof Error) throw answer;
			return answer;
		});
		await stats.load(STATS_CODE);
		await show({}, stats);
		expect(said(split().element())).toEqual(["Your stats didn't load. Try again under Stats."]);
		expect(split().getByRole('button').elements()).toHaveLength(0);
		await stats.retry();
		await expect.poll(() => bars().length).toBe(2);
	});

	it.each(['left out', 'idle', 'hidden'] as const)('is not there with Stats %s', async (how) => {
		await show(
			{},
			how === 'left out'
				? undefined
				: how === 'idle'
					? new PlayerStatsView()
					: await loadedStats(null)
		);
		await expect.element(variety()).toBeVisible();
		expect(split().elements()).toHaveLength(0);
	});

	it.each([
		[280, ''],
		[280, '200%'],
		[672, '']
	])('at %ipx with root text "%s", nothing is clipped or overlaps', async (width, size) => {
		document.documentElement.style.fontSize = size;
		const ends = played({ pointsWonPercentage: 0 }, { pointsWonPercentage: 100 });
		await show({}, await loadedStats(ends), width);
		// A bar of 0 draws nothing.
		await expect.poll(() => bars().length).toBe(1);
		const figure = split().element().querySelector('figure')!.getBoundingClientRect();
		const boxes = [...split().element().querySelectorAll('svg text, svg rect')].map((one) =>
			one.getBoundingClientRect()
		);
		for (const [index, one] of boxes.entries()) {
			// A pixel for how the browser rounds a letter's box.
			expect(one.left).toBeGreaterThanOrEqual(figure.left - 1);
			expect(one.right).toBeLessThanOrEqual(figure.right + 1);
			expect(one.top).toBeGreaterThanOrEqual(figure.top - 1);
			expect(one.bottom).toBeLessThanOrEqual(figure.bottom + 1);
			for (const other of boxes.slice(index + 1)) {
				const apart =
					one.right <= other.left ||
					other.right <= one.left ||
					one.bottom <= other.top ||
					other.bottom <= one.top;
				expect(apart).toBe(true);
			}
		}
	});
});
