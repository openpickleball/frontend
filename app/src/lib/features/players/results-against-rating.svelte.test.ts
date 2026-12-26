import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { EMPTY, FULL, SPARSE, matchesWith } from './performance-testing.js';
import { PerformanceView } from './performance-view.svelte.js';
import ResultsAgainstRating from './results-against-rating.svelte';
import type { Performance } from './types.js';

// "Results against your rating" on your own Insights page (frontend#798). Made-up matches.

const PLAYER = 'P-AAAA-AAAA';

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (Performance | Error | null)[]): Promise<PerformanceView> {
	const view = new PerformanceView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, 'doubles');
	return view;
}

const section = () =>
	page.getByRole('region', { name: 'Results against your rating', exact: true });
const dots = () => section().getByTestId('results-dot');
const label = () => section().getByRole('button', { name: /what this means/ });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const said = () => [...section().element().querySelectorAll('p')].map(words);
const table = () => section().element().querySelector('table');
const tableRows = () =>
	[...(table()?.querySelectorAll('tr') ?? [])].map((row) => [...row.children].map(words));

async function show(view: PerformanceView, width = 672) {
	document.body.style.width = `${width}px`;
	await render(ResultsAgainstRating, { view });
}

const SUMMARY =
	'On average, your team won 3.2 more points in every 100 than the ratings predicted, over 6 Doubles matches in the last year.';
const NOTE =
	'Each dot is one match. Above the line, your team won more of the points than the ratings predicted. Below it, fewer. These values can change when ratings are recalculated.';

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('with an average', () => {
	it('shows it as sent, then the chart, the note and the table', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		expect(said()).toEqual([SUMMARY, NOTE]);
		await expect.element(label()).toBeVisible();
		expect(label().elements()).toHaveLength(1);
		expect(section().getByRole('table').elements()).toHaveLength(0);

		await section().getByText('See the numbers').click();
		await expect
			.element(
				section().getByRole('table', {
					name: 'Your Doubles results against what the ratings predicted, newest first'
				})
			)
			.toBeVisible();
		expect(tableRows()).toEqual([
			['Date', 'Predicted', 'Actual', 'Difference'],
			['6 Oct 2026', '52.3%', '58.1%', '+2.2'],
			['5 Oct 2026', '52.3%', '58.1%', '−8.4'],
			['4 Oct 2026', '52.3%', '58.1%', '0.0'],
			['3 Oct 2026', '52.3%', '58.1%', '+12.0'],
			['2 Oct 2026', '52.3%', '58.1%', '−3.1'],
			['1 Oct 2026', '52.3%', '58.1%', '+5.8']
		]);
	});

	it('draws a linked dot per match, above or below a line at 0', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const drawn = dots().elements();
		expect(drawn.map((dot) => dot.getAttribute('href'))).toEqual(
			FULL.matches.map((match) => `/matches/${match.code}`)
		);
		const middle = (element: Element) => {
			const box = element.getBoundingClientRect();
			return box.y + box.height / 2;
		};
		const zero = middle(section().getByTestId('results-zero').element());
		const above = drawn.map((dot) => {
			const offset = zero - middle(dot);
			return Math.abs(offset) < 1 ? 0 : Math.sign(offset);
		});
		expect(above).toEqual([1, -1, 1, 0, -1, 1]);
		const labels = [...section().element().querySelectorAll('figure svg text')].map(words);
		expect(labels).toEqual(['−10', '0', '+10', '+20', 'Oldest', 'Newest']);
	});

	it('uses one tone for every dot, never green or red', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const fills = [...section().element().querySelectorAll('figure circle[r="4"]')].map((dot) =>
			dot.getAttribute('class')
		);
		expect(new Set(fills).size).toBe(1);
		expect(
			section().element().querySelectorAll('[class*="success"], [class*="danger"]')
		).toHaveLength(0);
	});

	it('is one tab stop, moved by the arrow keys, Home and End, with a tooltip', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const all = dots().elements() as HTMLElement[];
		expect(all.filter((dot) => dot.tabIndex === 0)).toEqual([all[5]]);
		all[5].focus();
		const focused = () => document.activeElement?.getAttribute('aria-label');
		await userEvent.keyboard('{ArrowLeft}');
		expect(focused()).toBe(
			'5 Oct 2026: 8.4 fewer points in every 100 than predicted, 58.1% actual, 52.3% predicted'
		);
		await userEvent.keyboard('{Home}');
		expect(focused()).toMatch(/^1 Oct 2026/);
		const tip = () => words(section().getByTestId('chart-tooltip').element());
		await expect.poll(tip).toBe('+5.8 in every 100 1 Oct 2026');
		await userEvent.keyboard('{End}');
		expect(focused()).toMatch(/^6 Oct 2026/);
	});

	it('puts a real link to the pointed match over the plot, hidden from a screen reader', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const link = section().getByTestId('results-pointer-link');
		expect(link.elements()).toHaveLength(0);
		const at = dots().elements()[1].getBoundingClientRect();
		section()
			.element()
			.querySelector('figure svg')!
			.dispatchEvent(
				new PointerEvent('pointermove', {
					bubbles: true,
					pointerType: 'mouse',
					clientX: at.x + at.width / 2 + 3,
					clientY: at.y + 20
				})
			);
		await expect.element(link).toHaveAttribute('href', '/matches/M-2');
		await expect.element(link).toHaveAttribute('aria-hidden', 'true');
		await expect.element(link).toHaveAttribute('tabindex', '-1');
	});

	it('says what it draws to a screen reader', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => dots().elements().length).toBe(6);
		const figure = section().element().querySelector('figure')!;
		expect(words(figure.querySelector('figcaption')!)).toBe(
			'6 Doubles matches against what the ratings predicted, oldest first.'
		);
		expect(figure.querySelector('svg')?.getAttribute('aria-label')).toBe('Your Doubles matches');
	});

	it('draws and lists the latest 30, inside a 320px phone, and says so', async () => {
		const matches = matchesWith(...Array.from({ length: 48 }, (_, index) => (index % 9) / 50));
		await show(await loaded({ ...FULL, matches, matchesCompared: 48, matchesLeftOut: 2 }), 280);
		await expect.poll(() => dots().elements().length).toBe(30);
		expect(tableRows()).toHaveLength(31);
		expect(said()[1]).toBe(
			`The chart shows your latest 30 matches. The average covers all 48. ${NOTE} 2 more matches that count aren't compared.`
		);
		const frame = section().element().querySelector('figure svg')!.getBoundingClientRect();
		for (const dot of section().element().querySelectorAll('figure circle[r="4"]')) {
			const box = dot.getBoundingClientRect();
			expect(box.left).toBeGreaterThanOrEqual(frame.left);
			expect(box.right).toBeLessThanOrEqual(frame.right);
		}
	});
});

describe('with too little for an average', () => {
	it('draws what there is with its table and label, and says what is missing', async () => {
		await show(await loaded(SPARSE));
		await expect.poll(() => dots().elements().length).toBe(3);
		expect(said()).toEqual([
			"We've compared 3 of your Doubles matches from the last year.",
			'Your average shows here after 2 more.',
			NOTE
		]);
		expect(tableRows()).toHaveLength(4);
		expect(label().elements()).toHaveLength(1);
	});

	it('draws one match in the middle, with no Oldest and Newest', async () => {
		const one = { ...SPARSE, matches: matchesWith(0.058), matchesCompared: 1, needed: 4 };
		await show(await loaded(one));
		await expect.poll(() => dots().elements().length).toBe(1);
		expect(said()[0]).toBe("We've compared 1 of your Doubles matches from the last year.");
		expect(section().element().textContent).not.toContain('Newest');
	});

	it.each([
		['no match', 0, 'You have no Doubles matches that count in the last year.'],
		[
			'no match to compare',
			3,
			'None of your Doubles matches from the last year can be compared with a prediction right now.'
		]
	])('with %s has words only: no chart, table or label', async (_, matchesLeftOut, text) => {
		await show(await loaded({ ...EMPTY, matchesLeftOut }));
		await expect.element(section()).toBeVisible();
		expect(said()).toEqual([text, 'Your average shows here after 5 matches we can compare.']);
		expect(section().element().querySelectorAll('figure, table')).toHaveLength(0);
		expect(label().elements()).toHaveLength(0);
	});
});

it('has no label when the backend says it is no demonstration', async () => {
	await show(await loaded({ ...FULL, demonstration: false }));
	await expect.poll(() => dots().elements().length).toBe(6);
	expect(label().elements()).toHaveLength(0);
});

describe('while there is no answer', () => {
	it('is not there before it loads, or on a 404', async () => {
		await show(new PerformanceView(async () => FULL));
		expect(section().elements()).toHaveLength(0);
		await cleanup();
		await show(await loaded(null));
		expect(section().elements()).toHaveLength(0);
	});

	it('shows a loading line, with no label', async () => {
		const view = new PerformanceView(() => new Promise(() => {}));
		void view.load(PLAYER, 'doubles');
		await show(view);
		await expect
			.element(section().getByRole('status'))
			.toMatchTextContent('Loading your results against your rating…');
		expect(label().elements()).toHaveLength(0);
	});

	it.each([
		['server', "Your results against your rating didn't load."],
		['network', 'Your results against your rating need a connection.']
	] as const)('says why it failed: %s', async (kind, text) => {
		await show(await loaded(failure(kind)));
		await expect.element(section()).toMatchTextContent(text);
		expect(label().elements()).toHaveLength(0);
	});

	it('loads on Try again, and moves focus to the section', async () => {
		await show(await loaded(failure('server'), FULL));
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => dots().elements().length).toBe(6);
		expect(document.activeElement).toBe(section().element());
	});

	it('moves focus to the page title when Try again gets a 404', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		document.body.prepend(title);
		await show(await loaded(failure('server'), null));
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => section().elements().length).toBe(0);
		await expect.poll(() => document.activeElement).toBe(title);
		title.remove();
	});
});

it('holds the axis labels and every tooltip at 200% text on a 320px phone, clear of its dot', async () => {
	document.documentElement.style.fontSize = '200%';
	await show(
		await loaded({ ...FULL, matches: matchesWith(1, -1, 0.305, -0.284, 0.0001, 0.5) }),
		280
	);
	await expect.poll(() => dots().elements().length).toBe(6);
	const figure = section().element().querySelector('figure')!;
	const frame = figure.querySelector('svg')!.getBoundingClientRect();
	for (const text of figure.querySelectorAll('svg text')) {
		expect(text.getBoundingClientRect().left, words(text)).toBeGreaterThanOrEqual(frame.left);
	}
	for (const dot of dots().elements() as HTMLElement[]) {
		dot.focus();
		await expect.poll(() => figure.querySelector('[data-testid="chart-tooltip"]')).not.toBeNull();
		const tip = figure.querySelector('[data-testid="chart-tooltip"]')!.getBoundingClientRect();
		expect(tip.bottom, dot.getAttribute('aria-label')!).toBeLessThanOrEqual(frame.bottom);
		expect(tip.right).toBeLessThanOrEqual(frame.right + 1);
		// The ring is 10px around the dot. The widest first line, "+100.0 in every 100", wraps.
		const circle = dot.querySelector('circle[r="4"]')!;
		const y = frame.top + Number(circle.getAttribute('cy'));
		expect(
			tip.bottom <= y - 10 || tip.top >= y + 10,
			`covered: ${dot.getAttribute('aria-label')}`
		).toBe(true);
	}
});
