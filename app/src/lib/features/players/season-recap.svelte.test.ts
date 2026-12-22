import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import SeasonRecapPage from './season-recap.svelte';
import SeasonRecapLink from './season-recap-link.svelte';
import { SeasonRecapView } from './season-recap-view.svelte.js';
import { ratingOf, recapOf, sparseOf } from './season-recap-testing.js';
import type { SeasonRecap, Sharer } from './types.js';

// The season recap page's body (frontend#807). Made-up counts, ratings and names. The year under
// way is 2026 in every test, whatever the clock says.

const PLAYER = 'P-AAAA-AAAA';
const YEARS = [2026, 2025] as const;
const RILEY: Sharer = { name: 'Riley Marsh' };

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (SeasonRecap | Error)[]): Promise<SeasonRecapView> {
	const view = new SeasonRecapView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, 2026);
	return view;
}

const onyear = vi.fn();
const show = (view: SeasonRecapView, more: { year?: number; sharer?: Sharer } = {}) =>
	render(SeasonRecapPage, { view, years: YEARS, year: 2026, onyear, ...more });

const region = (name: string) => page.getByRole('region', { name, exact: true });
const main = () => region('Your 2026 so far');
/** The words as they show, where a block starts a new one. */
const words = (element: Element) => (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
const items = (name: string) => region(name).getByRole('listitem').elements().map(words);
const shares = () =>
	page
		.getByRole('button', { name: /^Share your/ })
		.elements()
		.map((button) => button.getAttribute('aria-label'));

beforeEach(() => {
	onyear.mockClear();
	document.body.style.margin = '0';
	document.body.style.width = '288px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

describe('a ready recap', () => {
	it('shows each figure as sent, then the note', async () => {
		await show(await loaded(recapOf()));
		await expect.element(main()).toBeVisible();
		expect(items('Your 2026 so far')).toEqual([
			'23 matches played',
			'18 days played',
			'5 wins in your best run',
			'5 of 8 close games won',
			'12 of 20 doubles matches with your most frequent partner'
		]);
		await expect.element(main()).toMatchTextContent(/on hold matches are left out/);
	});

	it('leaves out each part with nothing in it', async () => {
		await show(
			await loaded(
				recapOf({ bestWinStreak: 0, closeGames: { won: 0, lost: 0 }, partner: null, ratings: [] })
			)
		);
		expect(items('Your 2026 so far')).toEqual(['23 matches played', '18 days played']);
		expect(region('Your ratings in 2026').elements()).toHaveLength(0);
		await expect.element(page.getByText('Demonstration')).not.toBeInTheDocument();
	});

	it('shows each rating with its own label and level, Doubles first, and one Demonstration label', async () => {
		await show(await loaded(recapOf()));
		const ratings = region('Your ratings in 2026');
		await expect.element(ratings).toBeVisible();
		expect(items('Your ratings in 2026')).toEqual([
			'Doubles Before 2026 3.30 Building Latest in 2026 3.41 Reliable',
			'Singles Latest in 2026 2.95 New'
		]);
		const levels = ratings.getByRole('img').elements();
		expect(levels.map((level) => level.getAttribute('aria-label'))).toEqual([
			'Reliability: Building',
			'Reliability: Reliable',
			'Reliability: New'
		]);
		expect(
			page.getByRole('button', { name: 'Demonstration, what this means' }).elements()
		).toHaveLength(1);
	});

	it('leaves out a format that was not sent, with no word about it', async () => {
		await show(await loaded(recapOf({ ratings: [ratingOf('doubles')] })));
		expect(items('Your ratings in 2026')).toHaveLength(1);
		expect(document.body.textContent).not.toContain('Singles rating');
	});

	it('names last year by the year alone', async () => {
		await show(await loaded(recapOf({ year: 2025 })), { year: 2025 });
		await expect.element(region('Your 2025')).toBeVisible();
		await expect.element(region('Your ratings in 2025')).toBeVisible();
	});
});

describe('the share buttons', () => {
	it('are one on each figure and rating, for a player who may share', async () => {
		await show(await loaded(recapOf()), { sharer: RILEY });
		await expect.element(region('Your ratings in 2026')).toBeVisible();
		expect(shares()).toEqual([
			'Share your matches played',
			'Share your days played',
			'Share your best run',
			'Share your close games',
			'Share your partner matches',
			'Share your Doubles rating in 2026',
			'Share your Singles rating in 2026'
		]);
	});

	it('are not there for a player who may not', async () => {
		await show(await loaded(recapOf()));
		await expect.element(region('Your ratings in 2026')).toBeVisible();
		expect(shares()).toEqual([]);
	});

	it('leave out a run under 3 wins and fewer than 5 close games, whose figures stay', async () => {
		await show(
			await loaded(recapOf({ bestWinStreak: 2, closeGames: { won: 1, lost: 3 }, ratings: [] })),
			{ sharer: RILEY }
		);
		expect(items('Your 2026 so far')).toHaveLength(5);
		expect(shares()).toEqual([
			'Share your matches played',
			'Share your days played',
			'Share your partner matches'
		]);
	});

	it("open the one dialog on that card's picture, with the name off", async () => {
		await show(await loaded(recapOf()), { sharer: RILEY });
		await page.getByRole('button', { name: 'Share your partner matches' }).click();
		await expect
			.element(page.getByRole('dialog', { name: 'Share your partner matches' }))
			.toBeVisible();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName(
				'2026 so far. 12 of 20 doubles matches with your most frequent partner. openpb.org'
			);
		await expect.element(page.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
	});

	it('are 44px, stay in the column and leave the tiles their height', async () => {
		const heights = () =>
			page
				.getByRole('listitem')
				.elements()
				.map((tile) => tile.getBoundingClientRect().height);
		await show(await loaded(recapOf()));
		const without = heights();
		await cleanup();
		await show(await loaded(recapOf()), { sharer: RILEY });
		expect(without).toHaveLength(7);
		expect(heights()).toEqual(without);
		for (const button of page.getByRole('button', { name: /^Share your/ }).elements()) {
			const box = button.getBoundingClientRect();
			expect([box.width, box.height]).toEqual([44, 44]);
			expect(box.right).toBeLessThanOrEqual(288);
		}
	});
});

describe('with too few matches', () => {
	it.each([
		[
			sparseOf(0),
			'You have no matches that count in 2026 yet. Your recap shows here after 5 matches.'
		],
		[sparseOf(3), 'You have played 3 matches that count in 2026. Play 2 more to see your recap.']
	])('says so for this year, with Record a match', async (recap, text) => {
		await show(await loaded(recap), { sharer: RILEY });
		await expect.element(main()).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(`${text} Record a match`);
		await expect
			.element(main().getByRole('link', { name: 'Record a match' }))
			.toHaveAttribute('href', '/record');
		expect(page.getByRole('listitem').elements()).toHaveLength(0);
		expect(shares()).toEqual([]);
	});

	it('says so for last year, with nothing to press', async () => {
		await show(await loaded(sparseOf(3, { year: 2025 })), { year: 2025 });
		await expect.element(region('Your 2025')).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(
			'You played 3 matches that count in 2025. A recap needs 5 matches.'
		);
		expect(region('Your 2025').getByRole('link').elements()).toHaveLength(0);
	});
});

describe('while it loads and after a failure', () => {
	it('shows nothing before it is loaded, and a loading line while it is', async () => {
		const view = new SeasonRecapView(() => new Promise(() => {}));
		await show(view);
		expect(page.getByRole('region').elements()).toHaveLength(0);
		void view.load(PLAYER, 2026);
		await expect.element(main().getByRole('status')).toMatchTextContent('Loading your recap…');
	});

	it.each([
		['network', "You're offline.", 'Your recap needs a connection. Check it, then try again.'],
		[
			'server',
			"Your recap didn't load.",
			'Something went wrong on our side. Wait a moment, then try again.'
		]
	] as const)('says %s apart, with Try again', async (kind, title, text) => {
		await show(await loaded(failure(kind)));
		await expect.element(main().getByText(title)).toBeVisible();
		await expect.element(main().getByText(text)).toBeVisible();
		await expect.element(main().getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	it.each([
		['a recap', recapOf()],
		['too few matches', sparseOf(3)],
		['another failure', failure('server')]
	])('puts focus on the section after a retry that brings %s', async (_name, answer) => {
		const view = await loaded(failure('server'), answer);
		await show(view);
		(main().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => view.status).not.toBe('loading');
		await expect.poll(() => document.activeElement === main().element()).toBe(true);
	});

	it('moves no focus after a retry that another year replaced', async () => {
		const held: ((recap: SeasonRecap) => void)[] = [];
		let first = true;
		const view = new SeasonRecapView(() => {
			if (first) {
				first = false;
				return Promise.reject(failure('server'));
			}
			return new Promise((resolve) => void held.push(resolve));
		});
		await view.load(PLAYER, 2026);
		await show(view);
		(main().getByRole('button', { name: 'Try again' }).element() as HTMLElement).click();
		await expect.poll(() => held.length).toBe(1);
		const other = view.load(PLAYER, 2026);
		const radio = page.getByRole('radio', { name: '2026' }).element() as HTMLElement;
		radio.focus();
		held[0](recapOf({ matchesPlayed: 99 }));
		held[1](recapOf());
		await other;
		await expect.element(main().getByText('matches played')).toBeVisible();
		expect(document.activeElement).toBe(radio);
		expect(document.body.textContent).not.toContain('99');
	});
});

describe('the year switcher', () => {
	it('has this year and last year, named Year, on the one shown', async () => {
		await show(await loaded(recapOf()), { year: 2025 });
		const group = page.getByRole('group', { name: 'Year' });
		await expect.element(group).toBeInTheDocument();
		expect(group.getByRole('radio').elements().map(words)).toEqual(['2026', '2025']);
		await expect.element(page.getByRole('radio', { name: '2025' })).toBeChecked();
	});

	it('gives the page the year picked', async () => {
		await show(await loaded(recapOf()));
		await page.getByRole('radio', { name: '2025' }).click();
		expect(onyear.mock.calls).toEqual([[2025]]);
	});
});

describe('the way in on Insights', () => {
	it.each([
		[2026, 'Your 2026 so far, from the matches that count.'],
		[2025, 'Your 2025, from the matches that count.']
	])('links to the recap of %i and keeps the format', async (year, text) => {
		await render(SeasonRecapLink, { code: PLAYER, year, thisYear: 2026, query: '?format=singles' });
		const section = region('Season recap');
		await expect.element(section).toMatchTextContent(text);
		await expect
			.element(section.getByRole('link', { name: 'See your recap' }))
			.toHaveAttribute('href', `/players/${PLAYER}/insights/recap?year=${year}&format=singles`);
	});
});
