import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';

// The Points won chart grows with the text, so its tooltip fits in it (frontend#788). Made-up
// matches of five long games, where both sides won 100 points or more: the longest first line,
// which wraps at 200% text on a 320px phone.

const POINTS: [number, number][] = [
	[105, 100],
	[100, 104],
	[108, 101],
	[102, 107],
	[110, 103],
	[101, 106]
];

/** The chart's figure and its dots, once they are all drawn. */
async function draw() {
	const none = { minimum: 5, needed: 5, won: 0, lost: 0, share: null };
	const view = new InsightsSummaryView(async () => ({
		format: 'doubles',
		matches: POINTS.map(([pointsWon, pointsLost], index) => ({
			code: `M-${index + 1}`,
			playedOn: `2026-09-${20 + index}`,
			result: pointsWon > pointsLost ? 'win' : 'loss',
			pointsWon,
			pointsLost
		})),
		closeGames: { ...none, state: 'empty' },
		points: { ...none, state: 'ready', needed: 0, won: 626, lost: 621, share: 626 / 1247 },
		streaks: {
			state: 'ready',
			minimum: 3,
			needed: 0,
			currentResult: 'loss',
			currentLength: 1,
			bestWin: 3
		},
		variety: { state: 'ready', minimum: 3, needed: 0, partners: 3, opponents: 5 }
	}));
	await view.load('P-AAAA-AAAA', 'doubles');
	await render(HowYouPlay, { view });
	const figure = page.getByTestId('points-won');
	const dots = figure.getByTestId('points-dot');
	await expect.poll(() => dots.elements().length).toBe(POINTS.length);
	return { figure: figure.element(), dots: dots.elements() as HTMLElement[] };
}

beforeEach(() => {
	document.body.style.margin = '0';
	// The page column on a 320px phone.
	document.body.style.width = '280px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

it('holds the tooltip of every match at 200% text, with 100 points or more on each side', async () => {
	document.documentElement.style.fontSize = '200%';
	const { figure, dots } = await draw();
	const over: number[] = [];
	for (const dot of dots) {
		dot.focus();
		await expect.poll(() => figure.querySelector('[data-testid="chart-tooltip"]')).not.toBeNull();
		const tip = figure.querySelector('[data-testid="chart-tooltip"]')!.getBoundingClientRect();
		over.push(Math.round(tip.bottom - figure.querySelector('svg')!.getBoundingClientRect().bottom));
	}
	expect(
		over.filter((pixels) => pixels > 0),
		`past the bottom, in px: ${over}`
	).toEqual([]);
});

it('stays 192px tall at a normal text size', async () => {
	const { figure } = await draw();
	expect(figure.querySelector('svg')!.getBoundingClientRect().height).toBe(192);
});
