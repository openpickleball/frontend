import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import type { InsightsMatch, InsightsSummary, Streaks, Variety, WonAndLost } from './types.js';

// "How you play" on your own Insights page (frontend#788). Made-up matches and codes.

const PLAYER = 'P-AAAA-AAAA';

const matches = (...points: [number, number][]): InsightsMatch[] =>
	points.map(([pointsWon, pointsLost], index) => ({
		code: `M-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
		result: pointsWon > pointsLost ? 'win' : pointsWon < pointsLost ? 'loss' : 'neither',
		pointsWon,
		pointsLost
	}));

const part = (more: Partial<WonAndLost>): WonAndLost => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 0,
	lost: 0,
	share: null,
	...more
});

const streaks = (more: Partial<Streaks>): Streaks => ({
	state: 'ready',
	minimum: 3,
	needed: 0,
	currentResult: null,
	currentLength: 0,
	bestWin: 0,
	...more
});

const variety = (more: Partial<Variety>): Variety => ({
	state: 'ready',
	minimum: 3,
	needed: 0,
	partners: 0,
	opponents: 0,
	...more
});

const FULL: InsightsSummary = {
	format: 'doubles',
	matches: matches([33, 30], [11, 22], [22, 11], [15, 11], [11, 5], [20, 22]),
	closeGames: part({ won: 9, lost: 5, share: 9 / 14 }),
	points: part({ won: 112, lost: 101, share: 112 / 213 }),
	streaks: streaks({ currentResult: 'loss', currentLength: 1, bestWin: 3 }),
	variety: variety({ partners: 3, opponents: 5 })
};
const SPARSE: InsightsSummary = {
	format: 'doubles',
	matches: matches([22, 20], [30, 26], [11, 11]),
	closeGames: part({ state: 'sparse', needed: 3, won: 1, lost: 1 }),
	points: part({ state: 'sparse', needed: 2, won: 63, lost: 57 }),
	streaks: streaks({ state: 'sparse', needed: 1, bestWin: 2 }),
	variety: variety({ state: 'sparse', needed: 1, partners: 2, opponents: 4 })
};
const NONE: InsightsSummary = {
	format: 'doubles',
	matches: [],
	closeGames: part({ state: 'empty', needed: 5 }),
	points: part({ state: 'empty', needed: 5 }),
	streaks: streaks({ state: 'empty', needed: 3 }),
	variety: variety({ state: 'empty', needed: 3 })
};

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (InsightsSummary | Error)[]): Promise<InsightsSummaryView> {
	const view = new InsightsSummaryView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, 'doubles');
	return view;
}

const section = () => page.getByRole('region', { name: 'How you play', exact: true });
const close = () => section().getByRole('group', { name: 'Close games', exact: true });
const points = () => section().getByRole('group', { name: 'Points won', exact: true });
const dots = () => points().getByTestId('points-dot');
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const said = (parent: Element) => [...parent.querySelectorAll('p')].map(words);
const rows = (table: Element) =>
	[...table.querySelectorAll('tr')].map((row) => [...row.children].map(words));
const count = (selector: string) => section().element().querySelectorAll(selector).length;

async function show(view: InsightsSummaryView, width = 672) {
	document.body.style.width = `${width}px`;
	await render(HowYouPlay, { view });
}

const NOTE = 'Pending, disputed, voided and on hold matches are left out.';
const CLOSE_NOTE = 'A close game is won by 1 or 2 points.';

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('How you play, with enough of both', () => {
	it('shows each question with its summary, chart and table, then one note', async () => {
		await show(await loaded(FULL));
		await expect.element(dots().first()).toBeInTheDocument();
		expect(said(close().element())).toEqual(['You won 9 of 14 close games (64.3%).', CLOSE_NOTE]);
		expect(said(points().element())).toEqual([
			'You won 52.6% of the points in your Doubles matches.',
			'Each dot is one match. The line is your share over 5 matches in a row, or fewer at the start.'
		]);
		expect(said(section().element()).filter((text) => text === NOTE)).toHaveLength(1);
		expect(said(section().element()).at(-1)).toBe(NOTE);

		await close().getByText('See the numbers').click();
		const games = close().getByRole('table', { name: 'Close games in your Doubles matches' });
		await expect.element(games).toBeVisible();
		expect(rows(games.element())).toEqual([
			['Result', 'Games'],
			['Won', '9'],
			['Lost', '5']
		]);
		await points().getByText('See the numbers').click();
		const table = points().getByRole('table', {
			name: 'Your share of points in each Doubles match, newest first'
		});
		await expect.element(table).toBeVisible();
		expect(rows(table.element()).slice(0, 2)).toEqual([
			['Date', 'Points', 'Share', 'Last 5 matches'],
			['6 Oct 2026', '20 to 22', '47.6%', '52.7%']
		]);
		expect(rows(table.element())).toHaveLength(7);
	});

	it('has no Pilot rating label, since it shows no rating', async () => {
		await show(await loaded(FULL));
		await expect.element(close()).toBeVisible();
		expect(section().getByRole('button').elements()).toHaveLength(0);
	});

	it('uses no green or red, and tells Won and Lost apart by place and words', async () => {
		await show(await loaded(FULL));
		const bars = () => [...close().element().querySelectorAll('svg rect')];
		await expect.poll(() => bars().length).toBe(2);
		expect(count('[class*="success"], [class*="danger"]')).toBe(0);
		const [won, lost] = bars().map((bar) => bar.getBoundingClientRect());
		expect(won.right).toBeLessThan(lost.left);
		expect(won.width / (won.width + lost.width)).toBeCloseTo(9 / 14, 1);
		const labels = [...close().element().querySelectorAll('svg text')];
		expect(labels.map(words)).toEqual(['Won 9', 'Lost 5']);
		const [first, last] = labels.map((label) => label.getBoundingClientRect());
		expect(Math.abs(first.left - won.left)).toBeLessThan(2);
		expect(Math.abs(last.right - lost.right)).toBeLessThan(2);
		expect(first.top).toBeGreaterThanOrEqual(won.bottom);
	});

	it.each([
		[{ won: 0, lost: 6, share: 0 }, ['Won 0', 'Lost 6'], 'fill-faint'],
		[{ won: 6, lost: 0, share: 1 }, ['Won 6', 'Lost 0'], 'fill-secondary']
	])('draws one part when a side has none: %o', async (record, labels, fill) => {
		await show(await loaded({ ...FULL, closeGames: part(record) }));
		const bars = () => [...close().element().querySelectorAll('svg rect')];
		await expect.poll(() => bars().length).toBe(1);
		expect(bars()[0].classList.contains(fill)).toBe(true);
		expect(bars()[0].getBoundingClientRect().width).toBeCloseTo(672, 0);
		expect([...close().element().querySelectorAll('svg text')].map(words)).toEqual(labels);
	});
});

describe('the points chart', () => {
	it('draws a dot per match that links to it, one line, and a line at 50%', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		expect(
			dots()
				.elements()
				.map((dot) => dot.getAttribute('href'))
		).toEqual(['M-1', 'M-2', 'M-3', 'M-4', 'M-5', 'M-6'].map((code) => `/matches/${code}`));
		expect(points().element().querySelectorAll('figure path')).toHaveLength(1);
		const labels = [...points().element().querySelectorAll('svg text')].map(words);
		expect(labels).toContain('50%');
		expect(labels.slice(-2)).toEqual(['Oldest', 'Newest']);
	});

	it('is one tab stop, moved by the arrow keys, Home and End, with a tooltip', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const all = dots().elements() as HTMLElement[];
		expect(all.filter((dot) => dot.tabIndex === 0)).toEqual([all[5]]);
		all[5].focus();
		const focused = () => document.activeElement?.getAttribute('aria-label');
		expect(focused()).toBe('6 Oct 2026: 47.6% of points, 20 to 22, 52.7% over the last 5 matches');
		await userEvent.keyboard('{ArrowLeft}');
		expect(focused()).toMatch(/^5 Oct 2026/);
		await userEvent.keyboard('{Home}');
		expect(focused()).toBe('1 Oct 2026: 52.4% of points, 33 to 30, 52.4% over 1 match');
		const tip = points().getByTestId('chart-tooltip');
		await expect.element(tip).toMatchTextContent('52.4%');
		await expect.element(tip).toMatchTextContent('33 to 30');
		await expect.element(tip).toMatchTextContent('1 Oct 2026');
		await userEvent.keyboard('{End}');
		expect(focused()).toMatch(/^6 Oct 2026/);
		await expect.element(tip).toMatchTextContent('Last 5: 52.7%');
	});

	it('puts a real link to the pointed match over the plot, hidden from a screen reader', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const link = points().getByTestId('points-pointer-link');
		expect(link.elements()).toHaveLength(0);
		const at = (dots().elements()[1] as Element).getBoundingClientRect();
		const svg = points().element().querySelector('figure svg')!;
		svg.dispatchEvent(
			new PointerEvent('pointermove', {
				bubbles: true,
				pointerType: 'mouse',
				clientX: at.x + at.width / 2 + 3,
				clientY: at.y + 40
			})
		);
		await expect.element(link).toHaveAttribute('href', '/matches/M-2');
		await expect.element(link).toHaveAttribute('aria-hidden', 'true');
		await expect.element(link).toHaveAttribute('tabindex', '-1');
	});

	it('says what it draws to a screen reader', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const figure = points().element().querySelector('figure')!;
		expect(words(figure.querySelector('figcaption')!)).toBe(
			'Your share of points in 6 Doubles matches, oldest first.'
		);
		expect(figure.querySelector('svg')?.getAttribute('aria-label')).toBe('Your Doubles matches');
	});

	it('draws and lists the latest 30, and says so', async () => {
		const many = matches(...Array.from({ length: 40 }, (): [number, number] => [11, 9]));
		await show(await loaded({ ...FULL, matches: many }), 288);
		await expect.poll(() => dots().elements().length).toBe(30);
		expect(said(points().element())[1]).toBe(
			'The chart shows your latest 30 matches. Each dot is one match. The line is your share over 5 matches in a row.'
		);
		expect(points().element().querySelectorAll('tbody tr')).toHaveLength(30);
	});

	it('has no chart or table when no point was played', async () => {
		await show(
			await loaded({
				...FULL,
				matches: matches([0, 0], [0, 0], [0, 0], [0, 0], [0, 0]),
				points: part({ share: null })
			})
		);
		await expect.element(points()).toBeVisible();
		expect(said(points().element())).toEqual(['Your Doubles matches have no points recorded.']);
		expect(points().element().querySelector('svg, details')).toBeNull();
	});
});

describe('the drawings fit', () => {
	it.each([
		[288, ''],
		[288, '200%'],
		[672, '']
	])('at %ipx with root text "%s", nothing is clipped or overlaps', async (width, size) => {
		document.documentElement.style.fontSize = size;
		// The app's font, as `app.html` sets it. Without it the labels are in the system's font, which
		// is wider on a Mac than the room the chart leaves for them (frontend#1052).
		document.body.style.fontFamily = 'var(--font-body)';
		await document.fonts.load('12px "Instrument Sans"');
		const wide = matches([11, 0], [0, 11], [11, 11], [11, 9], [9, 11], [15, 13]);
		await show(await loaded({ ...FULL, matches: wide }), width);
		await expect.poll(() => dots().elements().length).toBe(6);
		for (const figure of section().element().querySelectorAll('figure')) {
			const box = figure.getBoundingClientRect();
			const texts = [...figure.querySelectorAll('svg text')].map((text) => ({
				text: words(text),
				box: text.getBoundingClientRect()
			}));
			const marks = [...figure.querySelectorAll('svg rect, svg circle[r="4"]')].map((mark) => ({
				text: 'a mark',
				box: mark.getBoundingClientRect()
			}));
			// A pixel for how the browser rounds a letter's box.
			for (const [index, one] of texts.entries()) {
				expect(one.box.left, one.text).toBeGreaterThanOrEqual(box.left - 1);
				expect(one.box.right, one.text).toBeLessThanOrEqual(box.right + 1);
				expect(one.box.bottom, one.text).toBeLessThanOrEqual(box.bottom + 1);
				for (const other of [...texts.slice(index + 1), ...marks]) {
					const apart =
						one.box.right <= other.box.left ||
						other.box.right <= one.box.left ||
						one.box.bottom <= other.box.top ||
						other.box.bottom <= one.box.top;
					expect(apart, `${one.text} touches ${other.text}`).toBe(true);
				}
			}
		}
		expect(section().element().scrollWidth).toBeLessThanOrEqual(width);
	});
});

describe('the points chart, crowded', () => {
	it('draws the line over the dots, so 30 of them never cut it into dashes', async () => {
		await show(await loaded(FULL), 288);
		await expect.poll(() => dots().elements().length).toBe(6);
		const line = points().element().querySelector('figure path')!;
		for (const dot of dots().elements()) {
			expect(dot.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
	});

	it('keeps the tooltip inside the chart at 200% text on a narrow phone', async () => {
		document.documentElement.style.fontSize = '200%';
		await show(await loaded(FULL), 288);
		await expect.poll(() => dots().elements().length).toBe(6);
		const tip = points().getByTestId('chart-tooltip');
		for (const dot of dots().elements() as HTMLElement[]) {
			dot.focus();
			await expect.element(tip).toBeInTheDocument();
			const box = tip.element().getBoundingClientRect();
			expect(box.left).toBeGreaterThanOrEqual(0);
			expect(box.right).toBeLessThanOrEqual(288);
		}
	});
});

describe('How you play, with too little', () => {
	it('says what each part has and how many more it takes, with no chart', async () => {
		await show(await loaded(SPARSE));
		await expect.element(close()).toBeVisible();
		expect(said(close().element())).toEqual([
			'You have played 2 close games and won 1.',
			'Play 3 more to see your record here.',
			CLOSE_NOTE
		]);
		expect(said(points().element())).toEqual([
			'You have won 63 of 120 points in 3 Doubles matches.',
			'Play 2 more matches to see your trend.'
		]);
		expect(said(section().element()).at(-1)).toBe(NOTE);
		expect(count('figure, details')).toBe(0);
	});

	it('says when there is no close game, beside a full points chart', async () => {
		await show(await loaded({ ...FULL, closeGames: part({ state: 'empty', needed: 5 }) }));
		await expect.element(close()).toBeVisible();
		expect(said(close().element())).toEqual([
			'You have no close Doubles games yet.',
			'Your record shows here after 5 close games.',
			CLOSE_NOTE
		]);
		await expect.poll(() => dots().elements().length).toBe(6);
	});

	it('follows the state the backend sent, not a count', async () => {
		await show(await loaded({ ...FULL, closeGames: { ...FULL.closeGames, state: 'sparse' } }));
		await expect
			.element(close().getByText('You have played 14 close games and won 9.'))
			.toBeVisible();
	});

	it('has one text and Record a match when there is no match at all', async () => {
		await show(await loaded(NONE));
		await expect.element(section()).toBeVisible();
		expect(said(section().element())).toEqual([
			'You have no Doubles matches that count yet.',
			'This section starts with your first one.'
		]);
		await expect
			.element(section().getByRole('link', { name: 'Record a match' }))
			.toHaveAttribute('href', '/record');
		expect(count('h3, figure, details')).toBe(0);
	});
});

describe('How you play, while it loads or after it fails', () => {
	it('shows nothing before it is asked for, then a loading line', async () => {
		const view = new InsightsSummaryView(() => new Promise(() => {}));
		await show(view);
		expect(section().elements()).toHaveLength(0);
		void view.load(PLAYER, 'doubles');
		await expect.element(section().getByRole('status')).toBeInTheDocument();
		expect(words(section().getByRole('status').element())).toBe('Loading how you play…');
		expect(count('h3')).toBe(0);
	});

	it.each([
		['network', "You're offline.", 'How you play needs a connection.'],
		['server', "How you play didn't load.", 'Something went wrong on our side.']
	] as const)('says why it failed: %s', async (kind, title, text) => {
		await show(await loaded(failure(kind)));
		await expect.element(section().getByText(title)).toBeVisible();
		await expect.element(section()).toMatchTextContent(text);
		expect(count('h3')).toBe(0);
	});

	it('loads again on Try again, and keeps focus on the section', async () => {
		await show(await loaded(failure('server'), failure('server'), FULL));
		const again = () => section().getByRole('button', { name: 'Try again' });
		await again().click();
		await expect.element(section()).toHaveFocus();
		await again().click();
		await expect.element(close()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});
});
