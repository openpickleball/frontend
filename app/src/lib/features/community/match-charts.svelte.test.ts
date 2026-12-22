import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { toMatchCharts } from './match-charts.js';
import MatchChartsSection from './match-charts.svelte';
import type { MatchChart, RoundedCount } from './types.js';

// "Matches in OPEN" on the Community page (frontend#793). Made-up counts.

const CHARTS = toMatchCharts(COMMUNITY_INSIGHTS);
const [MONTHS, DAYS, FORMATS] = CHARTS;
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const never = () => new Promise<never>(() => {});

const show = (charts: MatchChart[]) => render(MatchChartsSection, { fetch: async () => charts });
const sparse = (progress: MatchChart['progress']): MatchChart => ({
	...DAYS,
	sparse: true,
	progress,
	groups: []
});

const section = () => page.getByRole('region', { name: 'Matches in OPEN' });
const group = (name: string) => section().getByRole('group', { name });
const byMonth = () => group('Matches by month');
const byDay = () => group('Matches by day of the week');
const byFormat = () => group('Doubles and singles');
const badge = () => page.getByRole('button', { name: 'Demonstration, what this means' });
const charts = () => section().getByTestId('count-bars');
/** The rows drawn in one group: its texts, and the width of its bar, or null with no bar. */
const drawn = (inGroup: ReturnType<typeof group>) =>
	[...inGroup.element().querySelectorAll('[data-testid="count-row"]')].map((row) => ({
		texts: [...row.querySelectorAll('text')].map((text) => text.textContent?.trim()),
		bar: row.querySelector('rect')?.getBoundingClientRect().width ?? null
	}));

describe('MatchCharts', () => {
	it('shows a summary, the bars, the date and the closing note, and no badge', async () => {
		await show(CHARTS);
		for (const [inGroup, summary, note] of [
			[
				byMonth(),
				'The busiest of these 12 months was October 2026, with 120 or more matches.',
				'As of 21 Dec 2026, before the end of December.'
			],
			[
				byDay(),
				'Saturday is the busiest day, with 130 or more matches.',
				'Every match so far, as of 21 Dec 2026.'
			],
			[
				byFormat(),
				'Most matches are doubles: 490 or more, against 90 or more in singles.',
				'Every match so far, as of 21 Dec 2026.'
			]
		] as const) {
			await expect.element(inGroup.getByTestId('chart-summary')).toHaveTextContent(summary);
			await expect.element(inGroup.getByText(note, { exact: true })).toBeVisible();
		}
		await expect
			.element(
				section().getByText('Numbers are rounded down and updated once a week.', { exact: false })
			)
			.toBeVisible();
		expect(charts().elements()).toHaveLength(3);
		expect(badge().elements()).toHaveLength(0);
	});

	it('draws each bar as long as its count, and no bar for fewer than 10', async () => {
		await show(CHARTS);
		await expect.poll(() => drawn(byMonth())).toHaveLength(12);
		const rows = drawn(byMonth());
		expect(rows[0]).toEqual({ texts: ['Jan', 'Fewer than 10'], bar: null });
		expect(rows[1].bar).toBeNull();
		expect(rows[11].texts).toEqual(['Dec so far', '40 or more']);
		const longest = rows[9].bar!;
		rows.forEach((row, index) => {
			const { atLeast } = MONTHS.groups[index];
			if (atLeast !== null) expect(row.bar! / longest).toBeCloseTo(atLeast / 120, 1);
		});
	});

	it('gives the month that is not over its own tone', async () => {
		await show(CHARTS);
		await expect.poll(() => drawn(byMonth())).toHaveLength(12);
		const fills = [...byMonth().element().querySelectorAll('[data-testid="count-row"] rect')].map(
			(bar) => getComputedStyle(bar).fill
		);
		expect(new Set(fills.slice(0, -1)).size).toBe(1);
		expect(fills.at(-1)).not.toBe(fills[0]);
	});

	it('has the same words in the table, which opens by keyboard', async () => {
		await show(CHARTS);
		await expect.element(byMonth().getByTestId('chart-numbers')).toBeVisible();
		byMonth().element().querySelector('summary')!.focus();
		await userEvent.keyboard('{Enter}');
		const table = byMonth().getByRole('table');
		await expect.element(table).toBeVisible();
		const cells = [...table.element().querySelectorAll('tbody tr')].map((row) =>
			[...row.children].map((cell) => cell.textContent?.trim())
		);
		expect(cells).toHaveLength(12);
		expect(cells[0]).toEqual(['January 2026', 'Fewer than 10']);
		expect(cells[11]).toEqual(['December 2026, so far', '40 or more']);
	});

	it('hides the drawing from screen readers behind its caption, with no tab stop', async () => {
		await show(CHARTS);
		await expect.poll(() => drawn(byFormat())).toHaveLength(2);
		for (const chart of charts().elements()) {
			expect(chart.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
			expect(chart.querySelector('a, [tabindex]')).toBeNull();
			expect(chart.querySelector('figcaption')?.textContent).toContain('See the numbers');
		}
	});

	it('is loading at first', async () => {
		await render(MatchChartsSection, { fetch: never });
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading the match charts…');
		expect(badge().elements()).toHaveLength(0);
	});

	it('says the charts are not available when none is sent, and nothing else', async () => {
		await show([]);
		await expect
			.element(section().getByText("The match charts aren't available right now.", { exact: true }))
			.toBeVisible();
		expect(section().getByRole('group').elements()).toHaveLength(0);
		expect(
			section().getByText('Numbers are rounded down', { exact: false }).elements()
		).toHaveLength(0);
	});

	it('keeps the group of a chart that is missing beside the two that show', async () => {
		await show([MONTHS, FORMATS]);
		await expect
			.element(byDay().getByText("This chart isn't available right now.", { exact: true }))
			.toBeVisible();
		// Missing is not the same as too few matches.
		expect(byDay().element().textContent).not.toMatch(/enough|As of|as of/);
		expect(byDay().getByTestId('count-bars').elements()).toHaveLength(0);
		await expect.element(byMonth().getByTestId('count-bars')).toBeVisible();
		await expect.element(byFormat().getByTestId('count-bars')).toBeVisible();
	});

	it.each<[string, RoundedCount, string]>([
		['30 or more', { atLeast: 30, fewerThan: null }, '30 or more so far.'],
		['fewer than 10', { atLeast: null, fewerThan: 10 }, "We're just getting started."]
	])('says what opens a sparse chart, with progress at %s', async (_, soFar, progress) => {
		await show([MONTHS, sparse({ soFar, minimum: 100 }), FORMATS]);
		const unlock = byDay().getByTestId('chart-unlock');
		await expect
			.element(unlock.getByText("There aren't enough matches for this chart yet.", { exact: true }))
			.toBeVisible();
		await expect
			.element(unlock.getByText('It opens at 100 matches.', { exact: true }))
			.toBeVisible();
		await expect.element(unlock.getByText(progress, { exact: true })).toBeVisible();
		await expect.element(byDay().getByText('As of 21 Dec 2026.', { exact: true })).toBeVisible();
		expect(byDay().getByTestId('count-bars').elements()).toHaveLength(0);
	});

	it('gives no minimum or progress on a sparse chart that has none', async () => {
		await show([sparse(null)]);
		await expect.element(byDay()).toBeVisible();
		expect(byDay().getByTestId('chart-unlock').element().textContent?.trim()).toBe(
			"There aren't enough matches for this chart yet."
		);
	});

	it('has one badge when a drawn chart is a demonstration, and none for a sparse one', async () => {
		await show(CHARTS.map((chart) => ({ ...chart, demonstration: true })));
		await expect.element(byMonth()).toBeVisible();
		expect(badge().elements()).toHaveLength(1);
	});

	it('has no badge when only a sparse chart is a demonstration', async () => {
		await show([MONTHS, { ...sparse(null), demonstration: true }]);
		await expect.element(byMonth()).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});

	it('says a failure, then loads again and moves focus to the section', async () => {
		let calls = 0;
		await render(MatchChartsSection, {
			fetch: async () => {
				if (++calls === 1) throw failure();
				return CHARTS;
			}
		});
		await expect
			.element(section().getByText("The match charts didn't load.", { exact: true }))
			.toBeVisible();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(byMonth()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('has its own words when offline', async () => {
		await render(MatchChartsSection, {
			fetch: async () => {
				throw failure('network');
			}
		});
		await expect
			.element(section().getByText('The match charts need a connection.', { exact: false }))
			.toBeVisible();
	});

	it('moves no focus when the page is left while it tries again', async () => {
		const second = Promise.withResolvers<MatchChart[]>();
		let calls = 0;
		const screen = await render(MatchChartsSection, {
			fetch: () => (++calls === 1 ? Promise.reject(failure()) : second.promise)
		});
		await section().getByRole('button', { name: 'Try again' }).click();
		await screen.unmount();
		second.resolve(CHARTS);
		await second.promise;
		expect(document.activeElement).toBe(document.body);
	});
});

describe('the bars', () => {
	/** The longest words a row can have, in the longest month label there is. */
	const LONGEST: MatchChart = {
		...MONTHS,
		releasedOn: '2026-09-21',
		groups: [
			{ name: '2026-08', atLeast: 12_340, fewerThan: null },
			{ name: '2026-07', atLeast: null, fewerThan: 10 },
			{ name: '2026-09', atLeast: 11_250, fewerThan: null }
		]
	};

	it.each([
		[320, 100],
		[375, 100],
		[1280, 100],
		[320, 200],
		[390, 200]
	])('keep words and bars apart and inside at %dpx and %d percent text', async (width, size) => {
		await page.viewport(width, 800);
		document.documentElement.style.fontSize = `${size}%`;
		try {
			// The page's own gutter, there before the charts measure themselves. Added after, the
			// charts wait for the browser to report the new width, which can take long on a busy machine.
			document.body.style.paddingInline = '20px';
			await show([LONGEST, DAYS, FORMATS]);
			await expect.poll(() => drawn(byDay())).toHaveLength(7);
			const wrong = () =>
				charts()
					.elements()
					.flatMap((chart) => {
						const outer = chart.getBoundingClientRect();
						const marks = [...chart.querySelectorAll('text, rect')].map((mark) => ({
							name: mark.textContent?.trim() || 'a bar',
							box: mark.getBoundingClientRect()
						}));
						return marks.flatMap(({ name, box }, index) => {
							// The tail of a J reaches a little left of where its word starts, in any text.
							const out =
								box.left < outer.left - 4 ||
								box.right > outer.right + 1 ||
								box.top < outer.top - 1 ||
								box.bottom > outer.bottom + 1;
							const on = marks
								.slice(index + 1)
								.filter(
									(other) =>
										box.right > other.box.left &&
										other.box.right > box.left &&
										box.bottom > other.box.top &&
										other.box.bottom > box.top
								)
								.map((other) => `${name} on ${other.name}`);
							return out ? [`${name} out`, ...on] : on;
						});
					});
			// The room for the words follows the text size once it is read.
			await expect.poll(wrong).toEqual([]);
			// A bar still has room to show a difference.
			const longest = Math.max(...drawn(byMonth()).map((row) => row.bar ?? 0));
			expect(longest).toBeGreaterThan(40);
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
				document.documentElement.clientWidth
			);
		} finally {
			document.body.style.paddingInline = '';
			document.documentElement.style.fontSize = '';
			await page.viewport(1024, 768);
		}
	});
});
