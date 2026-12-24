import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import type { Comebacks, InsightsSummary, WonAndLost } from './types.js';

// Comebacks and Deciding games in "How you play" (frontend#918). Made-up matches and codes.

const PLAYER = 'P-AAAA-AAAA';

const comebacks = (more: Partial<Comebacks> = {}): Comebacks => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 4,
	matchesCount: 5,
	share: 0.8,
	...more
});

const part = (more: Partial<WonAndLost> = {}): WonAndLost => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 3,
	lost: 2,
	share: 0.6,
	...more
});

const summary = (more: Partial<InsightsSummary> = {}): InsightsSummary => ({
	format: 'doubles',
	matches: [1, 2, 3, 4, 5].map((day) => ({
		code: `M-${day}`,
		playedOn: `2026-10-0${day}`,
		result: 'win',
		pointsWon: 31,
		pointsLost: 27
	})),
	closeGames: part({ won: 9, lost: 5, share: 9 / 14 }),
	comebacks: comebacks(),
	decidingGames: part(),
	points: part({ won: 155, lost: 135, share: 155 / 290 }),
	streaks: {
		state: 'ready',
		minimum: 3,
		needed: 0,
		currentResult: 'win',
		currentLength: 5,
		bestWin: 5
	},
	variety: { state: 'ready', minimum: 3, needed: 0, partners: 3, opponents: 5 },
	...more
});

const group = (name: string) => page.getByRole('group', { name, exact: true });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const said = (name: string) => [...group(name).element().querySelectorAll('p')].map(words);
const titles = () =>
	page
		.getByRole('heading', { level: 3 })
		.elements()
		.map((title) => words(title));
const rows = (table: Element) =>
	[...table.querySelectorAll('tr')].map((row) => [...row.children].map(words));
const bars = (name: string) => [...group(name).element().querySelectorAll('svg rect')];
const labels = (name: string) => [...group(name).element().querySelectorAll('svg text')].map(words);

async function show(answer: InsightsSummary, width = 672) {
	document.body.style.width = `${width}px`;
	const view = new InsightsSummaryView(async () => answer);
	await view.load(PLAYER, answer.format);
	await render(HowYouPlay, { view });
	await expect.element(group('Close games')).toBeVisible();
}

const COMEBACK_NOTE =
	"A comeback is a best of 3 or best of 5 match you won after losing game 1. Best of 1 matches don't count here.";
const DECIDING_NOTE =
	"A deciding game is game 3 in a best of 3, or game 5 in a best of 5, when the games were level before it. Best of 1 matches don't have one.";
const REST = ['Points won', 'Streaks', 'Variety of play'];

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('Comebacks and Deciding games, with enough of each', () => {
	it('come right after Close games', async () => {
		await show(summary());
		expect(titles()).toEqual(['Close games', 'Comebacks', 'Deciding games', ...REST]);
	});

	it('show the comebacks out of every match with game 1 lost, and call none lost', async () => {
		await show(summary());
		await expect.poll(() => bars('Comebacks').length).toBe(2);
		expect(said('Comebacks')).toEqual([
			'You won 4 of 5 matches where you lost game 1 (80.0%).',
			COMEBACK_NOTE
		]);
		expect(labels('Comebacks')).toEqual(['Won 4', '5 in all']);
		const [won, rest] = bars('Comebacks').map((bar) => bar.getBoundingClientRect().width);
		expect(won / (won + rest)).toBeCloseTo(0.8, 1);
		await group('Comebacks').getByText('See the numbers').click();
		const table = page.getByRole('table', { name: 'Doubles matches where you lost game 1' });
		await expect.element(table).toBeVisible();
		expect(rows(table.element())).toEqual([
			['Result', 'Matches'],
			['Won', '4'],
			['In all', '5']
		]);
		expect(words(group('Comebacks').element())).not.toMatch(/\bLost\b/);
	});

	it('show the deciding games won and lost', async () => {
		await show(summary());
		await expect.poll(() => bars('Deciding games').length).toBe(2);
		expect(said('Deciding games')).toEqual([
			'You won 3 of 5 deciding games (60.0%).',
			DECIDING_NOTE
		]);
		expect(labels('Deciding games')).toEqual(['Won 3', 'Lost 2']);
		await group('Deciding games').getByText('See the numbers').click();
		const table = page.getByRole('table', { name: 'Deciding games in your Doubles matches' });
		await expect.element(table).toBeVisible();
		expect(rows(table.element())).toEqual([
			['Result', 'Games'],
			['Won', '3'],
			['Lost', '2']
		]);
	});

	it('have no Demonstration label, since neither is a rating', async () => {
		await show(summary());
		expect(page.getByRole('button').elements()).toHaveLength(0);
	});

	it('fit a 320px phone at 200% text, with three-digit counts', async () => {
		document.documentElement.style.fontSize = '200%';
		await show(
			summary({
				comebacks: comebacks({ won: 123, matchesCount: 456, share: 123 / 456 }),
				decidingGames: part({ won: 123, lost: 333, share: 123 / 456 })
			}),
			288
		);
		for (const name of ['Comebacks', 'Deciding games']) {
			await expect.poll(() => bars(name).length).toBe(2);
			const [first, last] = [...group(name).element().querySelectorAll('svg text')].map((text) =>
				text.getBoundingClientRect()
			);
			expect(first.left).toBeGreaterThanOrEqual(-1);
			expect(first.right).toBeLessThan(last.left);
			expect(last.right).toBeLessThanOrEqual(289);
			expect(group(name).element().scrollWidth).toBeLessThanOrEqual(288);
		}
	});
});

describe('Comebacks and Deciding games, with too little', () => {
	it('say what there is and how many more it takes, with no chart', async () => {
		await show(
			summary({
				comebacks: comebacks({ state: 'sparse', needed: 2, won: 2, matchesCount: 3, share: null }),
				decidingGames: part({ state: 'sparse', needed: 2, won: 2, lost: 1, share: null })
			})
		);
		expect(said('Comebacks')).toEqual([
			'You have won 2 of 3 matches where you lost game 1.',
			'Your record shows here after 2 more.',
			COMEBACK_NOTE
		]);
		expect(said('Deciding games')).toEqual([
			'You have played 3 deciding games and won 2.',
			'Your record shows here after 2 more.',
			DECIDING_NOTE
		]);
		for (const name of ['Comebacks', 'Deciding games']) {
			expect(group(name).element().querySelector('figure, details')).toBeNull();
		}
	});

	it('say why there is nothing yet, as for a player with only best of 1 matches', async () => {
		await show(
			summary({
				format: 'singles',
				comebacks: comebacks({ state: 'empty', needed: 5, won: 0, matchesCount: 0, share: null }),
				decidingGames: part({ state: 'empty', needed: 5, won: 0, lost: 0, share: null })
			})
		);
		expect(said('Comebacks')).toEqual([
			'So far, you have no best of 3 or best of 5 Singles matches where you lost game 1.',
			'Your record shows here after 5 of them.',
			COMEBACK_NOTE
		]);
		expect(said('Deciding games')).toEqual([
			'You have no deciding Singles games yet.',
			'Your record shows here after 5 deciding games.',
			DECIDING_NOTE
		]);
		for (const name of ['Comebacks', 'Deciding games']) {
			expect(group(name).element().querySelector('figure, details')).toBeNull();
		}
	});

	it('follow the state the backend sent, not a count', async () => {
		await show(
			summary({
				comebacks: comebacks({ state: 'sparse' }),
				decidingGames: part({ state: 'sparse' })
			})
		);
		expect(said('Comebacks')[0]).toBe('You have won 4 of 5 matches where you lost game 1.');
		expect(said('Deciding games')[0]).toBe('You have played 5 deciding games and won 3.');
	});
});

describe('Comebacks and Deciding games, from a backend that does not send them', () => {
	it.each([
		['both', { comebacks: undefined, decidingGames: undefined }, []],
		['comebacks', { comebacks: undefined }, ['Deciding games']],
		['deciding games', { decidingGames: undefined }, ['Comebacks']]
	])('leave out only the group of what is missing: %s', async (_, missing, left) => {
		await show(summary(missing));
		expect(titles()).toEqual(['Close games', ...left, ...REST]);
		expect(page.getByRole('alert').elements()).toHaveLength(0);
	});
});

describe('Comebacks and Deciding games, while the section loads or after it fails', () => {
	it('show no group while it loads, and both once it has', async () => {
		let answer!: (summary: InsightsSummary) => void;
		const view = new InsightsSummaryView(() => new Promise((resolve) => (answer = resolve)));
		await render(HowYouPlay, { view });
		const loading = view.load(PLAYER, 'doubles');
		await expect.element(page.getByRole('status')).toBeInTheDocument();
		expect(titles()).toEqual([]);
		answer(summary());
		await loading;
		await expect.element(group('Comebacks')).toBeVisible();
		await expect.element(group('Deciding games')).toBeVisible();
	});

	it('show no group after a failure, and both after Try again', async () => {
		let failed = false;
		const view = new InsightsSummaryView(async () => {
			if (failed) return summary();
			failed = true;
			throw new AppError({
				kind: 'server',
				status: 500,
				code: 'server',
				message: 'Failed.',
				fields: {}
			});
		});
		await view.load(PLAYER, 'doubles');
		await render(HowYouPlay, { view });
		await expect.element(page.getByText("How you play didn't load.")).toBeVisible();
		expect(titles()).toEqual([]);
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(group('Comebacks')).toBeVisible();
		await expect.element(group('Deciding games')).toBeVisible();
	});
});
