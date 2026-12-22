import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import PredictionResultsSection from './prediction-results.svelte';
import { toPredictionResults } from './predictions.js';
import type { PredictionResults } from './types.js';

const RESULTS = toPredictionResults(PREDICTION_RESULTS);
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

const show = (results: PredictionResults) =>
	render(PredictionResultsSection, { fetch: async () => results });

const section = () => page.getByRole('region', { name: 'How our predictions turned out' });
const badge = () => page.getByRole('button', { name: 'Demonstration, what this means' });
const chart = () => page.getByTestId('prediction-chart');
const drawn = (testId: string) => [
	...chart().element().querySelectorAll<SVGElement>(`[data-testid="${testId}"]`)
];
const number = (element: Element, name: string) => Number(element.getAttribute(name));
const dot = (group: Element) => [...group.querySelectorAll('circle')].at(-1)!;

describe('PredictionResults', () => {
	it('shows the summary, the source, the limits and one badge, without opening anything', async () => {
		await show(RESULTS);
		await expect
			.element(section().getByTestId('chart-summary'))
			.toHaveTextContent(
				'Teams won more often than predicted in 5 of 9 groups, less often in 3, and as often as predicted in 1.'
			);
		await expect
			.element(section().getByText('Based on 285 doubles matches at 1 club', { exact: false }))
			.toBeVisible();
		await expect
			.element(section().getByText('A dot on the dashed line means', { exact: false }))
			.toBeVisible();
		await expect
			.element(section().getByText('A hollow dot is a small group', { exact: false }))
			.toBeVisible();
		await expect
			.element(section().getByRole('heading', { level: 3, name: "What these results don't show" }))
			.toBeVisible();
		const limits = section().getByTestId('prediction-limits').getByRole('listitem');
		expect(limits.elements().map((item) => item.textContent?.trim())).toEqual(RESULTS.limits);
		for (const limit of RESULTS.limits) {
			await expect.element(section().getByText(limit, { exact: true })).toBeVisible();
		}
		expect(badge().elements()).toHaveLength(1);
	});

	it('links the method and the report, each in a new tab', async () => {
		await show(RESULTS);
		for (const [name, href] of [
			['How this works (opens in a new tab)', RESULTS.methodUrl],
			['Read the report (opens in a new tab)', RESULTS.reportUrl]
		]) {
			const link = section().getByRole('link', { name, exact: true });
			await expect.element(link).toHaveAttribute('href', href);
			await expect.element(link).toHaveAttribute('target', '_blank');
			await expect.element(link).toHaveAttribute('rel', 'noopener');
		}
	});

	it('has every group in the table, and opens it by keyboard', async () => {
		await show(RESULTS);
		await expect.element(section().getByTestId('chart-numbers')).toBeVisible();
		const summary = section().getByTestId('chart-numbers').element().querySelector('summary')!;
		summary.focus();
		await userEvent.keyboard('{Enter}');
		const table = section().getByRole('table');
		await expect.element(table).toBeVisible();
		expect(table.getByRole('row').elements()).toHaveLength(10);
		await expect.element(table.getByRole('cell', { name: '5 (small group)' })).toBeVisible();
	});

	it('is loading at first, with no badge', async () => {
		await render(PredictionResultsSection, { fetch: () => new Promise<never>(() => {}) });
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading the prediction results…');
		expect(badge().elements()).toHaveLength(0);
	});

	it('says there is nothing yet with no groups, and nothing else', async () => {
		await show({ ...RESULTS, groups: [] });
		await expect
			.element(section().getByText('No prediction results to show yet.', { exact: true }))
			.toBeVisible();
		expect(badge().elements()).toHaveLength(0);
		expect(chart().elements()).toHaveLength(0);
		expect(section().getByRole('link').elements()).toHaveLength(0);
		expect(section().getByRole('listitem').elements()).toHaveLength(0);
	});

	it('says the results say little when every group is small, and still shows them', async () => {
		await show({ ...RESULTS, groups: RESULTS.groups.filter((group) => group.small) });
		await expect
			.element(section().getByTestId('chart-summary'))
			.toHaveTextContent('Every group here is small, so these results say little.');
		await expect.element(chart()).toBeVisible();
		await expect.element(section().getByTestId('prediction-limits')).toBeVisible();
	});

	it('shows no limits heading when none are sent', async () => {
		await show({ ...RESULTS, limits: [] });
		await expect.element(chart()).toBeVisible();
		expect(section().getByRole('heading', { level: 3 }).elements()).toHaveLength(0);
	});

	it('shows no badge when the answer is not a demonstration', async () => {
		await show({ ...RESULTS, demonstration: false });
		await expect.element(chart()).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});

	it('says a failure, then loads again and moves focus to the section', async () => {
		let calls = 0;
		await render(PredictionResultsSection, {
			fetch: async () => {
				if (++calls === 1) throw failure();
				return RESULTS;
			}
		});
		await expect
			.element(section().getByText("The prediction results didn't load.", { exact: true }))
			.toBeVisible();
		expect(badge().elements()).toHaveLength(0);
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(chart()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('has its own words when offline', async () => {
		await render(PredictionResultsSection, {
			fetch: async () => {
				throw failure('network');
			}
		});
		await expect
			.element(section().getByText('The prediction results need a connection.', { exact: false }))
			.toBeVisible();
	});

	it('moves no focus when the page is left while it tries again', async () => {
		const second = Promise.withResolvers<PredictionResults>();
		let calls = 0;
		const screen = await render(PredictionResultsSection, {
			fetch: () => (++calls === 1 ? Promise.reject(failure()) : second.promise)
		});
		await section().getByRole('button', { name: 'Try again' }).click();
		await screen.unmount();
		second.resolve(RESULTS);
		await second.promise;
		expect(document.activeElement).toBe(document.body);
	});
});

describe('the prediction chart', () => {
	it('puts each dot and its range where the values say', async () => {
		await show(RESULTS);
		await expect.element(chart()).toBeVisible();
		await expect.poll(() => drawn('prediction-group')).toHaveLength(9);
		// The diagonal runs from 0% and 0% to 100% and 100%, so it gives the scales.
		const [diagonal] = drawn('prediction-diagonal');
		const [x0, x1] = [number(diagonal, 'x1'), number(diagonal, 'x2')];
		const [y0, y1] = [number(diagonal, 'y1'), number(diagonal, 'y2')];
		expect(x1).toBeGreaterThan(x0);
		expect(y1).toBeLessThan(y0);
		expect(diagonal.getAttribute('stroke-dasharray')).toBeTruthy();
		const x = (value: number) => x0 + value * (x1 - x0);
		const y = (value: number) => y0 + value * (y1 - y0);
		drawn('prediction-group').forEach((element, index) => {
			const group = RESULTS.groups[index];
			expect(number(dot(element), 'cx')).toBeCloseTo(x(group.predictedChance));
			expect(number(dot(element), 'cy')).toBeCloseTo(y(group.winRate));
			const range = element.querySelector('line')!;
			expect(number(range, 'x1')).toBeCloseTo(x(group.predictedChance));
			expect(number(range, 'x2')).toBeCloseTo(x(group.predictedChance));
			expect(number(range, 'y1')).toBeCloseTo(y(group.winRateLow));
			expect(number(range, 'y2')).toBeCloseTo(y(group.winRateHigh));
		});
	});

	it('marks a small group by a hollow dot, and uses no green or red', async () => {
		await show(RESULTS);
		await expect.poll(() => drawn('prediction-group')).toHaveLength(9);
		// The page color, from its token.
		const probe = chart().element().appendChild(document.createElement('span'));
		probe.style.color = 'var(--color-primary)';
		const background = getComputedStyle(probe).color;
		probe.remove();
		drawn('prediction-group').forEach((element, index) => {
			const { fill, stroke } = getComputedStyle(dot(element));
			expect(fill === background, `group ${index} is hollow`).toBe(RESULTS.groups[index].small);
			if (RESULTS.groups[index].small) expect(stroke).not.toBe(background);
		});
		expect(chart().element().innerHTML).not.toMatch(/success|danger/);
	});

	it('is hidden from screen readers behind its caption, with no tab stop', async () => {
		await show(RESULTS);
		await expect.element(chart()).toBeVisible();
		await expect.poll(() => chart().element().querySelector('svg')).not.toBeNull();
		expect(chart().element().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		expect(chart().element().querySelector('a, [tabindex]')).toBeNull();
		expect(chart().element().querySelector('figcaption')?.textContent).toContain('9 groups');
	});

	it.each([
		[320, 100],
		[320, 200],
		[390, 200],
		[1280, 100]
	])('keeps labels and dots apart and inside at %dpx and %d%% text', async (width, size) => {
		await page.viewport(width, 800);
		document.documentElement.style.fontSize = `${size}%`;
		try {
			const screen = await show(RESULTS);
			// The page's own gutter.
			screen.container.style.paddingInline = '20px';
			await expect.poll(() => drawn('prediction-group')).toHaveLength(9);
			const boxes = () =>
				[...chart().element().querySelectorAll('text')].map((text) => ({
					text: text.textContent?.trim(),
					box: text.getBoundingClientRect()
				}));
			// The paddings follow the text size once it is read.
			await expect
				.poll(() => {
					const outer = chart().element().getBoundingClientRect();
					const wrong: string[] = [];
					const all = boxes();
					all.forEach(({ text, box }, index) => {
						if (box.left < outer.left - 1 || box.right > outer.right + 1) wrong.push(`${text} out`);
						if (box.top < outer.top - 1 || box.bottom > outer.bottom + 1) wrong.push(`${text} out`);
						for (const other of all.slice(index + 1)) {
							const apart =
								box.right <= other.box.left ||
								other.box.right <= box.left ||
								box.bottom <= other.box.top ||
								other.box.bottom <= box.top;
							if (!apart) wrong.push(`${text} on ${other.text}`);
						}
					});
					for (const element of drawn('prediction-group')) {
						const box = dot(element).getBoundingClientRect();
						if (box.top < outer.top || box.right > outer.right) wrong.push('a dot is cut off');
					}
					return wrong;
				})
				.toEqual([]);
			expect(boxes().map(({ text }) => text)).toEqual([
				'0%',
				'25%',
				'50%',
				'75%',
				'100%',
				'0%',
				'50%',
				'100%'
			]);
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
				document.documentElement.clientWidth
			);
		} finally {
			document.documentElement.style.fontSize = '';
			await page.viewport(1024, 768);
		}
	});
});
