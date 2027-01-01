import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { EMPTY, FULL, SPARSE, change, matchesOf } from './match-map-testing.js';
import { MatchMapView } from './match-map-view.svelte.js';
import MatchMapSection from './match-map.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { MatchMap, RatingChange } from './types.js';

// "Match map" on your own Insights page (frontend#920). Made-up matches and ratings.

const PLAYER = 'P-AAAA-AAAA';

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (MatchMap | Error | null)[]): Promise<MatchMapView> {
	const view = new MatchMapView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, 'doubles');
	return view;
}

/** Newest first, as the history has them. The last is before the first match. */
const HISTORY = [
	change('2026-11-05T09:00:00Z', 3.9),
	change('2026-10-15T09:00:00Z', 3.6),
	change('2026-09-01T09:00:00Z', 1.2)
];

async function history(items: RatingChange[] | Error = HISTORY): Promise<RatingHistorySeries> {
	const series = new RatingHistorySeries(async () => {
		if (items instanceof Error) throw items;
		return { items, count: items.length };
	});
	await series.load(PLAYER);
	return series;
}

const section = () => page.getByRole('region', { name: 'Match map', exact: true });
const marks = () => section().getByTestId('map-mark');
const label = () => section().getByRole('button', { name: /what this means/ });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const said = () => [...section().element().querySelectorAll('p')].map(words).filter(Boolean);
const tableRows = () =>
	[...section().element().querySelectorAll('table tr')].map((row) => [...row.children].map(words));
const line = () => [...section().element().querySelectorAll('[data-testid="map-line"] path')];
const key = () =>
	[...section().element().querySelectorAll('[data-testid="chart-key"] li')].map(words);
const spot = () => section().getByRole('list', { name: /at this spot/ });
const spotLinks = () => spot().getByRole('link');

async function show(view: MatchMapView, series?: RatingHistorySeries, width = 672) {
	document.body.style.width = `${width}px`;
	await render(MatchMapSection, { view, series: series ?? (await history()) });
}

/** Where mark `index` is in the SVG. */
function placeOf(index: number) {
	const svg = section().element().querySelector('figure svg')!.getBoundingClientRect();
	const target = marks().elements()[index].querySelector('circle[r="12"]')!;
	return {
		x: Number(target.getAttribute('cx')),
		y: Number(target.getAttribute('cy')),
		left: svg.left,
		top: svg.top
	};
}

const NOTE =
	"Each mark is one match, as high as the other team's rating just before it. In doubles, that is the average of the two players. The line is your own rating, by the day each change was recorded, so it can be later than the match. These values can change when ratings are recalculated.";

let opened: string[] = [];
/** Notes where each click that the page leaves to the browser goes, instead of going there. */
const stay = (event: MouseEvent) => {
	const link = event.composedPath().find((node) => node instanceof Element && node.matches('a'));
	if (!link) return;
	if (!event.defaultPrevented) opened.push((link as Element).getAttribute('href') ?? '');
	event.preventDefault();
};

beforeEach(() => {
	document.body.style.margin = '0';
	opened = [];
	window.addEventListener('click', stay);
	window.addEventListener('contextmenu', stay);
});

afterEach(async () => {
	window.removeEventListener('click', stay);
	window.removeEventListener('contextmenu', stay);
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('with enough matches', () => {
	it('shows the summary, the chart, the note and the table, with one label', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		expect(said()).toEqual(['6 Doubles matches, against teams rated 3.12 to 4.05.', NOTE]);
		expect(label().elements()).toHaveLength(1);
		expect(key()).toEqual(['Won', 'Lost', 'No winner', 'Your rating']);
		expect(tableRows()).toEqual([
			['Date', 'Result', "Other team's rating"],
			['30 Oct 2026', 'Won', '3.65'],
			['20 Oct 2026', 'No winner', '3.12'],
			['10 Oct 2026', 'Won', '4.05'],
			['10 Oct 2026', 'Won', '3.21'],
			['10 Oct 2026', 'Lost', '3.20'],
			['1 Oct 2026', 'Won', '3.40']
		]);
		expect(section().getByRole('table').elements()).toHaveLength(0);
		await section().getByText('See the numbers').click();
		await expect
			.element(
				section().getByRole('table', {
					name: "Your Doubles matches by the other team's rating, newest first"
				})
			)
			.toBeVisible();
	});

	it('links each mark to its match, named by its date, result and rating', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		const drawn = marks().elements();
		expect(drawn.map((mark) => mark.getAttribute('href'))).toEqual(
			FULL.matches.map((match) => `/matches/${match.code}`)
		);
		expect(drawn.map((mark) => mark.getAttribute('aria-label')).slice(0, 2)).toEqual([
			'1 Oct 2026: Won, other team rated 3.40',
			'10 Oct 2026: Lost, other team rated 3.20'
		]);
		const figure = section().element().querySelector('figure')!;
		expect(words(figure.querySelector('figcaption')!)).toBe(
			"6 Doubles matches by date and the other team's rating, oldest first, with your own rating as a line."
		);
		expect(figure.querySelector('svg')?.getAttribute('role')).toBe('group');
	});

	it('places a mark by its date and rating, and labels the ends', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		const places = FULL.matches.map((_, index) => placeOf(index));
		// By the start of each day here, where the clocks can change in October.
		const starts = [1, 10, 10, 10, 20, 30].map((day) => new Date(2026, 9, day).getTime());
		const step = (places[5].x - places[0].x) / (starts[5] - starts[0]);
		expect(step).toBeGreaterThan(0);
		places.forEach(({ x }, index) =>
			expect(x).toBeCloseTo(places[0].x + (starts[index] - starts[0]) * step, 3)
		);
		// Higher rated is higher up.
		const byRating = FULL.matches.map((match, index) => ({ ...match, y: places[index].y }));
		byRating.sort((a, b) => a.opponentRating - b.opponentRating);
		expect(byRating.map(({ y }) => y)).toEqual(byRating.map(({ y }) => y).sort((a, b) => b - a));
		const texts = [...section().element().querySelectorAll('figure svg text')].map(words);
		// The line goes on after the last match.
		expect(texts.slice(-2)).toEqual(['1 Oct 2026', '5 Nov 2026']);
	});

	it('tells the results apart by shape, and never by green or red', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		const [won, lost, , , neither] = marks().elements();
		expect(won.querySelectorAll('circle:not([r="12"]).fill-secondary')).toHaveLength(1);
		expect(won.querySelectorAll('rect')).toHaveLength(0);
		const shape = (mark: Element) => mark.querySelector('rect')!;
		expect(shape(lost).getAttribute('class')).toContain('fill-primary');
		expect(shape(lost).getAttribute('width')).toBe(shape(lost).getAttribute('height'));
		expect(Number(shape(neither).getAttribute('width'))).toBeGreaterThan(
			Number(shape(neither).getAttribute('height'))
		);
		expect(
			section().element().querySelectorAll('[class*="success"], [class*="danger"]')
		).toHaveLength(0);
	});

	it('draws your rating as a line under the marks, from the first match on', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => line().length).toBe(1);
		// Two points: the change before the first match is not one of them.
		expect(line()[0].getAttribute('d')!.match(/[ML]/g)).toHaveLength(2);
		const under = line()[0].compareDocumentPosition(marks().elements()[0]);
		expect(under & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		// The axis holds the marks and the line, not a rating from before the first match.
		const labels = [...section().element().querySelectorAll('figure svg text')].map(words);
		expect(labels[0]).toBe('3.00');
	});

	it('breaks the line where a recount removed the rating', async () => {
		const removed = [
			change('2026-10-29T09:00:00Z', 3.5),
			change('2026-10-28T09:00:00Z', 3.4),
			change('2026-10-12T09:00:00Z', 3.3, { kind: 'removed' }),
			change('2026-10-05T09:00:00Z', 3.3),
			change('2026-10-02T09:00:00Z', 3.2)
		];
		await show(await loaded(FULL), await history(removed));
		await expect.poll(() => line().length).toBe(2);
	});

	it.each([
		['failed', failure('server')],
		['has nothing', []],
		['has nothing in that time', HISTORY.slice(2)]
	])('leaves only the line out when the history %s', async (_, items) => {
		await show(await loaded(FULL), await history(items));
		await expect.poll(() => marks().elements().length).toBe(6);
		expect(line()).toHaveLength(0);
		expect(key()).toEqual(['Won', 'Lost', 'No winner']);
		expect(said()[1]).not.toContain('line');
		expect(label().elements()).toHaveLength(1);
	});

	it('says how many matches are left out, and how many older ones are not shown', async () => {
		await show(await loaded({ ...FULL, matchesLeftOut: 3, olderMatchesCount: 35 }));
		await expect.poll(() => marks().elements().length).toBe(6);
		expect(said().slice(1)).toEqual([
			`${NOTE} The map shows your newest 6 matches. 35 older ones aren't shown.`,
			"3 more matches that count aren't on the map. Their ratings may not be worked out yet, they may not have been rated, or a player's account may be inactive."
		]);
	});

	it('says player for team in Singles', async () => {
		await show(await loaded({ ...FULL, format: 'singles' }));
		await expect.poll(() => marks().elements().length).toBe(6);
		expect(section().element().textContent).not.toMatch(/team/i);
	});

	it('draws matches of one day in the middle, with one date', async () => {
		const matches = matchesOf(
			...FULL.matches.map((match) => ({ ...match, playedOn: '2026-10-08' }))
		);
		await show(await loaded({ ...FULL, matches }), await history([]));
		await expect.poll(() => marks().elements().length).toBe(6);
		const texts = [...section().element().querySelectorAll('figure svg text')].map(words);
		expect(texts.filter((text) => text?.includes('2026'))).toEqual(['8 Oct 2026']);
	});
});

describe('by keyboard', () => {
	it('walks every match from one tab stop, those at one spot too, with a tooltip', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		const all = marks().elements() as HTMLElement[];
		expect(all.filter((mark) => mark.tabIndex === 0)).toEqual([all[5]]);
		all[5].focus();
		await userEvent.keyboard('{Home}');
		const tip = () => words(section().getByTestId('chart-tooltip').element());
		await expect.poll(tip).toBe("3.40 other team's rating Won 1 Oct 2026");
		const walked = [document.activeElement];
		for (let i = 1; i < 6; i++) {
			await userEvent.keyboard('{ArrowRight}');
			walked.push(document.activeElement);
		}
		expect(walked).toEqual(all);
	});

	it('opens the match with focus, never the list', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		(marks().elements()[1] as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		expect(opened).toEqual(['/matches/M-2']);
		expect(spot().elements()).toHaveLength(0);
	});

	it('draws the ring of the mark with focus over its neighbors', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		(marks().elements()[1] as HTMLElement).focus();
		const rings = () => section().element().querySelectorAll('figure circle[r="9"]');
		await expect.poll(() => rings().length).toBe(1);
		const after = marks().elements()[5].compareDocumentPosition(rings()[0]);
		expect(after & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});

describe('by pointer', () => {
	const chart = () => section().getByRole('group', { name: 'Your Doubles matches by date' });
	/** A press on mark `index`, or `dx` and `dy` from it. */
	const press = (
		index: number,
		{ dx = 0, dy = 0, ...options }: Record<string, unknown> & { dx?: number; dy?: number } = {}
	) => {
		const { x, y } = placeOf(index);
		return userEvent.click(chart(), { position: { x: x + dx, y: y + dy }, ...options });
	};

	it('opens a match that stands alone at once', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		await press(0, { dx: 5, dy: 5 });
		expect(opened).toEqual(['/matches/M-1']);
		expect(spot().elements()).toHaveLength(0);
	});

	it('picks the nearest of two matches on one day by height', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		await press(3, { dy: 10 });
		expect(opened).toEqual(['/matches/M-4']);
	});

	it('lists the matches where marks overlap, each a link at least 44px high', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		await press(1);
		await expect.poll(() => spotLinks().elements().length).toBe(2);
		expect(opened).toEqual([]);
		expect(words(section().getByRole('status').element())).toBe('2 matches at this spot');
		const links = spotLinks().elements();
		expect(links.map((link) => [link.getAttribute('href'), words(link)])).toEqual([
			['/matches/M-3', '10 Oct 2026: Won, other team rated 3.21'],
			['/matches/M-2', '10 Oct 2026: Lost, other team rated 3.20']
		]);
		const figure = section().element().querySelector('figure')!.getBoundingClientRect();
		for (const link of links) {
			const box = link.getBoundingClientRect();
			expect(box.height).toBeGreaterThanOrEqual(44);
			expect(box.top).toBeGreaterThanOrEqual(figure.bottom);
		}
		await spotLinks().first().click();
		expect(opened).toEqual(['/matches/M-3']);
	});

	it('tells a screen reader of the list at another spot with as many matches', async () => {
		const matches = FULL.matches.map((match) =>
			match.code === 'M-5' ? { ...match, playedOn: '2026-10-30', opponentRating: 3.65 } : match
		);
		await show(await loaded({ ...FULL, matches }));
		await expect.poll(() => marks().elements().length).toBe(6);
		await press(1);
		await expect.poll(() => spotLinks().elements().length).toBe(2);
		const status = section().getByRole('status').element();
		// A screen reader reads out what is new in the status region, so the same text has to be new.
		const added: (string | undefined)[] = [];
		const observer = new MutationObserver((changes) => {
			for (const node of changes.flatMap((one) => [...one.addedNodes])) {
				if (node instanceof Element) added.push(words(node));
			}
		});
		observer.observe(status, { childList: true, subtree: true });
		await press(5);
		await expect
			.poll(() => spotLinks().first().element().getAttribute('href'))
			.toBe('/matches/M-6');
		observer.disconnect();
		expect(added).toEqual(['2 matches at this spot']);
		expect(words(status)).toBe('2 matches at this spot');
	});

	it.each(['touch', 'pen'])(
		'lists them for a %s too, which leaves as it lifts',
		async (pointerType) => {
			await show(await loaded(FULL));
			await expect.poll(() => marks().elements().length).toBe(6);
			const { x, y, left, top } = placeOf(1);
			const at = { clientX: left + x, clientY: top + y, bubbles: true, pointerId: 7, pointerType };
			for (const type of ['pointerdown', 'pointerup', 'pointerleave']) {
				chart().element().dispatchEvent(new PointerEvent(type, at));
			}
			const link = section().getByTestId('map-pointer-link');
			await expect.element(link).toBeInTheDocument();
			link
				.element()
				.dispatchEvent(new PointerEvent('click', { ...at, cancelable: true, composed: true }));
			await expect.poll(() => spotLinks().elements().length).toBe(2);
			expect(opened).toEqual([]);
		}
	);

	it('leaves a click with a key held to the browser, where marks overlap too', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		// On a Mac, a click with Control held is a right click: a contextmenu event and no click.
		for (const modifier of ['Control', 'Shift', 'Meta', 'Alt'] as const) {
			await press(1, { modifiers: [modifier] });
		}
		expect(opened).toHaveLength(4);
		expect(spot().elements()).toHaveLength(0);
	});

	it('clears the list for other matches, and when a format is picked', async () => {
		const view = await loaded(FULL, { ...FULL, format: 'singles' });
		await show(view);
		await expect.poll(() => marks().elements().length).toBe(6);
		await press(1);
		await expect.poll(() => spotLinks().elements().length).toBe(2);
		await view.load(PLAYER, 'singles');
		await expect.poll(() => section().element().textContent).toContain('6 Singles matches');
		expect(spot().elements()).toHaveLength(0);
		await view.load(PLAYER, 'doubles');
		await expect.poll(() => section().element().textContent).toContain('6 Doubles matches');
		expect(spot().elements()).toHaveLength(0);
	});

	it('puts a real link to the nearest match over the plot, hidden from a screen reader', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => marks().elements().length).toBe(6);
		const link = section().getByTestId('map-pointer-link');
		expect(link.elements()).toHaveLength(0);
		const { x, y } = placeOf(0);
		await userEvent.hover(chart(), { position: { x: x + 3, y: y + 3 } });
		await expect.element(link).toHaveAttribute('href', '/matches/M-1');
		await expect.element(link).toHaveAttribute('aria-hidden', 'true');
		await expect.element(link).toHaveAttribute('tabindex', '-1');
	});
});

describe('with too few matches', () => {
	it('says what is missing, with no chart, table or label', async () => {
		await show(await loaded(SPARSE));
		await expect.element(section()).toBeVisible();
		expect(said()).toEqual([
			'You have 3 Doubles matches with ratings.',
			'Your map shows here after 2 more.'
		]);
		expect(section().element().querySelectorAll('figure, table')).toHaveLength(0);
		expect(label().elements()).toHaveLength(0);
	});

	const why =
		"Their ratings may not be worked out yet, they may not have been rated, or a player's account may be inactive.";

	it('says how many are left out, with a few matches and with none', async () => {
		await show(await loaded({ ...SPARSE, matchesLeftOut: 4 }));
		await expect.element(section()).toBeVisible();
		expect(said()[2]).toBe(`4 more matches that count aren't on the map. ${why}`);
		await cleanup();

		await show(await loaded({ ...EMPTY, matchesLeftOut: 4 }));
		await expect.element(section()).toBeVisible();
		expect(said()).toEqual([
			'You have no Doubles matches with ratings yet.',
			'Your map shows here after 5.',
			`4 matches that count aren't on the map. ${why}`
		]);
		expect(section().element().querySelectorAll('figure, table')).toHaveLength(0);
		expect(label().elements()).toHaveLength(0);
	});

	it('says only what there is with none at all', async () => {
		await show(await loaded(EMPTY));
		await expect.element(section()).toBeVisible();
		expect(said()).toEqual([
			'You have no Doubles matches with ratings yet.',
			'Your map shows here after 5.'
		]);
	});
});

it('has no label when the backend says it is no demonstration', async () => {
	await show(await loaded({ ...FULL, demonstration: false }));
	await expect.poll(() => marks().elements().length).toBe(6);
	expect(label().elements()).toHaveLength(0);
});

describe('while there is no answer', () => {
	it('is not there before it loads, or on a 404', async () => {
		await show(new MatchMapView(async () => FULL));
		expect(section().elements()).toHaveLength(0);
		await cleanup();
		await show(await loaded(null));
		expect(section().elements()).toHaveLength(0);
	});

	it('shows a loading line, with no label', async () => {
		const view = new MatchMapView(() => new Promise(() => {}));
		void view.load(PLAYER, 'doubles');
		await show(view);
		await expect
			.element(section().getByRole('status'))
			.toMatchTextContent('Loading your match map…');
		expect(label().elements()).toHaveLength(0);
	});

	it.each([
		['server', "Your match map didn't load."],
		['network', 'Your match map needs a connection.']
	] as const)('says why it failed: %s', async (kind, text) => {
		await show(await loaded(failure(kind)));
		await expect.element(section()).toMatchTextContent(text);
		expect(label().elements()).toHaveLength(0);
	});

	it('loads on Try again, and moves focus to the section', async () => {
		await show(await loaded(failure('server'), FULL));
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => marks().elements().length).toBe(6);
		expect(document.activeElement).toBe(section().element());
	});
});

describe('on a 320px phone', () => {
	const MANY = matchesOf(
		...Array.from({ length: 200 }, (_, index) => ({
			playedOn: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
			opponentRating: 3 + ((index * 37) % 100) / 80,
			result: (['win', 'loss', 'neither'] as const)[index % 3]
		}))
	);

	it('keeps 200 marks inside the chart', async () => {
		await show(await loaded({ ...FULL, matches: MANY }), undefined, 280);
		await expect.poll(() => marks().elements().length).toBe(200);
		const frame = section().element().querySelector('figure svg')!.getBoundingClientRect();
		for (const index of [0, 99, 199]) {
			const { x } = placeOf(index);
			expect(x).toBeGreaterThanOrEqual(10);
			expect(x).toBeLessThanOrEqual(frame.width - 10);
		}
	});

	it('draws the marks smaller when they crowd, so the line shows between them', async () => {
		const drawn = () =>
			marks().elements()[0].querySelector('circle:not([r="12"])')!.getAttribute('r');
		await show(await loaded({ ...FULL, matches: MANY }), undefined, 280);
		await expect.poll(() => marks().elements().length).toBe(200);
		await expect.poll(drawn).toBe('3');
		await cleanup();
		await show(await loaded(FULL), undefined, 280);
		await expect.poll(() => marks().elements().length).toBe(6);
		await expect.poll(drawn).toBe('4');
	});

	it('holds the axis, the tooltips and the list at 200% text', async () => {
		document.documentElement.style.fontSize = '200%';
		await show(await loaded(FULL), undefined, 280);
		await expect.poll(() => marks().elements().length).toBe(6);
		const figure = section().element().querySelector('figure')!;
		// Read each time: focus on a mark can scroll the page.
		const box = () => figure.querySelector('svg')!.getBoundingClientRect();
		const frame = box();
		for (const text of figure.querySelectorAll('svg text')) {
			const { left, right } = text.getBoundingClientRect();
			expect(left, words(text)).toBeGreaterThanOrEqual(frame.left);
			expect(right, words(text)).toBeLessThanOrEqual(frame.right + 1);
		}
		const [from, to] = [...figure.querySelectorAll('svg text')]
			.slice(-2)
			.map((text) => text.getBoundingClientRect());
		expect(from.right <= to.left || from.bottom <= to.top + 1, 'the dates overlap').toBe(true);
		const all = marks().elements() as HTMLElement[];
		for (const [index, mark] of all.entries()) {
			mark.focus();
			await expect.poll(() => figure.querySelector('[data-testid="chart-tooltip"]')).not.toBeNull();
			const tip = figure.querySelector('[data-testid="chart-tooltip"]')!.getBoundingClientRect();
			const { top, bottom } = box();
			const y = top + placeOf(index).y;
			expect(tip.right).toBeLessThanOrEqual(frame.right + 1);
			expect(tip.bottom).toBeLessThanOrEqual(bottom + 1);
			expect(
				tip.bottom <= y - 10 || tip.top >= y + 10,
				`covered: ${index} at ${y - top} by ${tip.top - top} to ${tip.bottom - top}`
			).toBe(true);
		}
		const { x, y } = placeOf(1);
		await userEvent.click(figure.querySelector('svg')!, { position: { x, y } });
		await expect.poll(() => spotLinks().elements().length).toBe(2);
		for (const link of spotLinks().elements()) {
			expect(link.scrollWidth).toBeLessThanOrEqual(280);
			expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(280);
		}
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
	});
});
