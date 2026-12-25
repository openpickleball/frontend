import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import MonthRecapPage from './month-recap.svelte';
import MonthRecapLink from './month-recap-link.svelte';
import { recapMonths } from './month-recap.js';
import { MonthRecapView } from './recap-view.svelte.js';
import SeasonRecapPage from './season-recap.svelte';
import { SeasonRecapView } from './season-recap-view.svelte.js';
import { monthOf, ratingOf, recapOf, sparseMonthOf, sparseOf } from './season-recap-testing.js';
import type { MonthRecap, SeasonRecap, Sharer } from './types.js';

// The month recap page's body and the ways in to it (frontend#915). Made-up counts, ratings and
// names. December 2026 is under way in every test, whatever the clock says.

const PLAYER = 'P-AAAA-AAAA';
const MONTHS = recapMonths(new Date(2026, 11, 12));
const RILEY: Sharer = { name: 'Riley Marsh' };

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (MonthRecap | Error)[]): Promise<MonthRecapView> {
	const view = new MonthRecapView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, '2026-09');
	return view;
}

const onmonth = vi.fn();
const show = (view: MonthRecapView, more: { month?: string; sharer?: Sharer } = {}) =>
	render(MonthRecapPage, { view, months: MONTHS, month: '2026-09', onmonth, ...more });

const region = (name: string) => page.getByRole('region', { name, exact: true });
const september = () => region('Your September 2026');
/** The words as they show, where a block starts a new one. */
const words = (element: Element) => (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
const items = (name: string) => region(name).getByRole('listitem').elements().map(words);
const shares = () =>
	page
		.getByRole('button', { name: /^Share your/ })
		.elements()
		.map((button) => button.getAttribute('aria-label'));

beforeEach(() => {
	onmonth.mockClear();
	document.body.style.margin = '0';
	document.body.style.width = '288px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

describe('a ready month', () => {
	it('shows each figure and rating as sent, with one Demonstration label', async () => {
		await show(await loaded(monthOf()));
		await expect.element(september()).toMatchTextContent(/on hold matches are left out/);
		expect(items('Your September 2026')).toEqual([
			'9 matches played',
			'7 days played',
			'4 wins in your best run',
			'3 of 5 close games won',
			'4 of 6 doubles matches with your most frequent partner'
		]);
		expect(items('Your ratings in September 2026')).toEqual([
			'Doubles Before September 3.30 Building Latest in September 3.41 Reliable',
			'Singles Latest in September 2.95 New'
		]);
		expect(
			page.getByRole('button', { name: 'Demonstration, what this means' }).elements()
		).toHaveLength(1);
	});

	it('leaves out a format, or all ratings, that were not sent', async () => {
		await show(await loaded(monthOf({ ratings: [ratingOf('doubles')] })));
		await expect.element(region('Your ratings in September 2026')).toBeVisible();
		expect(items('Your ratings in September 2026')).toHaveLength(1);
		await cleanup();
		await show(await loaded(monthOf({ ratings: [] })));
		await expect.element(september()).toBeVisible();
		expect(region('Your ratings in September 2026').elements()).toHaveLength(0);
	});

	it('has a share button for each card, only for a player who may share', async () => {
		await show(await loaded(monthOf()));
		await expect.element(september()).toBeVisible();
		expect(shares()).toEqual([]);
		await cleanup();
		await show(await loaded(monthOf()), { sharer: RILEY });
		await expect.element(september()).toBeVisible();
		expect(shares()).toEqual([
			'Share your matches played',
			'Share your days played',
			'Share your best run',
			'Share your close games',
			'Share your partner matches',
			'Share your Doubles rating in September 2026',
			'Share your Singles rating in September 2026'
		]);
	});
});

describe('with too few matches', () => {
	it.each([
		[
			0,
			'You have no matches that count in December 2026 yet. Your recap shows here after 3 matches.'
		],
		[2, 'OPEN has 2 matches for your December 2026 recap so far. Play 1 more to see it.']
	])('says so for this month after %i, with Record a match', async (played, text) => {
		await show(await loaded(sparseMonthOf(played, { month: 12 })), {
			month: '2026-12',
			sharer: RILEY
		});
		const section = region('Your December 2026 so far');
		await expect.element(section).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(`${text} Record a match`);
		await expect
			.element(section.getByRole('link', { name: 'Record a match' }))
			.toHaveAttribute('href', '/record');
		expect(shares()).toEqual([]);
	});

	it('says so for an earlier month, with nothing to press', async () => {
		await show(await loaded(sparseMonthOf(2)));
		await expect.element(september()).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(
			'OPEN has 2 matches for your September 2026 recap. A recap needs 3 matches.'
		);
		expect(september().getByRole('link').elements()).toHaveLength(0);
	});
});

describe('while it loads and after a failure', () => {
	it('shows a loading line', async () => {
		const view = new MonthRecapView(() => new Promise(() => {}));
		await show(view);
		expect(page.getByRole('region').elements()).toHaveLength(0);
		void view.load(PLAYER, '2026-09');
		await expect.element(september().getByRole('status')).toMatchTextContent('Loading your recap…');
	});

	it.each([
		['network', "You're offline."],
		['server', "Your recap didn't load."]
	] as const)(
		'says %s apart, and puts focus on the section after Try again',
		async (kind, title) => {
			const view = await loaded(failure(kind), monthOf());
			await show(view);
			await expect.element(september().getByText(title)).toBeVisible();
			(september().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(september().getByText('matches played')).toBeVisible();
			await expect.poll(() => document.activeElement === september().element()).toBe(true);
		}
	);
});

describe('the month picker', () => {
	it('is a select labelled Month, on the month shown, newest first', async () => {
		await show(await loaded(monthOf()));
		const select = page.getByRole('combobox', { name: 'Month', exact: true });
		await expect.element(page.getByText('Month', { exact: true })).toBeVisible();
		await expect.element(select).toHaveValue('2026-09');
		const options = select.getByRole('option').elements().map(words);
		expect(options).toHaveLength(24);
		expect(options.slice(0, 2)).toEqual(['December 2026', 'November 2026']);
		expect(options.at(-1)).toBe('January 2025');
	});

	it('gives the page the month picked, and keeps focus', async () => {
		await show(await loaded(monthOf()));
		const select = page.getByRole('combobox', { name: 'Month', exact: true });
		(select.element() as HTMLElement).focus();
		await select.selectOptions('2025-12');
		expect(onmonth.mock.calls).toEqual([['2025-12']]);
		expect(document.activeElement).toBe(select.element());
	});
});

describe('the ways in', () => {
	it.each([
		['2026-12', 'Your December 2026 so far, in numbers.'],
		['2026-11', 'Your November 2026, in numbers.']
	])('on Insights links to %s and keeps the format', async (month, text) => {
		await render(MonthRecapLink, {
			code: PLAYER,
			month,
			thisMonth: '2026-12',
			query: '?format=singles'
		});
		const section = region('Month recap');
		await expect.element(section).toMatchTextContent(text);
		expect(section.element().textContent).not.toMatch(/that counts?\b/);
		await expect
			.element(section.getByRole('link', { name: 'See your month' }))
			.toHaveAttribute(
				'href',
				`/players/${PLAYER}/insights/recap/month?month=${month}&format=singles`
			);
	});

	it.each([
		['ready', recapOf(), 1],
		['sparse', sparseOf(3), 0]
	] as [string, SeasonRecap, number][])(
		'in a %s season recap: %3$i "Month recaps" links',
		async (_, recap, links) => {
			const view = new SeasonRecapView(async () => recap);
			await view.load(PLAYER, 2026);
			await render(SeasonRecapPage, {
				view,
				years: [2026, 2025],
				year: 2026,
				onyear: () => {},
				monthsHref: '/months'
			});
			const section = region('Your 2026 so far');
			await expect.element(section).toBeVisible();
			const link = section.getByRole('link', { name: 'Month recaps' });
			expect(link.elements()).toHaveLength(links);
			if (links) await expect.element(link).toHaveAttribute('href', '/months');
		}
	);
});
