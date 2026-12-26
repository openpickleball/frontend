import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { EMPTY, FULL, SPARSE, matchesOf } from './highlights-testing.js';
import { HighlightsView } from './highlights-view.svelte.js';
import HighlightsSection from './highlights.svelte';
import type { Highlights } from './types.js';

// "Highlights" on your own Insights page (frontend#799). Made-up matches and players.

const PLAYER = 'P-AAAA-AAAA';

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (Highlights | Error | null)[]): Promise<HighlightsView> {
	const view = new HighlightsView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, 'doubles');
	return view;
}

const section = () => page.getByRole('region', { name: 'Highlights', exact: true });
const group = (name: string) => section().getByRole('group', { name, exact: true });
const list = (name: string) => section().getByRole('list', { name, exact: true });
const label = () => section().getByRole('button', { name: /what this means/ });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
/** Each paragraph outside a link, in order. */
const said = (scope: Element) =>
	[...scope.querySelectorAll('p')].filter((p) => !p.closest('a')).map(words);
const rows = (name: string) =>
	(name === 'Best wins' ? group(name) : list(name)).getByRole('link').elements();
const links = (name: string) =>
	rows(name).map((row) => [
		row.getAttribute('href'),
		...[...row.querySelectorAll('span, p')].slice(0, 2).map(words)
	]);

async function show(view: HighlightsView, width = 672) {
	document.body.style.width = `${width}px`;
	await render(HighlightsSection, { view });
}

const UPSETS_NOTE =
	'An upset is a match won by a team with less than a 40% chance, going by the ratings just before it.';
const RATINGS_NOTE =
	"Ratings are from just before each match. In doubles, a team's rating is the average of its two players'.";
const NOTE = 'These values can change when ratings are recalculated.';
const NAMES = 'Oren Blackwood and Nell Reyes';

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('upsets', () => {
	it('lists the newest 3 each way, each a link to its match with the chance as sent', async () => {
		await show(await loaded(FULL));
		await expect.element(group('Upsets')).toBeVisible();
		expect(said(group('Upsets').element())).toEqual([
			'You won 12 upsets, and 2 went to the other team.',
			'Upsets you won',
			'Upsets for the other team',
			UPSETS_NOTE
		]);
		expect(links('Upsets you won')).toEqual([
			['/matches/M-W-1', NAMES, "9 Nov 2026 · Your team's chance was 31.4%"],
			['/matches/M-W-2', NAMES, "8 Nov 2026 · Your team's chance was 20.0%"],
			['/matches/M-W-3', NAMES, "7 Nov 2026 · Your team's chance was just under 40%"]
		]);
		expect(links('Upsets for the other team')).toEqual([
			['/matches/M-L-1', NAMES, "9 Nov 2026 · Your team's chance was 68.0%"],
			['/matches/M-L-2', NAMES, "8 Nov 2026 · Your team's chance was just over 60%"]
		]);
	});

	it('gives both lists one look, with no color, icon or sign, and never says lost', async () => {
		await show(await loaded(FULL));
		await expect.element(group('Upsets')).toBeVisible();
		const look = (name: string) => {
			const row = rows(name)[0];
			return [row, ...row.querySelectorAll('*')].map(
				(element) => `${element.tagName} ${element.getAttribute('class')}`
			);
		};
		expect(look('Upsets you won')).toEqual(look('Upsets for the other team'));
		expect(group('Upsets').element().textContent).not.toMatch(/lost|lose|loss|beat|fail|should/i);
		expect(
			group('Upsets').element().querySelectorAll('[class*="success"], [class*="danger"]')
		).toHaveLength(0);
	});

	it('shows the rest on Show all, with focus on the first row it added', async () => {
		await show(await loaded(FULL));
		const buttons = group('Upsets').getByRole('button', { name: /^Show all/ });
		await expect.element(buttons).toHaveAccessibleName('Show all upsets you won');
		await buttons.click();
		await expect.poll(() => rows('Upsets you won').length).toBe(5);
		expect(document.activeElement).toBe(rows('Upsets you won')[3]);
		expect(buttons.elements()).toHaveLength(0);
		// 12 in all, and the API lists no more than its newest.
		await expect.element(group('Upsets')).toMatchTextContent(/Your newest 5 are listed\./);
	});

	it('says nothing about the newest when all of them are listed', async () => {
		await show(await loaded({ ...FULL, upsets: { ...FULL.upsets, wonCount: 5 } }));
		await group('Upsets')
			.getByRole('button', { name: /^Show all/ })
			.click();
		await expect.poll(() => rows('Upsets you won').length).toBe(5);
		expect(group('Upsets').element().textContent).not.toContain('are listed');
	});

	it('is about players in Singles, on the button too', async () => {
		const lost = matchesOf('L', ...Array.from({ length: 4 }, () => ({ winChance: 0.68 })));
		await show(
			await loaded({ ...FULL, format: 'singles', upsets: { ...FULL.upsets, lostCount: 4, lost } })
		);
		await expect.element(group('Upsets')).toBeVisible();
		expect(said(group('Upsets').element())).toEqual([
			'You won 12 upsets, and 4 went to the other player.',
			'Upsets you won',
			'Upsets for the other player',
			UPSETS_NOTE.replace('team', 'player')
		]);
		expect(links('Upsets for the other player')[0]).toEqual([
			'/matches/M-L-1',
			NAMES,
			'9 Nov 2026 · Your chance was 68.0%'
		]);
		const buttons = group('Upsets').getByRole('button', { name: /^Show all/ });
		await expect
			.element(buttons.last())
			.toHaveAccessibleName('Show all upsets for the other player');
		expect(group('Upsets').element().textContent).not.toMatch(/team/);
	});

	it('starts another format closed again', async () => {
		const view = new HighlightsView(async (format) => ({ ...FULL, format }));
		await view.load(PLAYER, 'doubles');
		await view.load(PLAYER, 'singles');
		await show(view);
		await group('Upsets')
			.getByRole('button', { name: /^Show all/ })
			.click();
		await expect.poll(() => rows('Upsets you won').length).toBe(5);
		// Read before, so its answer is there at once.
		await view.load(PLAYER, 'doubles');
		await expect.poll(() => rows('Upsets you won').length).toBe(3);
	});

	it.each([
		[
			'for the other team',
			{ wonCount: 1, lostCount: 0, won: FULL.upsets.won.slice(0, 1), lost: [] },
			'You won 1 upset.',
			'Upsets for the other team'
		],
		[
			'you won',
			{ wonCount: 0, lostCount: 2, won: [], lost: FULL.upsets.lost },
			'2 upsets went to the other team.',
			'Upsets you won'
		]
	])('leaves out the list %s with none', async (_, upsets, summary, missing) => {
		await show(await loaded({ ...FULL, upsets: { state: 'ready', matchesLeftOut: 0, ...upsets } }));
		await expect.element(group('Upsets')).toBeVisible();
		expect(said(group('Upsets').element())[0]).toBe(summary);
		expect(section().element().textContent).not.toContain(missing);
	});
});

describe('best wins', () => {
	it('lists every row in the order sent, with the rating of the other team', async () => {
		await show(await loaded(FULL));
		await expect.element(group('Best wins')).toBeVisible();
		expect(said(group('Best wins').element())).toEqual([
			'Your wins against the highest-rated teams.',
			RATINGS_NOTE
		]);
		expect(links('Best wins')).toEqual([
			['/matches/M-B-1', NAMES, '9 Nov 2026 · Team rating 4.12'],
			['/matches/M-B-2', NAMES, '8 Nov 2026 · Team rating 3.65'],
			['/matches/M-B-3', NAMES, '7 Nov 2026 · Team rating 3.90']
		]);
	});

	it('names one player in Singles', async () => {
		const matches = matchesOf('B', { opponents: ['Oren Blackwood'], opponentRating: 4.12 });
		await show(
			await loaded({ ...FULL, format: 'singles', bestWins: { ...FULL.bestWins, matches } })
		);
		await expect.element(group('Best wins')).toBeVisible();
		expect(links('Best wins')).toEqual([
			['/matches/M-B-1', 'Oren Blackwood', '9 Nov 2026 · Rating 4.12']
		]);
	});
});

describe('results by opponent strength', () => {
	const GAPS = 'Results by opponent strength';

	it('has a bar for each group with a share, strongest first, and words for the rest', async () => {
		await show(await loaded(FULL));
		await expect.poll(() => group(GAPS).getByTestId('gap-bar').elements().length).toBe(2);
		const [summary] = said(group(GAPS).element());
		expect(summary).toBe(
			'Against teams rated 0.3 or more above yours, your team won 3 of 8 matches with a winner (41.0%).'
		);
		const items = [...group(GAPS).element().querySelectorAll('ul > li')];
		expect(items.map((item) => words(item.querySelector('p')!))).toEqual([
			'0.3 or more above',
			'0.1 to 0.3 above',
			'Within 0.1',
			'0.1 to 0.3 below',
			'0.3 or more below'
		]);
		const ends = (item: Element) => [...item.querySelectorAll('svg text')].map(words);
		await expect.poll(() => ends(items[0])).toEqual(['Won 3', 'Lost 5']);
		expect(ends(items[1])).toEqual(['Won 4', 'Lost 2']);
		expect(items.slice(2).map((item) => words(item.querySelectorAll('p')[1]))).toEqual([
			'No matches yet.',
			'Won 2, lost 1. 2 more matches to show a bar.',
			'5 matches, none with a winner.'
		]);
		expect(words(items[0].querySelector('figcaption')!)).toBe('Won 3, lost 5');
	});

	it('has every group in the table', async () => {
		await show(await loaded(FULL));
		await group(GAPS).getByText('See the numbers').click();
		const table = group(GAPS).getByRole('table', {
			name: 'Your Doubles results by opponent strength'
		});
		await expect.element(table).toBeVisible();
		const cells = [...table.element().querySelectorAll('tr')].map((row) =>
			[...row.children].map(words)
		);
		expect(cells).toHaveLength(6);
		expect(cells[0]).toEqual(['Opponents', 'Matches', 'Won', 'Lost', 'Share won']);
		expect(cells[1]).toEqual(['0.3 or more above', '9', '3', '5', '41.0%']);
	});
});

describe('the label and the notes', () => {
	it('has one label, and says that values can change', async () => {
		await show(await loaded({ ...FULL, matchesLeftOut: 2 }));
		await expect.element(label()).toBeVisible();
		expect(label().elements()).toHaveLength(1);
		expect(said(section().element()).at(-1)).toBe(
			`${NOTE} 2 more matches that count aren't compared.`
		);
	});

	it('has no label when the backend says it is no demonstration', async () => {
		await show(await loaded({ ...FULL, demonstration: false }));
		await expect.element(group('Upsets')).toBeVisible();
		expect(label().elements()).toHaveLength(0);
	});
});

it('says what is missing in each part with too few matches, with no bar and no table', async () => {
	await show(await loaded(SPARSE));
	await expect.element(section()).toBeVisible();
	expect(said(section().element())).toEqual([
		'No upsets in your Doubles matches yet.',
		'The first one shows here.',
		UPSETS_NOTE,
		'You have 2 Doubles wins we can compare.',
		'Your best wins show here after 1 more.',
		RATINGS_NOTE,
		'You have 4 Doubles matches we can compare.',
		'A group gets a bar after 5 matches in it.',
		'0.3 or more above',
		'No matches yet.',
		'0.1 to 0.3 above',
		'Won 2, lost 1. 2 more matches to show a bar.',
		'Within 0.1',
		'Won 0, lost 1. 4 more matches to show a bar.',
		'0.1 to 0.3 below',
		'No matches yet.',
		'0.3 or more below',
		'No matches yet.',
		NOTE
	]);
	expect(section().element().querySelectorAll('figure, table, a')).toHaveLength(0);
	expect(label().elements()).toHaveLength(1);
});

it.each([
	['no match', 0, 'You have no Doubles matches that count yet.'],
	['no match to compare', 3, 'None of your Doubles matches can be compared right now.']
])('with %s has one sentence and no label', async (_, matchesLeftOut, text) => {
	await show(await loaded({ ...EMPTY, matchesLeftOut }));
	await expect.element(section()).toBeVisible();
	expect(said(section().element())).toEqual([text]);
	expect(section().getByRole('group').elements()).toHaveLength(0);
	expect(label().elements()).toHaveLength(0);
});

it('has none of the words it must not have, in any state', async () => {
	const states = [FULL, SPARSE, EMPTY, { ...EMPTY, matchesLeftOut: 3 }];
	for (const answer of states.flatMap((one) => [one, { ...one, format: 'singles' as const }])) {
		await show(await loaded(answer));
		await expect.element(section()).toBeVisible();
		expect(section().element().textContent).not.toMatch(
			/odds|\bbets?\b|betting|underdog|beat|accura|trust|confiden|worst|should have|OPEN rating/i
		);
		await cleanup();
	}
});

describe('while there is no answer', () => {
	it('is not there before it loads, or on a 404', async () => {
		await show(new HighlightsView(async () => FULL));
		expect(section().elements()).toHaveLength(0);
		await cleanup();
		await show(await loaded(null));
		expect(section().elements()).toHaveLength(0);
	});

	it('shows a loading line, with no label', async () => {
		const view = new HighlightsView(() => new Promise(() => {}));
		void view.load(PLAYER, 'doubles');
		await show(view);
		await expect
			.element(section().getByRole('status'))
			.toMatchTextContent('Loading your highlights…');
		expect(label().elements()).toHaveLength(0);
	});

	it.each([
		['server', "Your highlights didn't load."],
		['network', 'Your highlights need a connection.']
	] as const)('says why it failed: %s', async (kind, text) => {
		await show(await loaded(failure(kind)));
		await expect.element(section()).toMatchTextContent(text);
		expect(label().elements()).toHaveLength(0);
	});

	it('loads on Try again, and moves focus to the section', async () => {
		await show(await loaded(failure('server'), FULL));
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(group('Upsets')).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(section().element());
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

it('keeps long names and every label inside a 320px phone at 200% text', async () => {
	document.documentElement.style.fontSize = '200%';
	const opponents = ['Maximiliana Featherstonehaugh', 'Bartholomew Wolfeschlegelstein'];
	const long = matchesOf('W', { opponents, winChance: 0.314 });
	await show(await loaded({ ...FULL, upsets: { ...FULL.upsets, won: long, lost: long } }), 280);
	await expect
		.poll(() => group('Results by opponent strength').getByTestId('gap-bar').elements().length)
		.toBe(2);
	const right = section().element().getBoundingClientRect().right;
	for (const element of section().element().querySelectorAll('li, li *')) {
		expect(element.getBoundingClientRect().right, words(element)).toBeLessThanOrEqual(right + 1);
	}
	expect(section().element().scrollWidth).toBeLessThanOrEqual(280);
});
