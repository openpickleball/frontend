import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { PILOT_OWN, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { BOTH, answer, none, stands } from './group-standing-testing.js';
import { GROUPS_NOTE } from './group-standing.js';
import { GroupStandingView } from './group-standing-view.svelte.js';
import PlayerStanding from './player-standing.svelte';
import type { GroupStandings, Rating } from './types.js';

// Your age group and division in "Where you stand" (frontend#1001), beside the bar and without it.
// Made-up numbers.

const RATING: Rating = {
	format: 'doubles',
	value: 3.41,
	reliability: 66,
	reliabilityLevel: 'reliable',
	established: true,
	demonstration: true,
	updatedAt: '2026-11-17T09:00:00Z',
	matchesPlayed: 31,
	lastPlayed: '2026-11-16',
	percentile: 64
};
const NO_BAR: Rating = { ...RATING, percentile: null };
const REASONS = answer(none('not_enough_players'), none('unavailable'));

const section = () => page.getByRole('region', { name: 'Where you stand', exact: true });
const group = (name: string) => section().getByRole('group', { name, exact: true });
const bar = () => page.getByTestId('player-standing');
const again = () => section().getByRole('button', { name: 'Try again' });
const loading = () => section().getByRole('status');
const note = () => page.getByText(GROUPS_NOTE, { exact: true });
const labels = () => page.getByRole('button', { name: 'Pilot rating, what this means' }).elements();
const titles = () =>
	page
		.getByRole('heading')
		.elements()
		.map((heading) => `${heading.tagName} ${heading.textContent?.trim()}`);

/** What a read gives: an answer, null for a 404, an error, or `wait` for one that is still out. */
type Given = GroupStandings | null | AppError | 'wait';

const failed = (kind: 'server' | 'network') =>
	new AppError({
		kind,
		status: kind === 'network' ? 0 : 500,
		code: 'made_up',
		message: 'Failed.',
		fields: {}
	});

/** Shows the section with these reads, one per load. */
async function shown(
	reads: Given[],
	rating: Rating | null = RATING,
	format: 'doubles' | 'singles' = 'doubles'
) {
	const left = [...reads];
	const view = new GroupStandingView(async () => {
		const given = left.shift()!;
		if (given === 'wait') return new Promise(() => {});
		if (given instanceof AppError) throw given;
		return given;
	});
	const loaded = view.load('P-AAAA-AAAA', format);
	if (reads[0] !== 'wait') await loaded;
	await render(PlayerStanding, { rating, format, groups: view });
}

// The page's title, where Try again can put focus.
let title: HTMLElement;
beforeEach(() => {
	title = document.createElement('h1');
	title.tabIndex = -1;
	title.textContent = 'Tamsin Vale';
	document.body.prepend(title);
});
afterEach(() => title.remove());

describe('a standing in both groups', () => {
	it('shows each under the bar, with its chart, then who is counted', async () => {
		await shown([BOTH]);
		await expect
			.element(group('Among ranked players').getByTestId('player-standing'))
			.toBeVisible();
		await expect
			.element(group('Among ranked players').getByTestId('chart-summary'))
			.toHaveTextContent('Your doubles rating is higher than 64% of ranked players.');
		await expect
			.element(group('In your age group').getByTestId('chart-summary'))
			.toHaveTextContent(
				'Your doubles rating is around or below the middle of the 30 to 39 age group.'
			);
		await expect
			.element(group('In your division').getByTestId('chart-summary'))
			.toHaveTextContent("Your doubles rating is in the top half of the women's division.");
		for (const name of ['In your age group', 'In your division']) {
			expect(group(name).element().lastElementChild?.textContent).toBe(
				'Compared with the chart of 1 Dec 2026.'
			);
		}
		expect(titles()).toEqual([
			'H1 Tamsin Vale',
			'H2 Where you stand',
			'H3 Among ranked players',
			'H3 In your age group',
			'H3 In your division'
		]);
		await expect.element(note()).toBeVisible();
		expect(
			group('In your division').element().compareDocumentPosition(note().element()) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(labels()).toHaveLength(1);
	});

	it('shows with no bar, with one label and no Rankings link', async () => {
		await shown([BOTH], NO_BAR);
		await expect.element(group('In your age group')).toBeVisible();
		await expect.element(group('In your division')).toBeVisible();
		expect(bar().elements()).toHaveLength(0);
		expect(page.getByRole('link', { name: 'Rankings' }).elements()).toHaveLength(0);
		expect(page.getByText('Among ranked players').elements()).toHaveLength(0);
		expect(labels()).toHaveLength(1);
	});

	it('says "your" in what the label means', async () => {
		await shown([BOTH], NO_BAR);
		expect(await labelSays('Where you stand')).toBe(PILOT_OWN);
	});

	it('has no label when neither the rating nor the answer is a demonstration', async () => {
		await shown([{ ...BOTH, demonstration: false }], { ...RATING, demonstration: false });
		await expect.element(group('In your division')).toBeVisible();
		expect(labels()).toHaveLength(0);
	});

	it('labels the groups when only their answer is a demonstration', async () => {
		await shown([BOTH], { ...RATING, demonstration: false });
		await expect.element(group('In your division')).toBeVisible();
		expect(labels()).toHaveLength(1);
	});
});

describe('a reason', () => {
	it('shows under each group beside the bar, with no word about who is counted', async () => {
		await shown([REASONS]);
		await expect
			.element(
				group('In your age group').getByText(
					'Not enough players yet to show this without pointing at someone.'
				)
			)
			.toBeVisible();
		await expect
			.element(group('In your division').getByText("This isn't available right now."))
			.toBeVisible();
		expect(note().elements()).toHaveLength(0);
		expect(labels()).toHaveLength(1);
	});

	it('shows with no bar and no label, because there is no rating to label', async () => {
		await shown([REASONS], NO_BAR);
		await expect.element(group('In your age group')).toBeVisible();
		await expect.element(group('In your division')).toBeVisible();
		expect(labels()).toHaveLength(0);
		expect(note().elements()).toHaveLength(0);
	});

	it('shows once when it is about you, also with no rating at all', async () => {
		await shown(
			[answer(none('not_established'), none('not_established'), { format: 'singles' })],
			null,
			'singles'
		);
		await expect
			.element(
				group('In your age group and division').getByText(
					'You need a settled singles rating to see this.'
				)
			)
			.toBeVisible();
		expect(section().getByRole('group').elements()).toHaveLength(1);
		expect(labels()).toHaveLength(0);
	});

	it('beside one standing keeps the label and says who is counted', async () => {
		await shown([answer(none('detail_hidden'), stands('top_25', 'mens'))], NO_BAR);
		await expect
			.element(
				group('In your age group').getByText(
					'This is for players who show their age to other players.'
				)
			)
			.toBeVisible();
		await expect
			.element(
				group('In your division').getByText(
					"Your doubles rating is in the top 25% of the men's division."
				)
			)
			.toBeVisible();
		await expect.element(note()).toBeVisible();
		expect(labels()).toHaveLength(1);
	});
});

describe('while the groups load', () => {
	it.each([
		['with the bar', RATING, 1],
		['with no bar', NO_BAR, 0]
	] as const)('says so %s', async (_, rating, bars) => {
		await shown(['wait'], rating);
		await expect.element(loading()).toHaveTextContent('Loading your age group and division…');
		expect(bar().elements()).toHaveLength(bars);
		expect(labels()).toHaveLength(bars);
		expect(page.getByRole('link', { name: 'Rankings' }).elements()).toHaveLength(bars);
	});
});

describe('a backend without the groups (404)', () => {
	it('leaves the bar as it was before them', async () => {
		await shown([null]);
		await expect.element(bar()).toBeVisible();
		expect(titles()).toEqual(['H1 Tamsin Vale', 'H2 Where you stand']);
		// See the numbers is a `<details>`, which has the role by itself.
		expect(section().element().querySelectorAll('[role="group"]')).toHaveLength(0);
		expect(section().getByRole('alert').elements()).toHaveLength(0);
		expect(loading().elements()).toHaveLength(0);
		expect(labels()).toHaveLength(1);
	});

	it.each([
		['no percentile', NO_BAR],
		['no rating', null]
	] as const)('shows nothing with %s', async (_, rating) => {
		await shown([null], rating);
		expect(titles()).toEqual(['H1 Tamsin Vale']);
	});

	it('keeps the open numbers when the answer comes', async () => {
		let give!: (answer: null) => void;
		const view = new GroupStandingView(() => new Promise((resolve) => (give = resolve)));
		const loaded = view.load('P-AAAA-AAAA', 'doubles');
		await render(PlayerStanding, { rating: RATING, format: 'doubles', groups: view });
		(section().getByText('See the numbers').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(section().getByRole('table')).toBeVisible();
		give(null);
		await loaded;
		await expect.element(loading()).not.toBeInTheDocument();
		await expect.element(section().getByRole('table')).toBeVisible();
	});
});

describe('when the groups fail to load', () => {
	it.each([
		['with the bar', RATING, 1],
		['with no bar', NO_BAR, 0]
	] as const)('says so with Try again, %s', async (_, rating, bars) => {
		await shown([failed('server')], rating);
		await expect
			.element(section().getByText("Your age group and division didn't load."))
			.toBeVisible();
		await expect.element(again()).toBeVisible();
		expect(bar().elements()).toHaveLength(bars);
		expect(labels()).toHaveLength(bars);
	});

	it('blames the connection only when there is none', async () => {
		await shown([failed('network')]);
		await expect
			.element(
				section().getByText(
					'Your age group and division need a connection. Check it, then try again.'
				)
			)
			.toBeVisible();
	});

	it('puts focus on the section after Try again by keyboard, with an answer', async () => {
		await shown([failed('server'), BOTH]);
		(again().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(group('In your division')).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('puts focus on the section after another failure', async () => {
		await shown([failed('server'), failed('server')], NO_BAR);
		await again().click();
		await expect.element(again()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('puts focus on the section when a 404 leaves the bar', async () => {
		await shown([failed('server'), null]);
		await again().click();
		await expect.element(section()).toHaveFocus();
		await expect.element(bar()).toBeVisible();
	});

	it('puts focus on the page title when a 404 leaves nothing', async () => {
		await shown([failed('server'), null], NO_BAR);
		await again().click();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		expect(titles()).toEqual(['H1 Tamsin Vale']);
	});
});
