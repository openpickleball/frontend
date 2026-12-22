import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// A chart's tooltip takes its own width and stays inside the chart, with the page's text at 200%
// too (frontend#788). Made-up matches and changes, on both charts that have linked marks.

const PLAYER = 'P-AAAA-AAAA';
const POINTS: [number, number][] = [
	[33, 29],
	[21, 17],
	[23, 18],
	[28, 27],
	[22, 10],
	[22, 16],
	[26, 27],
	[21, 19],
	[13, 15]
];

/** Points won, nine matches. */
async function pointsWon() {
	const none = { minimum: 5, needed: 5, won: 0, lost: 0, share: null };
	const view = new InsightsSummaryView(async () => ({
		format: 'doubles',
		matches: POINTS.map(([pointsWon, pointsLost], index) => ({
			code: `M-${index + 1}`,
			playedOn: `2026-10-${10 + index}`,
			result: pointsWon > pointsLost ? 'win' : 'loss',
			pointsWon,
			pointsLost
		})),
		closeGames: { ...none, state: 'empty' },
		points: { ...none, state: 'ready', needed: 0, won: 209, lost: 178, share: 209 / 387 },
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
	await view.load(PLAYER, 'doubles');
	await render(HowYouPlay, { view });
	return chart('points-won', 'points-dot', POINTS.length);
}

/** Rating history, with points at both ends and on each side of the middle. */
async function ratingHistory() {
	const days = [10, 13, 17, 19, 23, 28];
	const items = days.toReversed().map((day): RatingChange => ({
		format: 'doubles',
		kind: 'live_update',
		value: 3 + day / 100,
		reliability: 72,
		established: true,
		reliabilityLevel: 'building',
		demonstration: true,
		recordedAt: `2026-11-${day}T12:00:00Z`,
		match: `M-${day}`,
		delta: 0.03
	}));
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(PLAYER);
	await render(RatingHistoryChart, { series, linkMatches: true });
	return chart('rating-chart', 'chart-point', days.length);
}

/** The chart's figure and its linked marks, once they are all drawn. */
async function chart(figure: string, mark: string, count: number) {
	const marks = page.getByTestId(figure).getByTestId(mark);
	await expect.poll(() => marks.elements().length).toBe(count);
	return { figure: page.getByTestId(figure).element(), marks: marks.elements() as HTMLElement[] };
}

/** Just after the next frame is painted, so a place that is only right later fails. */
const painted = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/** The tooltip's box and its mark's x for each mark, from the figure's top left corner. */
async function places({ figure, marks }: Awaited<ReturnType<typeof chart>>) {
	const found = [];
	for (const mark of marks) {
		mark.focus();
		await painted();
		const from = figure.getBoundingClientRect();
		const tip = figure.querySelector('[data-testid="chart-tooltip"]')!.getBoundingClientRect();
		const dot = mark.querySelector('circle[r="4"]')!.getBoundingClientRect();
		found.push({
			left: tip.left - from.left,
			right: tip.right - from.left,
			top: tip.top - from.top,
			bottom: tip.bottom - from.top,
			x: dot.left + dot.width / 2 - from.left,
			width: from.width,
			height: from.height
		});
	}
	return found;
}

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

// The page column on a 320px and a 390px phone.
describe.each([280, 350])('in a %ipx column with text at twice its size', (column) => {
	beforeEach(() => {
		document.documentElement.style.fontSize = '200%';
		document.body.style.width = `${column}px`;
	});

	// A pixel for how the browser rounds a box.
	it('keeps the Points won tooltip inside its chart on every side, for each match', async () => {
		const all = await places(await pointsWon());
		const out = all.filter(
			(tip) =>
				tip.left < -1 || tip.top < -1 || tip.right > tip.width + 1 || tip.bottom > tip.height + 1
		);
		expect(out).toEqual([]);
	});

	it('keeps the Rating history tooltip inside its chart sideways, for each change', async () => {
		const all = await places(await ratingHistory());
		expect(all.filter((tip) => tip.left < -1 || tip.right > tip.width + 1)).toEqual([]);
	});
});

describe('in a wide column with text at its usual size', () => {
	it.each([
		['Points won', pointsWon],
		['Rating history', ratingHistory]
	])('puts the %s tooltip 16px beside its mark, on the side with more room', async (_, draw) => {
		document.body.style.width = '672px';
		const all = await places(await draw());
		for (const tip of all) {
			const gap = tip.x <= tip.width / 2 ? tip.left - tip.x : tip.x - tip.right;
			expect(Math.abs(gap - 16), JSON.stringify(tip)).toBeLessThan(1);
			expect(Math.abs(tip.top)).toBeLessThan(1);
		}
	});
});
