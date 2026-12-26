import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import { toLivePredictions } from './live-predictions.js';
import LivePredictionsSection from './live-predictions.svelte';
import type { LiveChart, LivePredictions } from './types.js';

// "Predictions in OPEN's matches" on the Community page (frontend#803). Made-up numbers.

const BOTH = toLivePredictions(PREDICTION_RESULTS);
const LIVE = BOTH.live!;
const UPSETS = BOTH.upsets!;
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

const show = (charts: LivePredictions) =>
	render(LivePredictionsSection, { fetch: async () => charts });
/** As the backend sends it: with the method, and with no version, matches or groups. */
const sparse = (atLeast: number | null, chart = LIVE): LiveChart => ({
	...chart,
	sparse: true,
	engineVersion: null,
	matches: null,
	groups: [],
	progress: { soFar: { atLeast, fewerThan: atLeast === null ? 10 : null }, minimum: 200 }
});
const onlySmall = (chart: LiveChart): LiveChart => ({
	...chart,
	groups: chart.groups.filter((group) => group.winRate === null)
});

const INTRO =
	"These are matches recorded in OPEN, not the published test above. The engine settings differ, so don't compare the two.";
const MISSING = "This chart isn't available right now.";
const section = () => page.getByRole('region', { name: "Predictions in OPEN's matches" });
const turnout = () => section().getByRole('group', { name: 'How often predictions came true' });
const upsets = () => section().getByRole('group', { name: 'How often the underdog wins' });
const badge = () => page.getByRole('button', { name: 'Pilot results, what this means' });
const intro = () => section().getByText(INTRO, { exact: true });
const inside = (group: ReturnType<typeof turnout>, selector: string) => [
	...group.element().querySelectorAll<SVGElement>(selector)
];
const dots = () => inside(turnout(), '[data-testid="prediction-group"]');
const bars = () => inside(upsets(), '[data-testid="count-row"]');
const number = (element: Element, name: string) => Number(element.getAttribute(name));
const cells = (group: ReturnType<typeof turnout>) =>
	inside(group, 'tbody tr').map((row) => [...row.children].map((cell) => cell.textContent?.trim()));

describe('LivePredictions', () => {
	it('shows both charts, each with its summary, count, date and engine version', async () => {
		await show(BOTH);
		await expect.element(intro()).toBeVisible();
		for (const [group, words] of [
			[
				turnout(),
				[
					'Teams won more often than predicted in 4 of 8 groups, less often in 3, and as often as predicted in 1.',
					'A dot on the dashed line means teams won as often as the engine predicted, above it more often, and below it less often.',
					'2 of 10 groups have fewer than 20 matches, so they have no dot.',
					'Based on 460 or more matches, as of 7 Dec 2026. Rating engine 1.0.0.'
				]
			],
			[
				upsets(),
				[
					'The underdog won 18% of matches when its chance was 10% to 20%, and 46% when it was 40% to 50%.',
					'The underdog is the team the engine gave the lower chance to win.',
					'"Fewer than 20" is a number of matches, too few to show a percentage.',
					'Based on 450 or more matches, as of 7 Dec 2026. Rating engine 1.0.0.'
				]
			]
		] as const) {
			for (const text of words) {
				await expect.element(group.getByText(text, { exact: true })).toBeVisible();
			}
		}
		expect(badge().elements()).toHaveLength(1);
	});

	it('puts a dot where the values say, and none for a small group', async () => {
		await show(BOTH);
		await expect.poll(dots).toHaveLength(8);
		const [diagonal] = inside(turnout(), '[data-testid="prediction-diagonal"]');
		const at = (value: number, axis: 'x' | 'y') =>
			number(diagonal, `${axis}1`) +
			value * (number(diagonal, `${axis}2`) - number(diagonal, `${axis}1`));
		const rated = LIVE.groups.filter((group) => group.winRate !== null);
		dots().forEach((element, index) => {
			const dot = [...element.querySelectorAll('circle')].at(-1)!;
			expect(number(dot, 'cx')).toBeCloseTo(at(rated[index].predictedChance!, 'x'));
			expect(number(dot, 'cy')).toBeCloseTo(at(rated[index].winRate!, 'y'));
			// No range is sent, so none is drawn.
			expect(element.querySelector('line')).toBeNull();
		});
	});

	it('draws the bars on a scale to 100%, and no bar for a small group', async () => {
		// A chart where the underdog always won gives the length of 100%.
		const all = { ...UPSETS, groups: [{ ...UPSETS.groups[4], winRate: 1 }] };
		const screen = await show({ live: null, upsets: all });
		await expect.poll(bars).toHaveLength(1);
		const width = (row: Element) => row.querySelector('rect')?.getBoundingClientRect().width;
		const full = width(bars()[0])!;
		expect(full).toBeGreaterThan(40);
		await screen.unmount();

		await show(BOTH);
		await expect.poll(bars).toHaveLength(5);
		const texts = (row: Element) =>
			[...row.querySelectorAll('text')].map((text) => text.textContent?.trim());
		expect(texts(bars()[0])).toEqual(['0% to 10%', 'Fewer than 20']);
		expect(width(bars()[0])).toBeUndefined();
		expect(texts(bars()[4])).toEqual(['40% to 50%', '46%']);
		bars()
			.slice(1)
			.forEach((row, index) => {
				expect(width(row)! / full).toBeCloseTo(UPSETS.groups[index + 1].winRate!, 1);
			});
	});

	it('says 0% for a true zero, in the chart and the table', async () => {
		const groups = UPSETS.groups.map((group, index) =>
			index === 1 ? { ...group, winRate: 0 } : group
		);
		await show({ live: null, upsets: { ...UPSETS, groups } });
		await expect.poll(bars).toHaveLength(5);
		expect(bars()[1].textContent).toMatch(/10% to 20%\s*0%/);
		expect(bars()[1].querySelector('rect')).toBeNull();
		expect(cells(upsets())[1]).toEqual(['10% to 20%', '16%', '0%', '40 or more']);
	});

	it('has every group in the tables, which open by keyboard', async () => {
		await show(BOTH);
		await expect.element(turnout()).toBeVisible();
		for (const group of [turnout(), upsets()]) {
			group.element().querySelector('summary')!.focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(group.getByRole('table')).toBeVisible();
		}
		expect(cells(turnout())).toHaveLength(10);
		expect(cells(turnout())[0]).toEqual(['0% to 10%', 'Not shown', 'Not shown', 'Fewer than 20']);
		expect(cells(turnout())[1]).toEqual(['10% to 20%', '16%', '20%', '20 or more']);
		expect(cells(upsets())).toHaveLength(5);
	});

	it('has the method word for word in a closed part per chart, named for its chart', async () => {
		await show(BOTH);
		await expect.element(turnout()).toBeVisible();
		for (const [title, method] of [
			['How often predictions came true', LIVE.method],
			['How often the underdog wins', UPSETS.method]
		] as const) {
			const summary = [...section().element().querySelectorAll('summary')].find((element) =>
				element.textContent?.includes(title)
			)!;
			expect(summary.textContent?.replace(/\s+/g, ' ').trim()).toBe(
				`How this chart is made ${title}`
			);
			const details = summary.closest('details')!;
			expect(details.open).toBe(false);
			summary.focus();
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => details.open).toBe(true);
			expect([...details.querySelectorAll('li')].map((item) => item.textContent?.trim())).toEqual(
				method
			);
		}
	});

	it('hides the drawings from screen readers behind a caption, with no tab stop', async () => {
		await show(BOTH);
		await expect.poll(dots).toHaveLength(8);
		const figures = [...section().element().querySelectorAll('figure')];
		expect(figures).toHaveLength(2);
		for (const figure of figures) {
			expect(figure.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
			expect(figure.querySelector('a, [tabindex]')).toBeNull();
			expect(figure.querySelector('figcaption')?.textContent).toContain('See the numbers');
		}
	});

	it('is loading at first, with no badge', async () => {
		await render(LivePredictionsSection, { fetch: () => new Promise<never>(() => {}) });
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent("Loading the predictions in OPEN's matches…");
		expect(badge().elements()).toHaveLength(0);
	});

	it('says the charts are not available when neither is sent, and nothing else', async () => {
		await show({ live: null, upsets: null });
		await expect
			.element(section().getByText("These charts aren't available right now.", { exact: true }))
			.toBeVisible();
		expect(section().getByRole('group').elements()).toHaveLength(0);
		expect(intro().elements()).toHaveLength(0);
		expect(badge().elements()).toHaveLength(0);
	});

	it.each([
		['live predictions', { live: null, upsets: UPSETS }, turnout, upsets],
		['upsets', { live: LIVE, upsets: null }, upsets, turnout]
	] as const)(
		'keeps the other chart when the %s are not sent',
		async (_, charts, missing, there) => {
			await show(charts);
			await expect.element(missing().getByText(MISSING, { exact: true })).toBeVisible();
			// Missing is not the same as too few matches.
			expect(missing().element().textContent).not.toMatch(/enough|as of|so far/i);
			expect(missing().element().querySelector('figure, details')).toBeNull();
			await expect.element(there().getByTestId('chart-summary')).toBeVisible();
			await expect.element(intro()).toBeVisible();
			expect(
				section().getByText('How this chart is made', { exact: false }).elements()
			).toHaveLength(1);
			expect(badge().elements()).toHaveLength(1);
		}
	);

	it.each([
		[30, '30 or more so far.'],
		[null, "We're just getting started."]
	])('says what a sparse chart needs, with progress %s, beside a full one', async (count, text) => {
		await show({ live: sparse(count), upsets: UPSETS });
		for (const words of [
			"There aren't enough predicted matches for this chart yet.",
			'It needs 200 predicted matches.',
			text,
			'As of 7 Dec 2026.'
		]) {
			await expect.element(turnout().getByText(words, { exact: true })).toBeVisible();
		}
		expect(turnout().element().querySelector('figure, details')).toBeNull();
		await expect.element(upsets().getByTestId('count-bars')).toBeVisible();
		// Only the full chart has a method, though both are sent with one.
		const methods = section().getByText('How this chart is made', { exact: false });
		expect(methods.elements().map((element) => element.textContent)).toEqual([
			expect.stringContaining('How often the underdog wins')
		]);
		expect(badge().elements()).toHaveLength(1);
	});

	it('has no intro, method or badge when both are sparse', async () => {
		await show({ live: sparse(30), upsets: sparse(30, UPSETS) });
		await expect.element(turnout()).toBeVisible();
		expect(intro().elements()).toHaveLength(0);
		expect(section().getByText('How this chart is made', { exact: false }).elements()).toHaveLength(
			0
		);
		expect(badge().elements()).toHaveLength(0);
	});

	it('has no badge when only a sparse chart is a demonstration', async () => {
		await show({ live: { ...LIVE, demonstration: false }, upsets: sparse(30, UPSETS) });
		await expect.element(turnout()).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});

	it('has the tables and no drawing when every group is small', async () => {
		await show({ live: onlySmall(LIVE), upsets: onlySmall(UPSETS) });
		for (const group of [turnout(), upsets()]) {
			await expect
				.element(group.getByText('Every group has fewer than 20 matches.', { exact: true }))
				.toBeVisible();
			expect(group.element().querySelector('figure')).toBeNull();
			expect(group.element().textContent).not.toMatch(/dashed line|no dot|too few to show/);
			await expect.element(group.getByTestId('chart-numbers')).toBeVisible();
		}
	});

	it('shows a poor result like any other', async () => {
		const wrong = {
			...LIVE,
			groups: LIVE.groups.map((group) =>
				group.winRate === null ? group : { ...group, winRate: group.chanceFrom < 0.5 ? 1 : 0 }
			)
		};
		await show({ live: wrong, upsets: null });
		await expect.poll(dots).toHaveLength(8);
		await expect
			.element(turnout().getByTestId('chart-summary'))
			.toHaveTextContent(
				'Teams won more often than predicted in 4 of 8 groups and less often in 4.'
			);
		expect(turnout().element().innerHTML).not.toMatch(/success|danger/);
	});

	it('says a failure, then loads again and moves focus to the section', async () => {
		let calls = 0;
		await render(LivePredictionsSection, {
			fetch: async () => {
				if (++calls === 1) throw failure();
				return BOTH;
			}
		});
		await expect
			.element(
				section().getByText("The predictions in OPEN's matches didn't load.", { exact: true })
			)
			.toBeVisible();
		expect(badge().elements()).toHaveLength(0);
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(turnout()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('has its own words when offline', async () => {
		await render(LivePredictionsSection, {
			fetch: async () => {
				throw failure('network');
			}
		});
		await expect
			.element(
				section().getByText("The predictions in OPEN's matches need a connection.", {
					exact: false
				})
			)
			.toBeVisible();
	});

	it('moves no focus when the page is left while it tries again', async () => {
		const second = Promise.withResolvers<LivePredictions>();
		let calls = 0;
		const screen = await render(LivePredictionsSection, {
			fetch: () => (++calls === 1 ? Promise.reject(failure()) : second.promise)
		});
		await section().getByRole('button', { name: 'Try again' }).click();
		await screen.unmount();
		second.resolve(BOTH);
		await second.promise;
		expect(document.activeElement).toBe(document.body);
	});

	it.each([
		[320, 100],
		[375, 100],
		[1280, 100],
		[320, 200],
		[390, 200]
	])('keeps words and marks inside at %dpx and %d%% text', async (width, size) => {
		await page.viewport(width, 800);
		document.documentElement.style.fontSize = `${size}%`;
		try {
			// The page's own gutter, there before the charts measure themselves.
			document.body.style.paddingInline = '20px';
			// One bar of 100%, so its words have the least room.
			const groups = UPSETS.groups.map((group, index) =>
				index === 4 ? { ...group, winRate: 1 } : group
			);
			await show({ live: LIVE, upsets: { ...UPSETS, groups } });
			await expect.poll(bars).toHaveLength(5);
			await expect
				.poll(() =>
					[...section().element().querySelectorAll('figure')].flatMap((figure) => {
						const outer = figure.getBoundingClientRect();
						const marks = [...figure.querySelectorAll('text, rect')].map((mark) => ({
							name: mark.textContent?.trim() || 'a bar',
							box: mark.getBoundingClientRect()
						}));
						return marks.flatMap(({ name, box }, index) => {
							const out =
								box.left < outer.left - 1 ||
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
					})
				)
				.toEqual([]);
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
