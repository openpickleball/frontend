import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { toRatingGroups } from './rating-groups.js';
import RatingGroupsSection from './rating-groups.svelte';
import type { RatingGroups } from './types.js';

// "Ratings by age and gender" on the Community page (frontend#801). Made-up ratings.

const CHARTS = toRatingGroups(COMMUNITY_INSIGHTS);
const find = (by: RatingGroups['by'], format: RatingGroups['format']) =>
	CHARTS.find((chart) => chart.by === by && chart.format === format)!;
const AGE = find('age', 'doubles');
const GENDER = find('gender', 'doubles');
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const never = () => new Promise<never>(() => {});

const show = (charts: RatingGroups[], format: RatingGroups['format'] = 'doubles') =>
	render(RatingGroupsSection, { format, fetch: async () => charts });

const section = () => page.getByRole('region', { name: 'Ratings by age and gender' });
const byAge = () => section().getByRole('group', { name: 'By age' });
const byGender = () => section().getByRole('group', { name: 'By gender' });
const badge = () => page.getByRole('button', { name: 'Demonstration, what this means' });
const charts = () => section().getByTestId('rating-groups');
const text = (words: string) => section().getByText(words, { exact: true });
const HOW_TO_READ = 'The line in each bar is the median';
const CLOSING = 'Numbers are rounded and updated once a month.';
const MISSING = "This chart isn't available right now.";
const WITHHELD = 'Not enough players yet to show this without pointing at someone.';

/** The rows drawn in one group: the name, and the boxes of the bar and the median's mark. */
const drawn = (inGroup: ReturnType<typeof byAge>) =>
	[...inGroup.element().querySelectorAll('[data-testid="group-row"]')].map((row) => ({
		name: row.querySelector('text')?.textContent?.trim(),
		bar: row.querySelector('[data-part="middle"] rect')?.getBoundingClientRect() ?? null,
		mark: row.querySelector('[data-part="median"] rect')!.getBoundingClientRect()
	}));
/** Where a rating is on the page, from the axis labels of the first and the last one. */
const axisOf = (inGroup: ReturnType<typeof byAge>) => {
	const labels = [...inGroup.element().querySelectorAll('svg > text')].map((label) => {
		const { left, right } = label.getBoundingClientRect();
		return { value: Number(label.textContent), x: (left + right) / 2 };
	});
	const [first, last] = [labels[0], labels.at(-1)!];
	return (rating: number) =>
		first.x + ((rating - first.value) / (last.value - first.value)) * (last.x - first.x);
};

describe('RatingGroups', () => {
	it('shows how to read it, then a summary, a chart and a note for each, and one badge', async () => {
		await show(CHARTS);
		await expect
			.element(byAge().getByTestId('chart-summary'))
			.toHaveTextContent(
				'The median doubles rating runs from 3.1 (60 and over) to 3.6 (30 to 39).'
			);
		await expect
			.element(byGender().getByTestId('chart-summary'))
			.toHaveTextContent(
				"The median doubles rating is 3.6 in the men's division and 3.3 in the women's division."
			);
		await expect
			.element(
				byAge().getByText(
					'As of 1 Dec 2026. Age is as of January 1, 2026. Players who hide their age are left out.',
					{ exact: true }
				)
			)
			.toBeVisible();
		await expect
			.element(
				byGender().getByText(
					'As of 1 Dec 2026. Players who hide their gender division are left out.',
					{ exact: true }
				)
			)
			.toBeVisible();
		await expect.element(section().getByText(HOW_TO_READ, { exact: false })).toBeVisible();
		await expect
			.element(section().getByText("doesn't mean that age or gender causes it.", { exact: false }))
			.toBeVisible();
		await expect.element(section().getByText(CLOSING, { exact: false })).toBeVisible();
		expect(charts().elements()).toHaveLength(2);
		expect(badge().elements()).toHaveLength(1);
	});

	it('draws each middle half and median at its ratings, in the order sent', async () => {
		await show(CHARTS);
		for (const [inGroup, chart] of [
			[byAge(), AGE],
			[byGender(), GENDER]
		] as const) {
			await expect.poll(() => drawn(inGroup)).toHaveLength(chart.groups.length);
			const x = axisOf(inGroup);
			drawn(inGroup).forEach(({ name, bar, mark }, index) => {
				const group = chart.groups[index];
				expect(name).toBe(group.name);
				expect(Math.abs(bar!.left - x(group.low))).toBeLessThan(2);
				expect(Math.abs(bar!.right - x(group.high))).toBeLessThan(2);
				expect(Math.abs((mark.left + mark.right) / 2 - x(group.median))).toBeLessThan(2);
				// The mark stands out of the bar at both sides, so it shows at either end too.
				expect(mark.top).toBeLessThan(bar!.top);
				expect(mark.bottom).toBeGreaterThan(bar!.bottom);
			});
		}
	});

	it('draws only the mark when both ends of the middle half are equal', async () => {
		const one = { ...AGE.groups[0], median: 3.5, low: 3.5, high: 3.5 };
		await show([{ ...AGE, groups: [one, AGE.groups[1]] }, GENDER]);
		await expect.poll(() => drawn(byAge())).toHaveLength(2);
		const [flat, other] = drawn(byAge());
		expect(flat.bar).toBeNull();
		expect(flat.mark.width).toBeGreaterThan(0);
		expect(other.bar).not.toBeNull();
	});

	it('has the same numbers in the tables, which open by keyboard', async () => {
		await show(CHARTS);
		await expect.element(byGender().getByTestId('chart-numbers')).toBeVisible();
		byGender().element().querySelector('summary')!.focus();
		await userEvent.keyboard('{Enter}');
		const table = byGender().getByRole('table');
		await expect.element(table).toBeVisible();
		expect(
			[...table.element().querySelectorAll('tr')].map((row) =>
				[...row.children].map((cell) => cell.textContent?.trim())
			)
		).toEqual([
			['Division', 'Players', 'Median', 'Middle half'],
			["Men's division", '100 to 249', '3.6', '3.1 to 4.1'],
			["Women's division", '100 to 249', '3.3', '2.9 to 3.8']
		]);
	});

	it('hides the drawing from screen readers behind its caption, with no tab stop', async () => {
		await show(CHARTS);
		await expect.poll(() => charts().elements()).toHaveLength(2);
		for (const chart of charts().elements()) {
			expect(chart.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
			expect(chart.querySelector('a, [tabindex]')).toBeNull();
			expect(chart.querySelector('figcaption')?.textContent).toContain('See the numbers');
		}
	});

	it('follows the format pick without reading again', async () => {
		let calls = 0;
		const fetch = async () => {
			calls++;
			return CHARTS;
		};
		const screen = await render(RatingGroupsSection, { format: 'doubles', fetch });
		await expect.poll(() => charts().elements()).toHaveLength(2);
		await screen.rerender({ format: 'singles' });
		await expect.poll(() => charts().elements()).toHaveLength(0);
		await expect.element(byAge().getByText(WITHHELD)).toBeVisible();
		expect(calls).toBe(1);
	});

	it('is loading at first', async () => {
		await render(RatingGroupsSection, { format: 'doubles', fetch: never });
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading ratings by age and gender…');
		expect(badge().elements()).toHaveLength(0);
	});

	it.each([
		['no chart is sent', [] as RatingGroups[]],
		['only the other format is sent', [find('age', 'singles'), find('gender', 'singles')]]
	])('says the charts are not available when %s, and nothing else', async (_, sent) => {
		await show(sent);
		await expect.element(text("These charts aren't available right now.")).toBeVisible();
		expect(section().getByRole('group').elements()).toHaveLength(0);
		expect(section().element().textContent).not.toMatch(/enough|median|rounded/i);
		expect(badge().elements()).toHaveLength(0);
	});

	it.each([
		['age', [GENDER], byAge, byGender],
		['gender', [AGE], byGender, byAge]
	] as const)('keeps the group by %s when its chart is missing', async (_, sent, gone, there) => {
		await show([...sent]);
		await expect.element(gone().getByText(MISSING, { exact: true })).toBeVisible();
		// Missing is not the same as too few players.
		expect(gone().element().textContent).not.toMatch(/enough|As of/);
		await expect.element(there().getByTestId('rating-groups')).toBeVisible();
		expect(badge().elements()).toHaveLength(1);
	});

	it('says only that a sparse chart is held back, with its date, no progress and no badge', async () => {
		await show(CHARTS, 'singles');
		for (const group of [byAge(), byGender()]) {
			await expect.element(group.getByTestId('chart-unlock')).toBeVisible();
			expect(group.getByTestId('chart-unlock').element().textContent?.trim()).toBe(WITHHELD);
			await expect.element(group.getByText('As of 1 Dec 2026.', { exact: true })).toBeVisible();
			// Nothing about which group was short.
			expect(group.element().textContent).not.toMatch(/\d+ to|over|division|so far|left out/);
		}
		expect(charts().elements()).toHaveLength(0);
		expect(section().getByText(HOW_TO_READ, { exact: false }).elements()).toHaveLength(0);
		expect(section().getByText(CLOSING, { exact: false }).elements()).toHaveLength(0);
		expect(badge().elements()).toHaveLength(0);
	});

	it('has no badge when the API says that no chart shown is a demonstration', async () => {
		await show([
			{ ...AGE, demonstration: false },
			{ ...find('gender', 'singles'), format: 'doubles', demonstration: true }
		]);
		await expect.element(byAge().getByTestId('rating-groups')).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});

	it('says a failure, then loads again and moves focus to the section', async () => {
		let calls = 0;
		await render(RatingGroupsSection, {
			format: 'doubles',
			fetch: async () => {
				if (++calls === 1) throw failure();
				return CHARTS;
			}
		});
		await expect.element(text("Ratings by age and gender didn't load.")).toBeVisible();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(byAge()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('has its own words when offline', async () => {
		await render(RatingGroupsSection, {
			format: 'doubles',
			fetch: async () => {
				throw failure('network');
			}
		});
		await expect
			.element(
				section().getByText('Ratings by age and gender need a connection.', { exact: false })
			)
			.toBeVisible();
	});

	it('moves no focus when the page is left while it tries again', async () => {
		const second = Promise.withResolvers<RatingGroups[]>();
		let calls = 0;
		const screen = await render(RatingGroupsSection, {
			format: 'doubles',
			fetch: () => (++calls === 1 ? Promise.reject(failure()) : second.promise)
		});
		await section().getByRole('button', { name: 'Try again' }).click();
		await screen.unmount();
		second.resolve(CHARTS);
		await second.promise;
		expect(document.activeElement).toBe(document.body);
	});
});

describe('the drawing', () => {
	/** Bars that reach both ends of the widest axis there is, and medians at the ends of a bar. */
	const WIDE: RatingGroups = {
		...AGE,
		groups: [
			{ name: '18 to 29', size: '20 to 49', median: 2, low: 2, high: 8 },
			{ name: '30 to 39', size: '20 to 49', median: 8, low: 6.1, high: 8 },
			{ name: '60 and over', size: '20 to 49', median: 4.4, low: 4.4, high: 4.4 }
		]
	};

	it.each([
		[320, 100],
		[375, 100],
		[1280, 100],
		[320, 200],
		[390, 200]
	])('keeps words and bars apart and inside at %dpx and %d percent text', async (width, size) => {
		await page.viewport(width, 800);
		document.documentElement.style.fontSize = `${size}%`;
		try {
			// The page's own gutter, there before the charts measure themselves.
			document.body.style.paddingInline = '20px';
			for (const age of [AGE, WIDE]) {
				const screen = await show([age, GENDER]);
				await expect.poll(() => drawn(byGender())).toHaveLength(2);
				const wrong = () =>
					charts()
						.elements()
						.flatMap((chart) => {
							const outer = chart.getBoundingClientRect();
							const marks = [...chart.querySelectorAll('text, rect')].map((mark) => ({
								text: mark.tagName === 'text',
								name: mark.textContent?.trim() || 'a bar',
								box: mark.getBoundingClientRect()
							}));
							return marks.flatMap(({ text, name, box }, index) => {
								const out =
									box.left < outer.left - 1 ||
									box.right > outer.right + 1 ||
									box.top < outer.top - 1 ||
									box.bottom > outer.bottom + 1;
								// A median's mark is on its bar on purpose, so look only at pairs with words.
								const on = marks
									.slice(index + 1)
									.filter(
										(other) =>
											(text || other.text) &&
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
				expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
					document.documentElement.clientWidth
				);
				await screen.unmount();
			}
		} finally {
			document.body.style.paddingInline = '';
			document.documentElement.style.fontSize = '';
			await page.viewport(1024, 768);
		}
	});
});
