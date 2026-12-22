import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import ActivityCalendar from './activity-calendar.svelte';
import { ActivityView } from './activity-view.svelte.js';
import type { Activity } from './types.js';

// "When you play" on your own Insights page (frontend#790). Made-up days. 8 November 2026 is a
// Sunday.

const PLAYER = 'P-AAAA-AAAA';

function activity(days: Record<string, number>): Activity {
	return {
		start: '2025-12-12',
		end: '2026-12-12',
		days: Object.entries(days).map(([date, matches]) => ({ date, matches }))
	};
}

/** One day of each level, and a Wednesday that has the most matches. */
const YEAR = activity({ '2026-01-05': 2, '2026-10-06': 1, '2026-11-08': 1, '2026-11-11': 4 });

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (Activity | Error)[]): Promise<ActivityView> {
	const view = new ActivityView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER);
	return view;
}

const section = () => page.getByRole('region', { name: 'When you play' });
const calendar = () => page.getByTestId('activity-calendar');
const days = () => [...document.querySelectorAll('[data-testid="activity-day"]')];
const labels = () => [...calendar().element().querySelectorAll('svg text')];
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

async function drawn(view: ActivityView, width: number) {
	document.body.style.width = `${width}px`;
	await render(ActivityCalendar, { view });
	await expect.poll(() => days().length).toBeGreaterThan(0);
}

beforeEach(() => {
	document.body.style.margin = '0';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
});

describe('When you play, with two days or more', () => {
	it('shows the summary, the calendar, the note, the key and the table', async () => {
		await drawn(await loaded(YEAR), 672);
		await expect
			.element(section().getByTestId('chart-summary'))
			.toHaveTextContent('You played on 4 days in the last year. Busiest day: Wednesday.');
		await expect
			.element(section().getByTestId('activity-note'))
			.toHaveTextContent(
				'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together.'
			);
		const key = [...section().getByTestId('chart-key').element().querySelectorAll('li')];
		expect(key.map(words)).toEqual(['1 match', '2 or 3 matches', '4 or more matches']);

		await section().getByText('See the numbers').click();
		const table = section().getByRole('table', { name: 'Days you played in the last year' });
		await expect.element(table).toBeVisible();
		const rows = [...table.element().querySelectorAll('tr')];
		expect(rows.map((row) => [...row.children].map(words))).toEqual([
			['Date', 'Matches'],
			['Wed 11 Nov 2026', '4'],
			['Sun 8 Nov 2026', '1'],
			['Tue 6 Oct 2026', '1'],
			['Mon 5 Jan 2026', '2']
		]);
	});

	it('has no Demonstration label, since it shows no rating', async () => {
		await drawn(await loaded(YEAR), 672);
		expect(
			section()
				.getByRole('button', { name: /Demonstration/ })
				.elements()
		).toHaveLength(0);
	});

	it('tells the levels apart by shape, in the calendar and in the key', async () => {
		await drawn(await loaded(YEAR), 672);
		const shape = (parent: Element) =>
			[...parent.querySelectorAll('circle, rect')]
				.map((one) => `${one.tagName}${one.classList.contains('fill-none') ? ' outline' : ''}`)
				.join(' + ');
		const day = (date: string) => days().find((one) => one.getAttribute('data-date') === date)!;
		expect(shape(day('2026-11-09'))).toBe('circle');
		expect(shape(day('2026-11-08'))).toBe('rect outline');
		expect(shape(day('2026-01-05'))).toBe('rect + rect outline');
		expect(shape(day('2026-11-11'))).toBe('rect');
		const key = [...section().getByTestId('chart-key').element().querySelectorAll('li')];
		expect(key.map(shape)).toEqual(['rect outline', 'rect + rect outline', 'rect']);
	});

	it('hides the drawing from a screen reader and gives it no tab stop', async () => {
		await drawn(await loaded(YEAR), 672);
		const figure = calendar().element();
		expect(figure.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		expect(figure.querySelector('a, button, [tabindex]')).toBeNull();
		expect(words(figure.querySelector('figcaption')!)).toBe(
			'You played on 4 days in the last year. Busiest day: Wednesday.'
		);
	});
});

describe('the drawing', () => {
	it.each([
		[280, '3', 91],
		[335, '6', 183],
		[672, '12', 366]
	])('at %ipx draws %s months, with a mark for each day', async (width, months, count) => {
		await drawn(await loaded(YEAR), width);
		await expect.poll(() => days().length).toBe(count);
		const note = section().getByTestId('activity-note');
		if (months === '12') await expect.element(note).not.toMatchTextContent('The calendar shows');
		else
			await expect
				.element(note)
				.toMatchTextContent(`The calendar shows the last ${months} months.`);
		// The table still has the whole year.
		expect(section().element().querySelectorAll('tbody tr')).toHaveLength(4);
		const box = calendar().element().getBoundingClientRect();
		for (const mark of days()) {
			expect(mark.getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
		}
	});

	it('says so when the months drawn have no day played', async () => {
		await drawn(await loaded(activity({ '2026-01-05': 1, '2026-01-06': 1 })), 280);
		await expect
			.element(section().getByTestId('activity-note'))
			.toMatchTextContent('You have no matches that count in these months.');
	});

	it.each([
		[280, '100%'],
		[335, '100%'],
		[672, '100%'],
		[240, '200%'],
		[310, '200%'],
		[672, '200%']
	])('labels the days and months without touching at %ipx and %s text', async (width, size) => {
		document.documentElement.style.fontSize = size;
		await drawn(await loaded(YEAR), width);
		await expect
			.poll(() => labels().map(words))
			.toEqual(expect.arrayContaining(['Mon', 'Wed', 'Fri']));
		await document.fonts.ready;
		const boxes = labels().map((label) => [words(label), label.getBoundingClientRect()] as const);
		expect(boxes.length).toBeGreaterThan(4);
		const edge = calendar().element().getBoundingClientRect();
		for (const [index, [name, a]] of boxes.entries()) {
			expect(a.left, `${name} starts inside`).toBeGreaterThanOrEqual(edge.left);
			expect(a.right, `${name} ends inside`).toBeLessThanOrEqual(edge.right);
			for (const [other, b] of boxes.slice(index + 1)) {
				const apart =
					a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
				expect(apart, `${name} touches ${other}`).toBe(true);
			}
			for (const mark of days()) {
				const m = mark.getBoundingClientRect();
				const clear =
					a.right <= m.left || m.right <= a.left || a.bottom <= m.top || m.bottom <= a.top;
				expect(clear, `${name} touches a mark`).toBe(true);
			}
		}
	});
});

describe('When you play, with less to show', () => {
	it('says what starts the calendar when there is no day, with a way to record a match', async () => {
		await render(ActivityCalendar, { view: await loaded(activity({})) });
		await expect
			.element(section().getByText('You have no matches that count in the last year.'))
			.toBeVisible();
		await expect
			.element(section().getByText('The calendar starts with the next one.'))
			.toBeVisible();
		await expect
			.element(section().getByRole('link', { name: 'Record a match' }))
			.toHaveAttribute('href', '/record');
		expect(calendar().elements()).toHaveLength(0);
		expect(section().getByTestId('chart-numbers').elements()).toHaveLength(0);
	});

	it('gives one day in a sentence, with the calendar and no table', async () => {
		await drawn(await loaded(activity({ '2026-11-08': 1 })), 672);
		await expect
			.element(section().getByTestId('chart-unlock').getByRole('paragraph').first())
			.toHaveTextContent('You played on 1 day in the last year: 8 Nov 2026, 1 match.');
		await expect
			.element(
				section().getByText('Your busiest day of the week shows once you have played on more days.')
			)
			.toBeVisible();
		expect(days().filter((day) => day.getAttribute('data-level') !== 'none')).toHaveLength(1);
		expect(section().getByTestId('chart-numbers').elements()).toHaveLength(0);
	});

	it('shows nothing before it is loaded', async () => {
		const screen = await render(ActivityCalendar, { view: new ActivityView() });
		expect(screen.container.querySelector('section')).toBeNull();
	});

	it('says that it is loading', async () => {
		const view = new ActivityView(() => new Promise<never>(() => {}));
		void view.load(PLAYER);
		await render(ActivityCalendar, { view });
		await expect
			.element(section().getByRole('status'))
			.toMatchTextContent('Loading the days you played');
	});
});

describe('When you play, when it does not load', () => {
	it('tells a fault on our side from being offline', async () => {
		const screen = await render(ActivityCalendar, { view: await loaded(failure('server')) });
		await expect.element(section().getByText("The days you played didn't load.")).toBeVisible();
		await expect.element(section().getByText(/Something went wrong on our side/)).toBeVisible();
		await screen.unmount();
		await render(ActivityCalendar, { view: await loaded(failure('network')) });
		await expect.element(section().getByText("You're offline.")).toBeVisible();
		await expect
			.element(section().getByText(/The days you played need a connection\./))
			.toBeVisible();
	});

	it.each([
		['the days', YEAR],
		['no day', activity({})],
		['another failure', failure('server')]
	])('puts focus on the section after a retry that brings %s', async (_name, answer) => {
		const view = await loaded(failure('server'), answer);
		await render(ActivityCalendar, { view });
		(section().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => view.status).not.toBe('loading');
		await expect.poll(() => document.activeElement === section().element()).toBe(true);
	});
});
